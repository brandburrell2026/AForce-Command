/**
 * The HydroScan twin in a browser: nothing. It is drawn with Skia, which is
 * not loaded in the browser build, and the browser has no label reader to
 * place it. The phone builds never use this file.
 */
import type { HydroScanTwinProps } from './HydroScanTwin';

export type { HydroScanTwinProps } from './HydroScanTwin';

export function HydroScanTwin(_props: HydroScanTwinProps) {
  return null;
}
