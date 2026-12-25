import { z } from 'zod';
import { taxonomyNameProblem } from '../../domain/taxonomy';
import { taxonomyErrorMessage } from './messages';

/** 카테고리·레이블 표시 이름. 규칙은 domain의 taxonomyNameProblem(mock과 같은 판정)을 쓴다. */
export const nameSchema = z.string().superRefine((value, ctx) => {
  const problem = taxonomyNameProblem(value);
  if (problem) ctx.addIssue({ code: 'custom', message: taxonomyErrorMessage('name', problem) });
});
