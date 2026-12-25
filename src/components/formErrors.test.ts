import { describe, expect, it } from 'vitest';
import { ApiError } from '../clients/errors';
import { hasFormFieldError } from './formErrors';

const error = (...fields: string[]) =>
  new ApiError(400, 'PLACE_INVALID', '', { fieldErrors: fields.map((field) => ({ field, code: 'REQUIRED' })) });

describe('hasFormFieldError', () => {
  it('폼에 있는 필드(이름 바꿈 포함)로 옮길 오류가 있을 때만 true', () => {
    expect(hasFormFieldError(error('name'), ['name'])).toBe(true);
    expect(hasFormFieldError(error('position'), ['latitude'], { position: 'latitude' })).toBe(true);
    expect(hasFormFieldError(error('expectedVersion'), ['name'])).toBe(false);
    expect(hasFormFieldError(error(), ['name'])).toBe(false);
    expect(hasFormFieldError(new Error('x'), ['name'])).toBe(false);
  });
});
