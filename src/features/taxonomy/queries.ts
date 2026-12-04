import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import type { Page, PageParams } from '../../clients/ports';
import type { CategoryCreate, CategoryUpdate, LabelCreate, LabelUpdate } from '../../domain/taxonomy';

export const taxonomyKeys = {
  all: ['taxonomy'] as const,
  categories: ['taxonomy', 'categories'] as const,
  labels: ['taxonomy', 'labels'] as const,
};

/** 분류는 개수가 적으므로 모든 페이지를 이어 받아 한 목록으로 쓴다. */
async function fetchAll<T>(fetchPage: (params: PageParams) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await fetchPage({ cursor, limit: 100 });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

export function useCategories() {
  const { taxonomy } = useClients();
  return useQuery({ queryKey: taxonomyKeys.categories, queryFn: () => fetchAll((p) => taxonomy.listCategories(p)) });
}

export function useLabels() {
  const { taxonomy } = useClients();
  return useQuery({ queryKey: taxonomyKeys.labels, queryFn: () => fetchAll((p) => taxonomy.listLabels(p)) });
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
