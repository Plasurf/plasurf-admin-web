import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import type { AdminPlace, PlaceSearchParams, PlaceWrite } from '../../domain/place';

export const placeKeys = {
  all: ['places'] as const,
  search: (params: PlaceSearchParams) => ['places', 'search', params] as const,
  detail: (placeId: string) => ['places', 'detail', placeId] as const,
};

export function usePlaceSearch(params: PlaceSearchParams) {
  const { places } = useClients();
  return useInfiniteQuery({
    queryKey: placeKeys.search(params),
    queryFn: ({ pageParam }) => places.search({ ...params, cursor: pageParam, limit: 20 }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function usePlace(placeId: string) {
  const { places } = useClients();
  return useQuery({ queryKey: placeKeys.detail(placeId), queryFn: () => places.get(placeId) });
}

function useOnPlaceSaved() {
  const queryClient = useQueryClient();
  return (saved: AdminPlace) => {
    queryClient.setQueryData(placeKeys.detail(saved.place.id), saved);
    // 검색 결과와 분류별 사용 장소 수가 바뀔 수 있다.
    void queryClient.invalidateQueries({ queryKey: ['places', 'search'] });
    void queryClient.invalidateQueries({ queryKey: ['taxonomy'] });
  };
}

export function useCreatePlace() {
  const { places } = useClients();
  const onSaved = useOnPlaceSaved();
  return useMutation({ mutationFn: (input: PlaceWrite) => places.create(input), onSuccess: onSaved });
}

/** expectedVersion은 편집을 시작한 장소의 version. 다르면 409 PLACE_VERSION_CONFLICT */
export function useUpdatePlace(placeId: string, expectedVersion: () => string) {
  const { places } = useClients();
  const onSaved = useOnPlaceSaved();
  return useMutation({
    mutationFn: (input: PlaceWrite) => places.update(placeId, input, expectedVersion()),
    onSuccess: onSaved,
  });
}
