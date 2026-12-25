import { useState } from 'react';
import { Badge, Button, Group, Table, Text } from '@mantine/core';
import { IconPencil, IconPlus } from '@tabler/icons-react';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { LABEL_TYPE_LABELS, type AdminLabel } from '../../domain/taxonomy';
import { LabelFormModal } from './LabelFormModal';
import { useLabels } from './queries';

export function LabelsTab() {
  const labels = useLabels();
  const [editing, setEditing] = useState<AdminLabel | 'new' | null>(null);

  return (
    <>
      <Group justify="space-between" mb="sm">
        <Text size="sm" c="dimmed">
          음식 계열·대표 메뉴·분위기·시설·이용 조건을 나타냅니다. 대표가 없고 장소당 개수 제한이 없습니다. 확인된 특성만
          붙입니다.
        </Text>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          레이블 추가
        </Button>
      </Group>

      {labels.isPending ? (
        <SectionLoader />
      ) : labels.isError ? (
        <QueryError error={labels.error} onRetry={() => void labels.refetch()} />
      ) : (
        <Table.ScrollContainer minWidth={640}>
          <Table verticalSpacing="sm" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>이름</Table.Th>
                <Table.Th>타입</Table.Th>
                <Table.Th>코드</Table.Th>
                <Table.Th>사용 장소</Table.Th>
                <Table.Th>상태</Table.Th>
                <Table.Th w={80} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {(labels.data ?? []).map((label) => (
                <Table.Tr key={label.code} c={label.active ? undefined : 'dimmed'}>
                  <Table.Td>
                    {label.name}
                    {label.description && (
                      <Text size="xs" c="dimmed" lineClamp={2} maw={360}>
                        {label.description}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    {label.type ? (
                      LABEL_TYPE_LABELS[label.type]
                    ) : (
                      <Text size="sm" c="dimmed">
                        미지정
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" ff="monospace">
                      {label.code}
                    </Text>
                  </Table.Td>
                  <Table.Td>{label.placeCount}곳</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={label.active ? 'green' : 'gray'}>
                      {label.active ? '사용' : '중지'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Button
                      size="compact-sm"
                      variant="subtle"
                      leftSection={<IconPencil size={14} />}
                      onClick={() => setEditing(label)}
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

      {editing && <LabelFormModal label={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
