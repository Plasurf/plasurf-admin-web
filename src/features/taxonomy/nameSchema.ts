import { z } from 'zod';
import { TAXONOMY_NAME_MAX_LENGTH } from '../../domain/taxonomy';
import { hasUnstorableChar, normalizeText, textLength } from '../../domain/text';
import { taxonomyErrorMessage } from './messages';

/** 카테고리·레이블 표시 이름. 앞뒤 공백 제거·NFC 정규화 후 1~50 코드 포인트 (design/api/admin.md#분류-이름과-활성-여부) */
export const nameSchema = z
  .string()
  .refine((v) => !hasUnstorableChar(v), taxonomyErrorMessage('name', 'INVALID_FORMAT'))
  .refine((v) => normalizeText(v) !== '', taxonomyErrorMessage('name', 'REQUIRED'))
  .refine((v) => textLength(normalizeText(v)) <= TAXONOMY_NAME_MAX_LENGTH, taxonomyErrorMessage('name', 'TOO_LONG'));
