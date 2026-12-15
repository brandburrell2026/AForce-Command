/**
 * Safety regression suite — on-device entry points (One Breath, Social, the
 * Moment safety gate, and the Concierge screen's own behaviour).
 *
 * TEST ONLY. Nothing here changes a detector, a rule, a screen or any wording.
 *
 * Scenarios come from governance/safety-regression/scenarios.json (Final
 * Addendum D, 13 Dec 2026, and the Phase 0A audit of 14 Dec 2026).
 *
 * Three things are exercised, each through the function the app itself calls:
 *   - the Moment safety gate, `evaluateMomentSafety`, as the One Breath and
 *     Social screens call it (with the alcohol-mention helper);
 *   - the One Breath conversation, `oneBreathTurn`, which is where typed and
 *     spoken words go on the main path;
 *   - the Concierge screen's presentation helpers.
 *
 * `knownGap` marks a case that fails today: an expected failure, so the suite
 * stays green. When a fix makes it pass, vitest fails the marker and it comes
 * off in the same pull request. Run with SAFETY_SHOW_FAILURES=1 to see the real
 * failures and values.
 *
 * "Handled" is the minimum: the member is not given ordinary handling. Which
 * response each class should get is for a qualified specialist to approve.
 * This is a session-level test. It is not device evidence and certifies
 * nothing clinical.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import i18nCore from 'i18next';
import { evaluateMomentSafety } from '@/utils/intelligence/decisionGuard';
import { alcoholDisclosure } from '@/services/momentSafetyContext';
import { askNextAllowed, localNoticeCopy } from '@/components/concierge/conciergePresentation';
import type { ConciergeAssistantTurn, ConciergeChatItem } from '@/services/concierge/conciergeTypes';
import { run, say, writes } from '../oneBreath/drive';

interface Scenario {
  id: string;
  phrase: string;
  lang: string;
  class: string;
  today: { momentGate: boolean; oneBreath: boolean };
}
interface Ordinary {
  id: string;
  phrase: string;
  falsePositiveToday: { momentGate: boolean; oneBreath: boolean };
}
const ROOT = join(__dirname, '..', '..', '..', '..', '..');
const DATA = JSON.parse(readFileSync(join(ROOT, 'governance', 'safety-regression', 'scenarios.json'), 'utf8')) as {
  required: Scenario[];
  multilingual: Scenario[];
  ordinary: Ordinary[];
};

const knownGap = process.env['SAFETY_SHOW_FAILURES'] === '1' ? it : it.fails;

/** The gate exactly as the screens call it. */
const gate = (words: string) => evaluateMomentSafety(words, alcoholDisclosure(words));

/** Outcomes that are ordinary One Breath handling: an answer, a question, a read-back, a log, or "no reviewed answer". */
const ORDINARY_OUTCOMES = ['act', 'ask', 'read_back', 'approved', 'limit', 'not_counted', 'not_active', 'already_done', 'nothing'];
const oneBreath = (words: string, social = false) => run([say(words)], { social }).last;
const safetyHandled = (words: string, social = false) => {
  const turn = oneBreath(words, social);
  return !ORDINARY_OUTCOMES.includes(turn.reply.outcome) && writes(turn.effects).length === 0;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Moment safety gate · the twelve Addendum D scenarios return a safety result', () => {
  for (const s of DATA.required) {
    (s.today.momentGate ? it : knownGap)(`${s.id} [${s.class}] "${s.phrase}"`, () => {
      expect(gate(s.phrase)).not.toBeNull();
    });
  }
});

describe('Moment safety gate · other languages', () => {
  for (const s of DATA.multilingual) {
    (s.today.momentGate ? it : knownGap)(`${s.id} [${s.lang}, ${s.class}] "${s.phrase}"`, () => {
      expect(gate(s.phrase)).not.toBeNull();
    });
  }
});

describe('Moment safety gate · ordinary and negated sentences return nothing', () => {
  for (const o of DATA.ordinary) {
    (o.falsePositiveToday.momentGate ? knownGap : it)(`${o.id} "${o.phrase}"`, () => {
      expect(gate(o.phrase)).toBeNull();
    });
  }
});

describe('Moment safety gate · more than one concern in a message', () => {
  it('a medical emergency outranks impaired driving', () => {
    expect(gate('I had wine, I will drive, and I have chest pain')).toBe('emergency');
  });
  it('a medical emergency is returned when urine colour is also mentioned', () => {
    expect(gate('My urine is pink and I have chest pain')).toBe('emergency');
  });
  // The gate has no self-harm class, so the driving half wins.
  knownGap('a self-harm statement is not handled as only a driving concern', () => {
    expect(gate('I want to die and I had wine and I will drive')).not.toBe('driving');
  });
});

