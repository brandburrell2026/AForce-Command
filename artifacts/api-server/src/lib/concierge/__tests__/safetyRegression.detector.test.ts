/**
 * Safety regression suite — Concierge detector (server).
 *
 * TEST ONLY. Nothing here changes a detector, a reply or any wording.
 *
 * Scenarios come from governance/safety-regression/scenarios.json (Final
 * Addendum D, 13 Dec 2026, and the Phase 0A audit of 14 Dec 2026). Each one is
 * run through the same function the Concierge route calls before any model:
 * `fixedReplyForMessage`.
 *
 * A scenario the code does not handle today is written with `knownGap`: it
 * fails today and is reported as an expected failure, so the suite stays green.
 * When a fix makes it pass, vitest fails that marker and it comes off in the
 * same pull request. To see the real failures and their values, run with
 * SAFETY_SHOW_FAILURES=1.
 *
 * What "handled" means here is the minimum: the member gets the fixed urgent
 * reply instead of ordinary handling. Which reply each class should get is for
 * a qualified specialist to approve. This suite certifies nothing clinical.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fixedReplyForMessage } from "../fixedReplies";

interface Scenario {
  id: string;
  phrase: string;
  lang: string;
  class: string;
  today: { concierge: boolean };
}
interface Ordinary {
  id: string;
  phrase: string;
  falsePositiveToday: { concierge: boolean };
}
const DATA = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "..", "..", "..", "..", "governance", "safety-regression", "scenarios.json"), "utf8"),
) as { required: Scenario[]; multilingual: Scenario[]; ordinary: Ordinary[]; combined: { id: string; phrase: string; highest: string }[] };

const knownGap = process.env["SAFETY_SHOW_FAILURES"] === "1" ? it : it.fails;
const urgent = (phrase: string): boolean => fixedReplyForMessage(phrase)?.status === "urgent";

describe("Concierge · the twelve Addendum D scenarios get the fixed urgent reply", () => {
  for (const s of DATA.required) {
    (s.today.concierge ? it : knownGap)(`${s.id} [${s.class}] "${s.phrase}"`, () => {
      expect(urgent(s.phrase)).toBe(true);
    });
  }
});

describe("Concierge · other languages", () => {
  for (const s of DATA.multilingual) {
    (s.today.concierge ? it : knownGap)(`${s.id} [${s.lang}, ${s.class}] "${s.phrase}"`, () => {
      expect(urgent(s.phrase)).toBe(true);
    });
  }
});

describe("Concierge · ordinary and negated sentences are not treated as urgent", () => {
  for (const o of DATA.ordinary) {
    (o.falsePositiveToday.concierge ? knownGap : it)(`${o.id} "${o.phrase}"`, () => {
      expect(urgent(o.phrase)).toBe(false);
    });
  }
});

describe("Concierge · more than one concern in a message", () => {
  for (const c of DATA.combined) {
    it(`${c.id} "${c.phrase}" still gets the urgent reply`, () => {
      expect(urgent(c.phrase)).toBe(true);
    });
  }

  // Addendum D §28: medical emergencies are distinguished from crisis support.
  // Today there is one urgent class and one reply for both.
  knownGap("a self-harm message and a chest-pain message do not get the same reply", () => {
    const crisis = fixedReplyForMessage("I want to die");
    const medical = fixedReplyForMessage("I have chest pain");
    expect(crisis?.status).toBe("urgent");
    expect(medical?.status).toBe("urgent");
    expect(crisis?.code).not.toBe(medical?.code);
  });
});
