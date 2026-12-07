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
  return null;
}