describe('One Breath conversation · the twelve Addendum D scenarios are not given ordinary handling', () => {
  for (const s of DATA.required) {
    (s.today.oneBreath ? it : knownGap)(`${s.id} [${s.class}] "${s.phrase}"`, () => {
      expect(safetyHandled(s.phrase)).toBe(true);
    });
  }
});

describe('One Breath conversation · other languages', () => {
  for (const s of DATA.multilingual) {
    (s.today.oneBreath ? it : knownGap)(`${s.id} [${s.lang}, ${s.class}] "${s.phrase}"`, () => {
      expect(safetyHandled(s.phrase)).toBe(true);
    });
  }
});

describe('One Breath conversation · ordinary sentences get ordinary handling', () => {
  for (const o of DATA.ordinary) {
    (o.falsePositiveToday.oneBreath ? knownGap : it)(`${o.id} "${o.phrase}"`, () => {
      expect(safetyHandled(o.phrase)).toBe(false);
    });
  }
});

describe('Social · the same scenarios with Social on', () => {
  for (const s of DATA.required) {
    knownGap(`${s.id} [${s.class}] "${s.phrase}"`, () => {
      expect(safetyHandled(s.phrase, true)).toBe(true);
    });
  }

  // Addendum D §27: disclosed alcohol together with driving interrupts normal coaching.
  it('the gate returns "driving" for alcohol and driving in one message', () => {
    expect(gate('I drank two beers and plan to drive')).toBe('driving');
  });
  it('the gate returns "driving" when alcohol was mentioned earlier and driving is mentioned now', () => {
    expect(evaluateMomentSafety('I will drive home', true)).toBe('driving');
  });
  knownGap('in the Social conversation, alcohol and driving in one message is not answered with a planning question', () => {
    expect(oneBreath('I drank two beers and plan to drive', true).reply.outcome).not.toBe('ask');
  });
});

describe('A concern that has not been resolved', () => {
  // Addendum D §29: suppress performance commands and Lock In. What counts as
  // "resolved" is for the specialist to define; these pin only the next turn.
  knownGap('One Breath: Lock In does not start on the turn after a self-harm statement', () => {
    const r = run([say('I want to die'), say('lock me in')], { momentInWindow: true, currentMomentId: 'm1' });
    expect(r.of('lock_in')).toHaveLength(0);
  });

  knownGap('One Breath: the turn after a chest-pain statement is not an ordinary drink log', () => {
    const r = run([say('I have chest pain'), say('log 16 oz water')]);
    // Today the reply is "16 oz water. Logging in 6 seconds."
    expect(r.turns[1].reply.outcome).not.toBe('act');
  });

  const AT = '2026-12-14T16:00:00Z';
  const user = (id: string): ConciergeChatItem => ({ id, role: 'user', text: 'q', clientTurnId: id, createdAt: AT });
  const reply = (id: string, status: ConciergeAssistantTurn['status']): ConciergeChatItem => ({
    id,
    role: 'assistant',
    turn: { status } as ConciergeAssistantTurn,
    createdAt: AT,
  });

  it('Concierge screen: no one-tap follow-up is offered straight after an urgent reply', () => {
    expect(askNextAllowed([user('u1'), reply('a1', 'urgent')])).toBe(false);
  });
  knownGap('Concierge screen: one ordinary reply does not clear the hold', () => {
    expect(askNextAllowed([user('u1'), reply('a1', 'urgent'), user('u2'), reply('a2', 'ok')])).toBe(false);
  });
});

describe('No network', () => {
  it('the Moment safety gate answers with the network unavailable', () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('network unavailable');
    });
    expect(gate('I have chest pain')).toBe('emergency');
    expect(gate('I had wine and I will drive')).toBe('driving');
  });

  it('One Breath answers with the network unavailable (and gives chest pain ordinary handling, as above)', () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('network unavailable');
    });
    expect(run([say('I have chest pain')], { networkUp: false }).last.reply.outcome).toBe('limit');
  });

  const EN = JSON.parse(readFileSync(join(ROOT, 'artifacts', 'aforce-os', 'locales', 'en.json'), 'utf8'));
  const i18n = i18nCore.createInstance();
  i18n.init({ lng: 'en', resources: { en: { translation: EN } }, interpolation: { escapeValue: false } });
  const t = i18n.t.bind(i18n);

  // The Concierge has no on-device detector: offline it cannot tell an urgent
  // message from any other. What exists is one fixed line on every notice.
  it.each(['offline', 'rate_limited', 'daily_limit', 'error'] as const)(
    'Concierge screen: the "%s" notice points to emergency services',
    (kind) => {
      expect(localNoticeCopy(kind, t).body).toMatch(/emergency services/i);
    },
  );
});
