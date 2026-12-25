import type { UseFormRegisterReturn } from 'react-hook-form';
import { Textarea } from '@mantine/core';
import { z } from 'zod';
import { TAXONOMY_DESCRIPTION_MAX_LENGTH } from '../../domain/taxonomy';
import { hasUnstorableChar, INVALID_CHARACTER_MESSAGE, normalizeOptionalText, textLength } from '../../domain/text';

/** 분류 설명: 선택 입력, 앞뒤 공백 제거·NFC 정규화 후 최대 500자 (design/api/admin.md#분류-설명과-레이블-타입) */
export const descriptionSchema = z
  .string()
  .refine((v) => !hasUnstorableChar(v), INVALID_CHARACTER_MESSAGE)
  .refine(
    (v) => textLength(v) <= TAXONOMY_DESCRIPTION_MAX_LENGTH,
    `설명은 ${TAXONOMY_DESCRIPTION_MAX_LENGTH}자 이하로 줄여 주세요.`,
  );

/** 보낼 값. 비우면 null로 설명을 지운다. */
export const toDescription = (value: string) => normalizeOptionalText(value);

export function DescriptionField({
  value,
  description,
  error,
  registration,
}: {
  value: string;
  /** 입력 안내 */
  description: string;
  error: string | undefined;
  registration: UseFormRegisterReturn;
}) {
  return (
    <Textarea
      label="설명"
      description={`${description} 관리자만 봅니다. (${textLength(value)}/${TAXONOMY_DESCRIPTION_MAX_LENGTH}자)`}
      autosize
      minRows={2}
      maxRows={6}
      {...registration}
      error={error}
    />
  );
}
