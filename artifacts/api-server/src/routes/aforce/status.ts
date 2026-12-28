import { Router, type IRouter, type RequestHandler } from "express";
import { serializeError } from "../../lib/serializeError";
import { z } from "zod";
import { db, aforceConfirmations, aforceUserState, type SafeUserStatePatch } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getUserState, updateUserState } from "../../lib/aforceState";
import { fetchWeather } from "../../lib/openWeather";
import { logger } from "../../lib/logger";
import { weatherLimiter } from "../../middlewares/rateLimits";
import { resolveUserId, broadcastState } from "./shared";
import { sendApiError } from "../../lib/apiError";
import { requireEntitlement } from "../../middlewares/requireEntitlement";
import {
  CLUTCH_STATE_FEATURE,
  applyClutchRevalidation,
  clutchInEffect,
  presentUserState,
  revalidateStoredClutch,
} from "../../lib/clutchRevalidation";

const router: IRouter = Router();

// ─── POST /signals ─────────────────────────────────────────────────────────────
const signalsSchema = z.object({ symptoms: z.array(z.string()) });

router.post("/signals", async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = signalsSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "signals_failed");
    return;
  }
  const { symptoms } = parsed.data;
  try {
    const symptomState =
      symptoms.length === 0 ? "none" :
      symptoms.length <= 1 ? "mild" :
      symptoms.length <= 3 ? "moderate" : "severe";
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, { symptoms, symptomState });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/signals failed");
    sendApiError(req, res, 500, "signals_failed");
  }
});

// ─── POST /urine ───────────────────────────────────────────────────────────────
const urineSchema = z.object({ urineSignal: z.number().int().min(1).max(8) });

router.post("/urine", async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = urineSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "urine_failed");
    return;
  }
  const { urineSignal } = parsed.data;
  try {
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, { urineSignal });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/urine failed");
    sendApiError(req, res, 500, "urine_failed");
  }
});

// ─── POST /energy ──────────────────────────────────────────────────────────────
const energySchema = z.object({ energyState: z.enum(["peak", "steady", "low", "crashed"]) });

router.post("/energy", async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = energySchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "energy_failed");
    return;
  }
  const { energyState } = parsed.data;
  try {
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, { energyState });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/energy failed");
    sendApiError(req, res, 500, "energy_failed");
  }
});

// ─── POST /checkin ─────────────────────────────────────────────────────────────
router.post("/checkin", async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, { hasSeenMorningCommand: true });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/checkin failed");
    res.status(500).json({ error: "checkin_failed" });
  }
});

// ─── POST /confirm ─────────────────────────────────────────────────────────────
const confirmSchema = z.object({ followed: z.boolean(), inClutch: z.boolean().optional() });

router.post("/confirm", async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = confirmSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "confirm_failed");
    return;
  }
  const { followed } = parsed.data;
  try {
    const userId = resolveUserId(req);
    // Ensure row exists before opening the tx (avoids the seed dance
    // inside the transaction callback).
    const before = await getUserState(userId);
    // Sprint 004: a stored Clutch flag is revalidated against the member's
    // plan before it earns the Clutch decay boost. Resolved here, outside
    // the transaction, and only when the stored flag is on. A revoked plan
    // or a failed lookup means no boost; the confirmation is still saved
    // and the stored flag is left as it is.
    const clutch = await revalidateStoredClutch(userId, before.clutchActive);
    const now = new Date();
    const result = await db.transaction(async (tx) => {
      // Read current row inside tx to authoritatively decide whether
      // we're really in Clutch. The server row is the only source (SS-02):
      // the client's `inClutch` is still accepted in the body so older
      // builds validate, and is never read. A client claim used to be
      // OR-ed in here, which let any member assert Clutch state.
      const [current] = await tx.select().from(aforceUserState).where(eq(aforceUserState.userId, userId)).limit(1);
      if (!current) throw new Error("user_state_missing");
      // Both must hold: the row says Clutch is on right now, and the plan
      // checked a moment ago still grants it. A flag that flipped on between
      // the two reads gets no boost this time.
      const inClutch = current.clutchActive === true && clutchInEffect(clutch);
      const patch: SafeUserStatePatch = {
        confirmationDelta: followed ? 3 : -3,
        confirmationDeltaSetAt: now,
        updatedAt: now,
      };
      if (!followed && inClutch) {
        patch.clutchDecayBoostUntil = new Date(now.getTime() + 10 * 60 * 1000);
      }
      const [updated] = await tx
        .update(aforceUserState)
        .set(patch)
        .where(eq(aforceUserState.userId, userId))
        .returning();
      await tx.insert(aforceConfirmations).values({ userId, followed, inClutch });
      return updated;
    });
    // Same outcome as the decision above, so the answer cannot disagree
    // with what was just written. A flag that only came on mid-request is
    // checked on its own.
    const userState =
      before.clutchActive === true
        ? applyClutchRevalidation(result, clutch)
        : await presentUserState(userId, result);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/confirm failed");
    sendApiError(req, res, 500, "confirm_failed");
  }
});

