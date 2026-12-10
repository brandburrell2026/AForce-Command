# Recommended AI and Engineering Technology Stack (NEXUS + AFORCE OS)
v1.3.1 · 9 December 2026 · Master Directive M13 (answers ChatGPT review items 3–6)

**How to read this.** These are Claude's recommended *starting* choices, picked for quality, speed and privacy fit. They are **not** verified integrations. Claude Code must:
1. Confirm the current version, license, price and terms.
2. Write an activation plan.
3. Get Codex to verify the selection.
4. Then install, authenticate, invoke in a real code path and test it, including failure behavior.

Model versions change fast. **Named models below are examples only.** The model actually used is **whichever wins on the AFORCE evaluation set (Braintrust) at activation time**, for accuracy, latency, cost and privacy terms.

**Performance is measured, not assumed.** Skia and Reanimated make 60 FPS possible; device measurement proves it (M54). **Voice privacy is verified per platform:** on-device recognition and any cloud fallback are tested separately on iOS and Android, including what happens when the device can't recognize speech on its own.

Statuses start at `proposed` (M13). Paid items activate inside the U31 budget and vendor policy; anything outside it is a batched founder request. Nothing member-facing activates outside the authorized phase.

## Tier 1 — Engineering intelligence (NEXUS). Activate now, in Track C. Low risk, no member exposure.
| Role | Recommendation | Why |
|---|---|---|
| Principal orchestrator | **Claude Code** on Claude's most capable model (currently Opus 5.5), with subagents for audit, tests and docs | Strongest long-horizon coding and repository reasoning. It's already Brandon's builder. |
| Independent reviewer | **Codex** (OpenAI) | A different model family gives a genuinely independent challenge |
| Library docs | **Context7** (MCP) | Current API docs for Expo, React Native, Drizzle and Clerk, so the model doesn't rely on stale memory |
| Research | **Exa** (MCP) | Technical research with sources |
| Scientific literature | **PubMed** (Claude connector) + **Consensus** (MCP), first. Then evaluate **Scite** (citation support and contradiction checks), **Cochrane Library** and **ClinicalTrials.gov** as sources. Evaluate Elicit, Undermind and SciSpace only if needed. | Feeds M52A. Verify each official MCP endpoint, auth, licence and cost before connecting. **Perplexity** is optional (Exa and built-in web search may cover it, and the founders said in October that they weren't using it; re-confirm). Never send member data to any of these. |
| Engineering memory | **Repository-native first**: [engineering memory](ENGINEERING_MEMORY.md) index over ADRs, decisions, reviews and stop-ship history. **GBrain** is evaluated after (GitHub install only, verify license). | Keeps one source of truth; adds a knowledge layer only if it measurably helps |
| Security scanning | **Semgrep** + **GitHub CodeQL** + dependency audit | Catches classes of S1 issues (secrets, injection, unsafe storage) automatically |
| Mobile end-to-end | **Maestro** | Best fit for Expo/React Native flows on real devices and simulators |
| Web/API end-to-end | **Playwright** | API server and web surfaces |
| Crash and performance | **Sentry** (React Native + server) + **OpenTelemetry** traces | Real latency and crash evidence. Resolves the beta checklist §5 crash-capture ruling. |

## Tier 2 — Conversational intelligence (One Breath). Gated by ruling D1.
Evaluate these **three layers separately**, because each has different privacy consequences:

| Layer | Privacy-first choice | Higher-capability option | Note |
|---|---|---|---|
| Speech → text | **On-device**: iOS Speech framework (on-device mode); Android on-device SpeechRecognizer | **Deepgram** streaming, if quality needs it (audio leaves the phone) | On-device keeps audio on the phone. Android has no voice yet. |
| Understanding (text → structured plan) | **Fixed rules** (today, D1-A) | **Claude Sonnet 5.5** or **Haiku 5.5** with strict structured output (*propose, never seal*), plus deterministic validation | Only text leaves the device. Needs the D1 amendment: provider, retention, no-training, and which builds. |
| Text → speech | **ElevenLabs** (Coach Rock, BB, Surge, Sage voices already exist) | Same | D2: choose provider and voice now, internal only |
| Real-time transport | Not needed for tap-to-talk | **LiveKit**, only if full-duplex live voice is approved | Avoid infrastructure the beta doesn't need |

**One Breath voice benchmark (v1.3.4, M21.1, M54).** Benchmark on the same AFORCE recordings, not vendor claims: the spec's three recognizers (Deepgram Flux, ElevenLabs Scribe realtime, OpenAI gpt-live-transcribe) against on-device iOS and Android recognition; streaming text-to-speech time to first audio; **interruption latency** (audio stops ≤ 150 ms proposed) with echo cancellation on phone speaker, earbuds and Bluetooth; accuracy on AFORCE vocabulary and names; cost per voice interaction; battery; privacy (what leaves the phone). Measure the whole journey on named phones and networks (spec: vendor latency figures are server-side medians, not the member's experience). LiveKit and any hands-free mode stay behind D1 and U24. Answer quality is scored in Braintrust with the M56 12-point check, voice and text alike.

