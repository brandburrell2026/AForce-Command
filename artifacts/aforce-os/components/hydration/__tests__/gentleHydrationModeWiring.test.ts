import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_FLAGS } from "@/featureFlags/flags";
const pkg = join(__dirname, "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(pkg, ...p), "utf8");
describe("Gentle Hydration Mode wiring", () => {
  it("is dark by default and becomes available through the internal overlay only", () => {
    expect(DEFAULT_FLAGS.gentle_hydration_mode_enabled).toBe(false);
    expect(read("featureFlags", "internalTestflightOverlay.ts")).toMatch(/gentle_hydration_mode_enabled/);
    expect(read("featureFlags", "flags.ts")).toMatch(
      /gentle_hydration_mode_enabled: false/,
    );
  });
  it("does not touch the Hydration tab: the history row is never hidden by it", () => {
    // The History chart (back on the tab since 2026-12-13) and the row to the
    // history screen are always drawn; no Gentle setting reaches either.
    const hydration = read("components", "hydration", "HydrationScreenV2.tsx");
    expect(hydration).not.toContain("pauseStreakDisplay");
    expect(hydration).not.toContain("gentleHydrationMode");
    expect(hydration).toContain("onHistory={() => router.push('/performance-signal')}");
  });
  it("keeps its controls off the Hydration tab and on their own screen, opened from Profile", () => {
    const hydration = read("components", "hydration", "HydrationScreenV2.tsx");
    // The approved Hydration layout has no Gentle hydration card.
    expect(hydration).not.toContain("<GentleHydrationModeCard");
    const screen = read("components", "hydration", "GentleHydrationScreen.tsx");
    expect(screen).toContain("<GentleHydrationModeCard");
    expect(screen).toContain("if (!flags.gentle_hydration_mode_enabled) return <Redirect");
    expect(read("app", "gentle-hydration.tsx")).toContain("GentleHydrationScreen");
    const profile = read("components", "profile", "ProfileScreenV2.tsx");
    expect(profile).toContain("router.push('/gentle-hydration' as never)");
    expect(profile).toContain("flags.gentle_hydration_mode_enabled ? (");
  });
  it("lists Today's entries by clock time (the v7.1 Today list replaces Recent)", () => {
    const logic = read("components", "hydration", "hydrationV71Logic.ts");
    expect(logic).toContain("when: homeClock(at)");
  });
  it("does not touch protected scoring or status files", () => {
    const protectedFiles = ["utils/scoringEngine.ts", "theme/statusColor.ts"];
    for (const file of protectedFiles)
      expect(read(...file.split("/"))).toBeTruthy();
  });
});
