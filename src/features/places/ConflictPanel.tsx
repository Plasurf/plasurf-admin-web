import { useState } from 'react';
import { Alert, Button, Group, Paper, Radio, Stack, Text } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { formatDateTime } from '../../components/format';
import type { AdminPlace } from '../../domain/place';
import {
  CONFLICT_GROUPS,
  describeGroup,
  type ConflictAnalysis,
  type ConflictChoice,
  type ConflictGroupKey,
} from './placeConflict';
import type { PlaceFormValues } from './placeForm';

const labelOf = (key: ConflictGroupKey) => CONFLICT_GROUPS.find((g) => g.key === key)!.label;

/**
 * 409 PLACE_VERSION_CONFLICT 이후의 비교 화면. 입력한 내용은 그대로 두고,
 * 둘 다 바꾼 묶음만 내 값/최신 값 중 고르게 한다.
 */
export function ConflictPanel({
  latest,
  mine,
  theirs,
  analysis,
  names,
  onApply,
  onDiscard,
}: {
  latest: AdminPlace;
  mine: PlaceFormValues;
  theirs: PlaceFormValues;
  analysis: ConflictAnalysis;
  names: { category: (code: string) => string; label: (code: string) => string };
  onApply: (choices: Partial<Record<ConflictGroupKey, ConflictChoice>>) => void;
  onDiscard: () => void;
}) {
  const [choices, setChoices] = useState<Partial<Record<ConflictGroupKey, ConflictChoice>>>({});
  const unresolved = analysis.conflicts.filter((key) => !choices[key]);

  return (
    <Alert
      color="amber"
      icon={<IconAlertCircle />}
      title="다른 관리자가 먼저 이 장소를 수정했습니다"
      data-testid="place-conflict"
    >
      <Stack gap="md">
        <Text size="sm">
          입력한 내용은 그대로 있습니다. 최신 정보({formatDateTime(latest.updatedAt)} 수정)와 비교해 반영할 값을 고른 뒤
          다시 저장하세요.
        </Text>

        {analysis.takenFromLatest.length > 0 && (
          <Text size="sm">
            <b>최신 값으로 반영:</b> {analysis.takenFromLatest.map(labelOf).join(', ')}
            <Text span size="xs" c="dimmed">
              {' '}
              (다른 관리자만 바꾼 항목)
            </Text>
          </Text>
        )}
        {analysis.keptMine.length > 0 && (
          <Text size="sm">
            <b>내 값 유지:</b> {analysis.keptMine.map(labelOf).join(', ')}
            <Text span size="xs" c="dimmed">
              {' '}
              (나만 바꾼 항목)
            </Text>
          </Text>
        )}

        {analysis.conflicts.length > 0 && (
          <Stack gap="xs">
            <Text size="sm" fw={600}>
              둘 다 바꾼 항목 ({analysis.conflicts.length}) · 하나씩 골라 주세요
            </Text>
            {analysis.conflicts.map((key) => (
              <Paper key={key} withBorder p="sm" radius="md" bg="white">
                <Radio.Group
                  label={labelOf(key)}
                  value={choices[key] ?? null}
                  onChange={(value) => setChoices((prev) => ({ ...prev, [key]: value as ConflictChoice }))}
                >
                  <Stack gap={6} mt={6}>
                    <Radio value="mine" label={<Choice prefix="내 값" text={describeGroup(mine, key, names)} />} />
                    <Radio
                      value="theirs"
                      label={<Choice prefix="최신 값" text={describeGroup(theirs, key, names)} />}
                    />
                  </Stack>
                </Radio.Group>
              </Paper>
            ))}
          </Stack>
        )}

        <Group gap="sm">
          <Button size="sm" onClick={() => onApply(choices)} disabled={unresolved.length > 0}>
            {analysis.conflicts.length > 0 ? '선택한 값으로 반영' : '최신 정보에 내 변경 반영'}
          </Button>
          <Button size="sm" variant="default" onClick={onDiscard}>
            내 변경 버리고 최신 정보로
          </Button>
          {unresolved.length > 0 && (
            <Text size="xs" c="dimmed">
              {unresolved.length}개 항목을 더 골라야 합니다.
            </Text>
          )}
        </Group>
      </Stack>
    </Alert>
  );
}

function Choice({ prefix, text }: { prefix: string; text: string }) {
  return (
    <Text size="sm" component="span">
      <Text span fw={500}>
        {prefix}:
      </Text>{' '}
      {text}
    </Text>
  );
}