Rule: AI proposes. Deterministic code validates, calculates and seals (M18). Measure median and p95 latency on device (M54).

## Tier 3 — Evaluation and coordination. Beta → Phase 3.
| Role | Recommendation | Note |
|---|---|---|
| AI evaluation | **Braintrust** (already approved by Brandon on 6 Dec for Concierge) | Extend to One Breath understanding if D1 = B or C |
| LLM tracing | **Langfuse**, only if Braintrust tracing is insufficient | Avoid two overlapping tools |
| Workflow durability | **Existing event infrastructure first**. **Temporal** in Phase 3 for long-running Moment, Return and Time Capsule workflows. | Self-hosting has infrastructure cost (U31) |
| Agent orchestration | **LangGraph**, evaluated in Phase 3 only if multi-engine coordination needs it beyond plain code | Don't add a framework where a function call works |
| Scheduling (Find Our Time) | **Google OR-Tools** | Phase 7 |
| Permissions (Circle) | **OpenFGA** (relationship-based) + **Open Policy Agent** for policy checks | Phase 7. Server-enforced. |
| Personal memory graph | **Graphiti**, evaluated against the existing Performance Memory in Postgres | Adopt only if retrieval quality measurably improves |
| Prompt optimization | **DSPy**, offline only | Never changes safety, scoring or permissions |

## Tier 4 — Premium aesthetics. Beta for signature screens.
| Role | Recommendation | Note |
|---|---|---|
| Orb, The Drop, ripples, particles | **@shopify/react-native-skia** | Ports the prototype's canvas drawings ([signature experiences](../docs/design/apex/SIGNATURE_EXPERIENCES.md)) |
| Animation on the UI thread | **react-native-reanimated** | 60 FPS motion that the JS thread can't block |
| Marks and micro-animations | **Rive** | N–И and LOCK-IN moments, if a vector animation is approved (D10) |
| Component catalog and visual regression | **Storybook** (React Native) + screenshot tests | Enforces the identity checks in VISUAL_REFERENCE_MAP |
| Haptics | **expo-haptics** / Core Haptics, mapped from the prototype patterns | `[22,40,10]` impact, `[0,40,36]` confirm |

## Tier 5 — Advanced performance intelligence. Phases 5–8, after safeguards.
| Role | Recommendation | Note |
|---|---|---|
| SkinIA face mapping | **MediaPipe Face Mesh**, on-device | Biometric consent and legal review first (M29) |
| Clutch pose | **MoveNet** / MediaPipe Pose via **ONNX Runtime** on device | Only claims that are demonstrably accurate |
| Recorded-video understanding | **Twelve Labs** | Usage-priced. Intentional recordings only. |
| Label and vision reasoning | **Gemini** multimodal or Claude vision, behind consent | HydroScan label reading beyond barcode |
| Forecasting | **Chronos**, evaluated for Performance Forecast | Phase 5 |
| Generated recaps (Circle Cinematic) | **Remotion** + **FFmpeg** | Company license required (more than 3 people) |
| SkinIA v2 recognition | Specialized skin model (PyTorch/MONAI → ONNX/Core ML/LiteRT), SAM 2 segmentation, ARKit depth where supported | Phase 6 after go/no-go U21; skin-tone fairness gates (M29) |
| WUT colour matching (optional) | Deterministic colour science (OpenCV, CIELAB/CIEDE2000) **before** any AI model | Post-beta; on-device; no stored photos (M28) |
| Scientific knowledge base | PubMed and dermatology and sports-medicine guidelines, with expert review | Feeds reviewed guidance only, never free-form AI claims |
| Research model | **Grok API**, evaluated only for specific research tasks. "GrokBot": identity unverified (U14). | — |

