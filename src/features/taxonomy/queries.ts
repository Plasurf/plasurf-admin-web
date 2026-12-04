import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import { fetchAllPages } from '../../lib/fetchAllPages';
import type { CategoryCreate, CategoryUpdate, LabelCreate, LabelUpdate } from '../../domain/taxonomy';

export const taxonomyKeys = {
  all: ['taxonomy'] as const,
  categories: ['taxonomy', 'categories'] as const,
  labels: ['taxonomy', 'labels'] as const,
};

export function useCategories() {
  const { taxonomy } = useClients();
  return useQuery({
    queryKey: taxonomyKeys.categories,
    queryFn: () => fetchAllPages((p) => taxonomy.listCategories(p)),
  });
}

export function useLabels() {
  const { taxonomy } = useClients();
  return useQuery({ queryKey: taxonomyKeys.labels, queryFn: () => fetchAllPages((p) => taxonomy.listLabels(p)) });
}

/** 분류 이름·아이콘이 바뀌면 장소 화면에도 반영되도록 장소 캐시도 무효화한다. */
function useInvalidateTaxonomy() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: taxonomyKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['places'] }),
    ]);
}

export function useSaveCategory() {
  const { taxonomy } = useClients();
  const invalidate = useInvalidateTaxonomy();
  return useMutation({
    mutationFn: (
      args: { mode: 'create'; input: CategoryCreate } | { mode: 'update'; code: string; input: CategoryUpdate },
    ) =>
      args.mode === 'create' ? taxonomy.createCategory(args.input) : taxonomy.updateCategory(args.code, args.input),
    onSuccess: invalidate,
  });
}

export function useSaveLabel() {
  const { taxonomy } = useClients();
  const invalidate = useInvalidateTaxonomy();
  return useMutation({
    mutationFn: (
      args: { mode: 'create'; input: LabelCreate } | { mode: 'update'; code: string; input: LabelUpdate },
    ) => (args.mode === 'create' ? taxonomy.createLabel(args.input) : taxonomy.updateLabel(args.code, args.input)),
    onSuccess: invalidate,
  });
}
