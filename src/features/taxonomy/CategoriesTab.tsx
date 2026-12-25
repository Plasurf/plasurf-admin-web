import { useState } from 'react';
import { Badge, Button, Group, Table, Text } from '@mantine/core';
import { IconPencil, IconPlus } from '@tabler/icons-react';
import { CategoryIcon } from '../../components/CategoryIcon';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import type { AdminCategory } from '../../domain/taxonomy';
import { CategoryFormModal } from './CategoryFormModal';
import { useCategories } from './queries';

export function CategoriesTab() {
  const categories = useCategories();
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const items = categories.data ?? [];
  const nextSortOrder = items.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 10;

  return (
    <>
      <Group justify="space-between" mb="sm">
        <Text size="sm" c="dimmed">
          평면 목록입니다. 장소마다 하나 이상 붙이고 그중 하나를 대표로 고릅니다.
        </Text>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          카테고리 추가
        </Button>
      </Group>

      {categories.isPending ? (
        <SectionLoader />
      ) : categories.isError ? (
        <QueryError error={categories.error} onRetry={() => void categories.refetch()} />
      ) : (
        <Table.ScrollContainer minWidth={640}>
          <Table verticalSpacing="sm" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={80}>순서</Table.Th>
                <Table.Th>이름</Table.Th>
                <Table.Th>코드</Table.Th>
                <Table.Th>사용 장소 (대표)</Table.Th>
                <Table.Th>상태</Table.Th>
                <Table.Th w={80} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((category) => (
                <Table.Tr key={category.code} c={category.active ? undefined : 'dimmed'}>
                  <Table.Td>{category.sortOrder}</Table.Td>
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      <CategoryIcon iconCode={category.iconCode} />
                      {category.name}
                    </Group>
                    {category.description && (
                      <Text size="xs" c="dimmed" lineClamp={2} maw={360}>
                        {category.description}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" ff="monospace">
                      {category.code}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    {category.placeCount}곳 ({category.primaryPlaceCount})
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={category.active ? 'green' : 'gray'}>
                      {category.active ? '사용' : '중지'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Button
                      size="compact-sm"
                      variant="subtle"
                      leftSection={<IconPencil size={14} />}
                      onClick={() => setEditing(category)}
                    >
                      수정
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}

      {editing && (
        <CategoryFormModal
          category={editing === 'new' ? null : editing}
          nextSortOrder={nextSortOrder}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