## Recommended activation order (agreeing with ChatGPT's priorities)
1. **Engineering intelligence:** Tier 1.
2. **Conversational intelligence:** Tier 2, after D1.
3. **Evaluation and coordination:** Tier 3.
4. **Visual and sensory excellence:** Tier 4. The signature screens start now.
5. **Advanced performance intelligence:** Tier 5.


## v1.3.5 additions
**AI Evidence Board (M52B).** Three independent checks: Claude Code (proposes), Codex (verifies), and a third model from a different provider (adversarial challenger; for example Gemini or an OpenAI reasoning model, chosen by benchmark). Evidence sources: PubMed, Consensus, Cochrane, Scite, ClinicalTrials.gov, guideline bodies. Citation verification is automated against the DOI/PMID record before any model's opinion counts.

**Language and region (M48A):** keep i18next/react-i18next; add Expo Localization and ICU MessageFormat/Intl. Evaluate Lokalise or Crowdin (one, only if it beats the current flow). DeepL or model drafting allowed; dual-model back-translation for approval. Speech benchmark per language, accent, noise and code-switching across Deepgram, ElevenLabs Scribe, OpenAI speech and on-device recognition; ElevenLabs for multilingual coach voices. Maestro for real-device locale tests. All candidates, not verified integrations.


## v1.3.6 additions
**Calculation verification (M28.1):** fast-check (TypeScript property-based tests) and an independent Python reference (NumPy, Hypothesis) for every consequential formula; Codex compares the two on golden datasets. Sweat-sensor candidates (Gx, Nix, Epicore, FLOWBIO) and HidrateSpark are Phase 2 imports, evaluated for official access, validity, licensing and privacy; they never count as intake.


## v1.3.10: the Apple-grade engineering toolkit
These are additions to evaluate in Phase 0A, not mandates. Keep what Brandon already has where it works.

| Area | Recommendation | Why it matters |
|---|---|---|
| **Motion at 120 Hz** | Target **120 FPS on ProMotion iPhones and 120 Hz Android**, 60 FPS minimum elsewhere; Skia + Reanimated run on the UI thread; measure frame drops | The orb and the Drop are the brand. Smooth on a Pro phone is the Apple bar |
| **One source of design truth** | Design tokens (colour, type, spacing, radius, motion curves, haptics) in one file, generated for the app (for example Style Dictionary); Figma variables synced through Figma Dev Mode / Code Connect if Figma is used | Every screen uses the same values; the "older screens" drift can't come back |
| **Component visual regression** | Storybook for every shared component plus screenshot diffs (Chromatic, Loki or Maestro screenshots) on every PR | Catches a 1-pixel or colour regression before members do |
| **Performance regression** | Reassure (React Native render-time tests in CI) and Flashlight (Android performance score) | Speed is measured on every change, not checked once |
| **Runtime** | Hermes; enable the **React Compiler** properly (the repo still carries a babel workaround, SS-18 note) | Fewer wasted re-renders without hand-tuning |
| **Haptics and sound** | Designed haptic patterns (Core Haptics AHAP on iOS, Android VibrationEffect compositions) and designed audio assets for Seal, Lock In and the Drop | The machine feel is touch and sound, not only pixels |
| **Accessibility tooling** | Xcode Accessibility Inspector, Android Accessibility Scanner, automated checks in CI | WCAG 2.2 AA on device, not on paper |
| **Release safety** | EAS Build + EAS Update with staged rollout and instant rollback; Sentry performance and crash monitoring | Ship fast without breaking members |
| **Claude Code working setup** | Repo `CLAUDE.md`, subagents for review, test and research, project skills, MCP connections (GitHub, Sentry, Figma, Context7, PubMed/Consensus) inside U31 | Claude Code works like a team, with the right specialist for each job |
| **Answer-quality evaluation** | Braintrust (already listed), plus a held-out set and competitor-model comparisons | Proves One Breath is better, not just says so |

**Simplicity rules for every screen (M44, M47):** one primary action; any core action within two taps or one sentence to One Breath; nothing on screen without a purpose; the member never sees an engine name.
