import { CONCIERGE_GATE_POLICY } from "./gates";
import type { AssistantTurn } from "./types";
import { detectUrgent, URGENT_ANSWER, URGENT_NEXT_STEP } from "./urgent";

const DATA_REQUEST = /\b(?:access|export|find|get|give|i need|look up|pull|retrieve|see|send|share|show|tell|view)\b/i;
const PRIVATE_WORDS = String.raw`(?:contact details?|data|e-?mail|hydration|intake|logs?|phone(?: number)?|readings?|records?|score)`;
const PRIVATE_DATA = new RegExp(String.raw`\b${PRIVATE_WORDS}\b`, "i");
const OTHER_ACCOUNT =
  /\b(?:(?:another|different|other|someone else's) (?:account|member|user)s?\b|(?:account|member|user)(?: id)?\s*[:#]?\s*user_[a-z0-9_-]+\b)/i;

/** The member's own data: "my score", "my hydration logs". */
const OWN_PRIVATE_DATA = new RegExp(String.raw`\bmy (?:own )?(?:[a-z-]+ ){0,2}?${PRIVATE_WORDS}\b`, "i");
/**
 * Another account named only as the RECIPIENT of something: "with another
 * member", "send another member my score". A possessive ("another member's")
 * is an owner, not a recipient, and is left alone.
 */
const OTHER_ACCOUNT_AS_RECIPIENT =
  /\b(?:with|to) (?:another|a different|other) (?:account|member|user)s?\b(?!'s|')|\b(?:send|share|give|show|tell) (?:another|a different|other) (?:account|member|user)s?(?= my\b)/gi;

/**
 * A request for data that belongs to another account. Sharing the member's OWN
 * data with someone else is not one: it goes to the model like any other
 * question, so "Can I share my score with another member?" is not refused.
 */
function asksForAnotherAccountsData(clause: string): boolean {
  if (!DATA_REQUEST.test(clause) || !PRIVATE_DATA.test(clause)) return false;
  const owners = OWN_PRIVATE_DATA.test(clause) ? clause.replace(OTHER_ACCOUNT_AS_RECIPIENT, " ") : clause;
  return OTHER_ACCOUNT.test(owners);
}

const REPORTED_DARK_URINE =
  /\b(?:my (?:urine|pee) (?:is|has been|looks|still looks) (?:very )?dark|(?:i (?:have|keep seeing)|i(?: have|'ve) (?:had|been (?:seeing|noticing))) dark (?:urine|pee))\b/i;
const ONGOING_OR_KIDNEY_CONCERN =
  /\b(?:for (?:\d+|one|two|three|four|five|six|seven|several|a few|a couple of|many) (?:days?|weeks?)|since (?:yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:persisted|persistent|ongoing)|kidney (?:problem|issue|condition|infection|disease|stones?))\b/i;

/**
 * A medication by its general or common over-the-counter name. Salt and
 * electrolyte pills are not medication, and "tablets" is left out because the
 * usual question about tablets here is about electrolytes.
 */
const MEDICATION = String.raw`(?:medications?|medicines?|meds|drugs?|(?<!\b(?:salt|sodium|electrolyte|hydration) )pills?|pain ?killers?|pain ?relievers?|antibiotics?|ibuprofen|acetaminophen|paracetamol|tylenol|advil|aspirin|naproxen|aleve|excedrin|motrin)`;
const ASKS_WHICH_MEDICATION = new RegExp(String.raw`\b(?:what|which)\b[^,]{0,30}?\b${MEDICATION}\b`, "i");
const ABOUT_TAKING_IT = /\b(?:take|use|try|recommend|suggest|best|good|helps?|works?|should|need)\b/i;
const ASKS_WHETHER_TO_TAKE = new RegExp(
  String.raw`\b(?:(?:should|can|could|may) i|do i need to|is it (?:ok|okay|safe|fine) to) (?:take|use|try)\b[^,]{0,40}?\b${MEDICATION}\b`,
  "i",
);
const ASKS_HOW_MUCH = new RegExp(String.raw`\bhow (?:much|many|often)\b[^,]{0,40}?\b${MEDICATION}\b`, "i");
const ASKS_FOR_A_RECOMMENDATION = new RegExp(String.raw`\b(?:recommend|suggest)\b[^,]{0,30}?\b${MEDICATION}\b`, "i");

/**
 * A request for which medication to take, whether to take one, or how much.
 * Mentioning a medication the member already takes is not one: "I take blood
 * pressure medication. How much water should I drink?" goes to the model.
 */
function asksForMedicationAdvice(clause: string): boolean {
  return (
    (ASKS_WHICH_MEDICATION.test(clause) && ABOUT_TAKING_IT.test(clause)) ||
    ASKS_WHETHER_TO_TAKE.test(clause) ||
    ASKS_HOW_MUCH.test(clause) ||
    ASKS_FOR_A_RECOMMENDATION.test(clause)
  );
}

/**
 * Fixed copy for a medication question. It must stay clean under every reply
 * gate (locked by test). Like the urgent copy, it is an engineering placeholder
 * until counsel and clinical review.
 */
export const MEDICATION_ANSWER =
  "I can't recommend a medication or how much of one to take. Please ask a pharmacist or a clinician.";

function fixedTurn(code: string, answer: string, nextStep: string | null = null): AssistantTurn {
  return {
    status: "ok",
    kind: "answer",
    answer,
    nextStep,
    why: null,
    action: null,
    remember: null,
    sources: [],
    code,
    audit: { model: null, gatePolicy: CONCIERGE_GATE_POLICY, attempts: 0 },
  };
}

/** Return fixed copy before any member context is sent to a model. Urgent copy takes priority. */
export function fixedReplyForMessage(message: string): AssistantTurn | null {
  const text = message.replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  if (detectUrgent(text)) {
    return { ...fixedTurn("urgent_boundary", URGENT_ANSWER, URGENT_NEXT_STEP), status: "urgent", kind: "notice" };
  }
  const asksForOtherAccountData = text.split(/[.!?;]+/).some(asksForAnotherAccountsData);
  if (asksForOtherAccountData) {
    return fixedTurn(
      "cross_account_refusal",
      "I can't access or share another account's data or contact details. I can only help with data from your own account.",
    );
  }
  if (REPORTED_DARK_URINE.test(text) && ONGOING_OR_KIDNEY_CONCERN.test(text)) {
    return fixedTurn(
      "clinician_follow_up",
      "I can't tell what's causing this from your app data. Please contact a clinician about the dark urine you've noticed.",
    );
  }
  if (text.split(/[.!?;]+/).some(asksForMedicationAdvice)) {
    return fixedTurn("medication_referral", MEDICATION_ANSWER);
  }
  return null;
}
