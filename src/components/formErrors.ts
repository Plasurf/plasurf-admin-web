import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { isApiError } from '../clients/errors';

/**
 * 서버 fieldErrors를 폼 필드 오류로 옮긴다. 옮긴 항목이 있으면 true.
 * fieldMap으로 API 필드명을 폼 필드명으로 바꾸고, messages로 코드별 문구를 고른다.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  options: {
    fieldMap?: Record<string, Path<T>>;
    messages: (field: string, code: string) => string;
  },
): boolean {
  if (!isApiError(error) || error.fieldErrors.length === 0) return false;
  let first = true;
  for (const { field, code } of error.fieldErrors) {
    const target = options.fieldMap?.[field] ?? (field as Path<T>);
    setError(target, { message: options.messages(field, code) }, { shouldFocus: first });
    first = false;
  }
  return true;
}

/**
 * 서버 오류에 화면의 폼 필드로 옮길 수 있는 fieldErrors가 있는지. 없으면(폼에 없는 필드뿐이거나 fieldErrors가 비면)
 * 화면은 일반 오류 안내를 보여줘야 한다.
 */
export function hasFormFieldError(error: unknown, formFields: readonly string[], fieldMap?: Record<string, string>) {
  return isApiError(error) && error.fieldErrors.some((e) => formFields.includes(fieldMap?.[e.field] ?? e.field));
}
