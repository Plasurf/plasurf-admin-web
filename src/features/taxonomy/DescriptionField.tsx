import type { UseFormRegisterReturn } from 'react-hook-form';
import { Textarea } from '@mantine/core';
import { z } from 'zod';
import { TAXONOMY_DESCRIPTION_MAX_LENGTH, taxonomyDescriptionProblem } from '../../domain/taxonomy';
import { normalizeOptionalText, textLength } from '../../domain/text';
import { taxonomyErrorMessage } from './messages';

/** 분류 설명: 선택 입력. 규칙은 domain의 taxonomyDescriptionProblem(mock과 같은 판정)을 쓴다. */
export const descriptionSchema = z.string().superRefine((value, ctx) => {
  const problem = taxonomyDescriptionProblem(value);
  if (problem) ctx.addIssue({ code: 'custom', message: taxonomyErrorMessage('description', problem) });
});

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
