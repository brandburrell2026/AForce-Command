# AFORCE OS build package

1. Put this folder in the AForce-Command repo as `docs/specs/aforce-os-build/`.
2. Open Claude Code at the repo root.
3. Paste the Step 1 prompt from `FEATURES.md`. It checks everything and changes no app code.
4. Then build one feature at a time with the Step 2 prompt. For hydration, use the prompt in `HYDRATION-AND-COACHES.md`, section 8.

| Item | What it is |
|---|---|
| `FEATURES.md` | Every prototype feature, what the repo has today, what to do, and what blocks it |
| `HYDRATION-AND-COACHES.md` | Full spec for the new hydration calculation and the AI coaches |
| `code/` | Tested TypeScript for the hydration target |
| `prototype/` | Prototype source, Dec 22, 2026. Reference only, never ship it. Photos and audio are not included; view them in the [live prototype](https://claude.ai/artifact/EJM72V47ZYQViuRcEpsbNV) |
| `reference/` | The original Dec 22 hydration engine, for comparison |

> **Prices removed.** Plan prices were replaced with `[price]` (and with `0` in the prototype JavaScript) before this folder was committed, because the repository is public. The figures are in the original package.
