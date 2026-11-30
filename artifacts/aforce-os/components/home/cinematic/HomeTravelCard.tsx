/**
 * HomeTravelCard — Founder demo v7.1's Travel card under Home's next-move
 * panel (D12, docs/visual-parity/v7-1 §5): shown only while the member has an
 * active trip in the Travel pilot, and it opens Travel.
 *
 * Everything on it is the member's own itinerary as they entered it. It does
 * not claim a live flight status (the demo's "On time" comes from a feed the
 * app does not read on Home), and it carries no photograph: Travel's own
 * photographs belong to the Travel page, and no two places share one.
 */
import React from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { AFPhotoCard } from '@/components/ui/AFPhotoCard';
import { useFeatureFlags } from '@/store/useAppStore';
import { travelPilotAvailable } from '@/featureFlags/flags';
import { useTravelJourney } from '@/hooks/useTravelJourney';
import { homeTravelClock, homeTravelEyebrow } from './homeCinematicLogic';

export function HomeTravelCard({ now }: { now: Date }) {
  const flags = useFeatureFlags();
  const { userId, isSignedIn } = useAuth();
  if (!travelPilotAvailable(flags) || !isSignedIn || !userId) return null;
  return <ActiveTrip key={userId} now={now} />;
}

function ActiveTrip({ now }: { now: Date }) {
  const { query } = useTravelJourney();
  const router = useRouter();
  const journey = query.data;
  // Nothing while loading, on an error, with no trip, or once the trip is finished:
  // Moments stays the way to add or manage a flight.
  if (query.isPending || query.isError || !journey || journey.completedAt) return null;
  const d = journey.details;
  return (
    <AFPhotoCard
      eyebrow={homeTravelEyebrow(d.departureDate, now)}
      title={`${d.origin} → ${d.destination} · ${homeTravelClock(d.departureTime)}`}
      subtitle={`${d.flightNumber} · from your itinerary`}
      minHeight={120}
      onPress={() => router.push('/travel-intelligence' as never)}
      testID="home-travel-card"
    />
  );
}
