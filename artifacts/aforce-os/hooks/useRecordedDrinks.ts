/**
 * The member's private drink log (drinks that are not plain water), read for
 * Hydration's Today list (Founder demo v7.1, slice S2).
 *
 * Read only. These rows never become HydroState input. A failed read shows
 * nothing extra rather than a guess, and the cache is keyed by the signed-in
 * member so one account never sees another's drinks.
 */
import { useAuth } from '@clerk/expo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRecordedDrinks, type RecordedDrink } from '@/services/realApi';

export const RECORDED_DRINKS_KEY = 'recorded-drinks-v1';

export function useRecordedDrinks(): { drinks: RecordedDrink[]; refresh: () => void } {
  const { userId, isSignedIn, isLoaded } = useAuth();
  const owner = isLoaded && isSignedIn && userId ? userId : null;
  const queryClient = useQueryClient();
  const queryKey = [RECORDED_DRINKS_KEY, owner] as const;
  const query = useQuery({ queryKey, queryFn: () => getRecordedDrinks(25), enabled: !!owner, retry: false });
  return {
    drinks: query.isSuccess ? query.data : [],
    refresh: () => {
      if (owner) void queryClient.invalidateQueries({ queryKey, exact: true });
    },
  };
}