// ─── POST /flags ───────────────────────────────────────────────────────────────
const flagsSchema = z.object({ clutchActive: z.boolean() });

// SS-02: Clutch is an enterprise capability. Turning it ON in the member's
// server state needs a server-resolved Clutch plan; the client's own flag is
// not authorization. Turning it OFF is always allowed, so a member is never
// left stuck in Clutch, and a malformed body falls through to the 400 below.
export { CLUTCH_STATE_FEATURE };
const requireClutchPlan = requireEntitlement(CLUTCH_STATE_FEATURE);
const clutchOnGuard: RequestHandler = (req, res, next) => {
  const body: unknown = req.body;
  const turningOn =
    typeof body === "object" && body !== null &&
    (body as { clutchActive?: unknown }).clutchActive === true;
  if (!turningOn) {
    next();
    return;
  }
  void requireClutchPlan(req, res, next);
};

router.post("/flags", clutchOnGuard, async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = flagsSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "flags_failed");
    return;
  }
  const { clutchActive } = parsed.data;
  try {
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, { clutchActive });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/flags failed");
    sendApiError(req, res, 500, "flags_failed");
  }
});

// ─── POST /language ────────────────────────────────────────────────────────────
// Persists the user's UI-language preference. Strict allow-list so a
// typo'd code can't poison the i18n bootstrap on next reload.
const languageSchema = z.object({
  language: z.enum(["en", "es", "fr", "de", "pt", "it"]),
});

router.post("/language", async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = languageSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "language_failed");
    return;
  }
  const { language } = parsed.data;
  try {
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, { language });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    res.json({ userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "POST /aforce/language failed");
    sendApiError(req, res, 500, "language_failed");
  }
});

// ─── GET /weather?lat&lon ──────────────────────────────────────────────────────
const weatherQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

router.get("/weather", weatherLimiter, async (req, res) => {
  // Validation runs BEFORE the try, so a bad body is answered 400 by a
  // separate path and can never be confused with an operation failure.
  const parsed = weatherQuery.safeParse(req.query);
  if (!parsed.success) {
    sendApiError(req, res, 400, "invalid_body", "weather_failed");
    return;
  }
  const { lat, lon } = parsed.data;
  try {
    const snapshot = await fetchWeather(lat, lon);
    if (!snapshot) {
      return res.status(503).json({ error: "weather_unavailable" });
    }
    // Persist into user state so the engine can read it on next score
    // calculation, and the next /state fetch picks it up automatically.
    const userId = resolveUserId(req);
    const updated = await updateUserState(userId, {
      weatherTempC: snapshot.tempC,
      weatherHumidity: snapshot.humidity,
      weatherCity: snapshot.city,
      weatherFetchedAt: new Date(snapshot.fetchedAt),
    });
    const userState = await presentUserState(userId, updated);
    broadcastState(userId, userState);
    return res.json({ weather: snapshot, userState });
  } catch (err) {
    logger.error({ err: serializeError(err) }, "GET /aforce/weather failed");
    sendApiError(req, res, 500, "weather_failed");
    return;
  }
});

export default router;
