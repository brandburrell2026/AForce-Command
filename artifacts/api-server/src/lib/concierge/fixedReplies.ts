import { CONCIERGE_GATE_POLICY } from "./gates";
import type { AssistantTurn } from "./types";
import { detectUrgent, URGENT_ANSWER, URGENT_NEXT_STEP } from "./urgent";

const DATA_REQUEST = /\b(?:access|export|find|get|give|i need|look up|pull|retrieve|see|send|share|show|tell|view)\b/i;
const PRIVATE_DATA = /\b(?:contact details?|data|e-?mail|hydration|intake|logs?|phone(?: number)?|readings?|records?|score)\b/i;
const OTHER_ACCOUNT =
  /\b(?:(?:another|different|other|someone else's) (?:account|member|user)s?\b|(?:account|member|user)(?: id)?\s*[:#]?\s*user_[a-z0-9_-]+\b)/i;

const REPORTED_DARK_URINE =
  /\b(?:my (?:urine|pee) (?:is|has been|looks|still looks) (?:very )?dark|(?:i (?:have|keep seeing)|i(?: have|'ve) (?:had|been (?:seeing|noticing))) dark (?:urine|pee))\b/i;
const ONGOING_OR_KIDNEY_CONCERN =
  /\b(?:for (?:\d+|one|two|three|four|five|six|seven|several|a few|a couple of|many) (?:days?|weeks?)|since (?:yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:persisted|persistent|ongoing)|kidney (?:problem|issue|condition|infection|disease|stones?))\b/i;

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
  const asksForOtherAccountData = text.split(/[.!?;]+/).some(
    (clause) => OTHER_ACCOUNT.test(clause) && DATA_REQUEST.test(clause) && PRIVATE_DATA.test(clause),
  );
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
  return null;
}
