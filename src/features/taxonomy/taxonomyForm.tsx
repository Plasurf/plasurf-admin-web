import type { UseFormRegisterReturn } from 'react-hook-form';
import { Alert, Button, Group, Switch, TextInput } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { z } from 'zod';
import { RequestId } from '../../components/QueryStates';
import { TAXONOMY_CODE_PATTERN } from '../../domain/taxonomy';
import { normalizeText } from '../../domain/text';
import { descriptionSchema } from './DescriptionField';
import { taxonomyErrorMessage } from './messages';
import { nameSchema } from './nameSchema';

/** 카테고리·레이블 폼의 공통 필드. 각 폼은 여기에 자기 필드(아이콘·순서, 타입)를 더한다. */
export const taxonomyBaseShape = {
  code: z.string().regex(TAXONOMY_CODE_PATTERN, taxonomyErrorMessage('code', 'INVALID_FORMAT')),
  name: nameSchema,
  description: descriptionSchema,
  active: z.boolean(),
};

/**
 * 수정에서 바뀐 필드만 고른다. 이름은 정규화해 비교하되 보낼 때는 입력값 그대로 보내고(서버가 정규화한다),
 * 나머지는 보낼 값끼리 비교한다(설명은 toDescription을 거친 값, 비우면 null).
 */
export function taxonomyChanges<T extends { name: string }>(
  next: T,
  original: { [K in keyof T]: T[K] | null },
  keys: readonly (keyof T)[],
) {
  const changes: Partial<T> = {};
  for (const key of keys) {
    const same = key === 'name' ? normalizeText(next.name) === original.name : next[key] === original[key];
    if (!same) changes[key] = next[key];
  }
  return changes;
}

export function CodeField({
  editing,
  example,
  registration,
  error,
}: {
  editing: boolean;
  example: string;
  registration: UseFormRegisterReturn;
  error?: string;
}) {
  return (
    <TextInput
      label="코드"
      description={editing ? '코드는 등록 후 바꿀 수 없습니다.' : `예: ${example} · 등록 후 바꿀 수 없습니다.`}
      disabled={editing}
      {...registration}
      error={error}
    />
  );
}

export function ActiveField({
  checked,
  onChange,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  description: string;
}) {
  return (
    <Switch
      label="사용"
      description={description}
      checked={checked}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}

/** 필드 오류로 옮길 수 없는 저장 실패 */
export function SaveErrorAlert({ error }: { error: unknown }) {
  return (
    <Alert color="red" icon={<IconAlertCircle />}>
      저장하지 못했습니다. 잠시 후 다시 시도해 주세요.
      <RequestId error={error} />
    </Alert>
  );
}

export function FormActions({ onCancel, saving }: { onCancel: () => void; saving: boolean }) {
  return (
    <Group justify="flex-end">
      <Button variant="default" onClick={onCancel}>
        취소
      </Button>
      <Button type="submit" loading={saving}>
        저장
      </Button>
    </Group>
  );
}
