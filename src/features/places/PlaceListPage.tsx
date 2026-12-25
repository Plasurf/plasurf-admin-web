import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, Center, Group, Image, Select, Stack, Table, Text, TextInput } from '@mantine/core';
import { IconPhotoOff, IconPlus, IconSearch } from '@tabler/icons-react';
import { CategoryIcon } from '../../components/CategoryIcon';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import {
  BUSINESS_STATUSES,
  BUSINESS_STATUS_LABELS,
  displayAddress,
  type BusinessStatus,
  type PlaceSearchParams,
} from '../../domain/place';
import { BusinessStatusBadge } from './BusinessStatusBadge';
import { useCategories } from '../taxonomy/queries';
import { usePlaceSearch } from './queries';

/** 검색 조건은 URL에 둔다. 새로고침·공유해도 같은 결과를 본다. */
function useSearchState(): [PlaceSearchParams, (next: PlaceSearchParams) => void] {
  const [params, setParams] = useSearchParams();
  const status = params.get('status');
  const current: PlaceSearchParams = {
    q: params.get('q') ?? undefined,
    businessStatus: BUSINESS_STATUSES.includes(status as BusinessStatus) ? (status as BusinessStatus) : undefined,
    primaryCategoryCode: params.get('category') ?? undefined,
  };
  const update = (next: PlaceSearchParams) => {
    const search = new URLSearchParams();
    if (next.q) search.set('q', next.q);
    if (next.businessStatus) search.set('status', next.businessStatus);
    if (next.primaryCategoryCode) search.set('category', next.primaryCategoryCode);
    setParams(search, { replace: true });
  };
  return [current, update];
}

export function PlaceListPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchState();
  const [query, setQuery] = useState(search.q ?? '');
  // 뒤로·앞으로 가기 등으로 주소의 검색어가 바뀌면 입력칸도 맞춘다(렌더 중 상태 조정).
  const [syncedQ, setSyncedQ] = useState(search.q);
  if (syncedQ !== search.q) {
    setSyncedQ(search.q);
    setQuery(search.q ?? '');
  }
  // 필터를 바꿀 때는 입력칸에 보이는 검색어로 함께 검색한다.
  const typedQ = query.trim() || undefined;
  const result = usePlaceSearch(search);
  const categories = useCategories();
  const items = result.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <PageHeader
        title="장소"
        description="공용 장소를 찾고 등록·수정합니다. 폐업 장소도 검색됩니다."
        actions={
          <Button component={Link} to="/places/new" leftSection={<IconPlus size={16} />}>
            장소 등록
          </Button>
        }
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSearch({ ...search, q: typedQ });
        }}
      >
        <Group gap="sm" mb="md" align="flex-end" wrap="wrap">
          <TextInput
            flex="1 1 280px"
            placeholder="장소명 또는 도로명주소"
            leftSection={<IconSearch size={16} />}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            aria-label="검색어"
          />
          <Select
            w={140}
            aria-label="영업 상태"
            data={[
              { value: 'all', label: '전체 상태' },
              ...BUSINESS_STATUSES.map((s) => ({ value: s, label: BUSINESS_STATUS_LABELS[s] })),
            ]}
            value={search.businessStatus ?? 'all'}
            onChange={(value) =>
              setSearch({
                ...search,
                q: typedQ,
                businessStatus: value && value !== 'all' ? (value as BusinessStatus) : undefined,
              })
            }
            allowDeselect={false}
          />
          <Select
            w={170}
            aria-label="대표 카테고리"
            data={[
              { value: 'all', label: '전체 대표 카테고리' },
              ...(categories.data ?? []).map((c) => ({ value: c.code, label: c.active ? c.name : `${c.name} (중지)` })),
            ]}
            value={search.primaryCategoryCode ?? 'all'}
            onChange={(value) =>
              setSearch({ ...search, q: typedQ, primaryCategoryCode: value && value !== 'all' ? value : undefined })
            }
            allowDeselect={false}
          />
          <Button type="submit" variant="light">
            검색
          </Button>
        </Group>
      </form>

      {result.isPending ? (
        <SectionLoader />
      ) : result.isError ? (
        <QueryError error={result.error} onRetry={() => void result.refetch()} />
      ) : items.length === 0 ? (
        <Center py="xl">
          <Stack align="center" gap={4}>
            <Text>조건에 맞는 장소가 없습니다.</Text>
            <Text size="sm" c="dimmed">
              검색어를 바꾸거나 새 장소를 등록하세요.
            </Text>
          </Stack>
        </Center>
      ) : (
        <>
          <Table.ScrollContainer minWidth={760}>
            <Table verticalSpacing="sm" highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>이름</Table.Th>
                  <Table.Th>대표 카테고리</Table.Th>
                  <Table.Th>주소</Table.Th>
                  <Table.Th>영업 상태</Table.Th>
                  <Table.Th>상태 확인</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {items.map((place) => {
                  const address = displayAddress(place);
                  return (
                    <Table.Tr
                      key={place.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/places/${place.id}`)}
                    >
                      <Table.Td>
                        <Group gap="sm" wrap="nowrap">
                          {place.photo ? (
                            <Image src={place.photo.url} alt="" w={40} h={40} radius="sm" fit="cover" />
                          ) : (
                            <Center w={40} h={40} bg="gray.1" bdrs="sm" c="gray.5">
                              <IconPhotoOff size={16} />
                            </Center>
                          )}
                          <Text
                            component={Link}
                            to={`/places/${place.id}`}
                            fw={500}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {place.name}
                          </Text>
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Group gap={6} wrap="nowrap">
                          <CategoryIcon iconCode={place.primaryCategory.iconCode} />
                          {place.primaryCategory.name}
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" c={address.kind === 'road' || address.kind === 'lot' ? undefined : 'dimmed'}>
                          {address.text}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <BusinessStatusBadge status={place.businessStatus} />
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" c={place.businessStatusVerifiedAt ? undefined : 'dimmed'}>
                          {place.businessStatusVerifiedAt
                            ? formatDateTime(place.businessStatusVerifiedAt)
                            : '기본값 (미확인)'}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {result.hasNextPage && (
            <Center mt="md">
              <Button variant="default" onClick={() => void result.fetchNextPage()} loading={result.isFetchingNextPage}>
                더 보기
              </Button>
            </Center>
          )}
        </>
      )}
    </>
  );
}
