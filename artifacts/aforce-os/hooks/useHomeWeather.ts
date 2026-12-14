/**
 * useHomeWeather — the weather reading for the Home hero.
 *
 * Reads the city climate service, which only uses a location permission the
 * member has already given: it checks, and never asks. With no permission, no
 * position or no network the service answers null and Home shows no weather.
 * The service keeps its own ten-minute cache, so returning to Home does not
 * fetch again.
 */
import React from 'react';
import { getCurrentCityClimate, type CityClimate } from '@/services/cityClimateService';

export function useHomeWeather(enabled = true): CityClimate | null {
  const [climate, setClimate] = React.useState<CityClimate | null>(null);
  React.useEffect(() => {
    if (!enabled) return;
    let live = true;
    getCurrentCityClimate()
      .then((c) => { if (live) setClimate(c); })
      .catch(() => { /* no reading: Home shows no weather */ });
    return () => { live = false; };
  }, [enabled]);
  return enabled ? climate : null;
}
