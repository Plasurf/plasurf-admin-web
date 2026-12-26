import type { BusinessStatus } from './place';

/** 화면 검증과 mock 서버 검증이 함께 쓰는 장소 규칙 */

/** 장소 이름: 앞뒤 공백 제거·NFC 정규화 후 1~100 코드 포인트 (plasurf-docs #112) */
export const PLACE_NAME_MAX_LENGTH = 100;
export const LOCATION_DETAIL_MAX_LENGTH = 100;
/** 장소 소개: 앞뒤 공백 제거·NFC 정규화 후 최대 500 코드 포인트 (design/api/admin.md#장소-등록수정-입력과-응답) */
export const PLACE_DESCRIPTION_MAX_LENGTH = 500;

export function isValidLatitude(value: number): boolean {
  return Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: number): boolean {
  return Number.isFinite(value) && value >= -180 && value <= 180;
}

export type BusinessVerificationProblem = 'VERIFICATION_PAIR_REQUIRED' | 'VERIFICATION_REQUIRED' | 'FUTURE_DATETIME';

/**
 * 영업 상태 확인 정보 규칙 (data-model.md#places)
 * - 출처와 확인 시각은 함께 입력하거나 함께 비운다.
 * - 휴업·폐업은 확인 정보가 필수다.
 * - 상태를 바꿀 때(재영업 포함)는 새 확인 정보가 필요하다.
 */
export function businessVerificationProblem(args: {
  status: BusinessStatus;
  previousStatus: BusinessStatus | null;
  source: string | null;
  verifiedAt: string | null;
  /** 이번 요청에서 확인 정보를 새로 보냈는지 */
  verificationProvided: boolean;
  now: number;
}): BusinessVerificationProblem | null {
  const { status, previousStatus, source, verifiedAt, verificationProvided, now } = args;
  if (!!source !== !!verifiedAt) return 'VERIFICATION_PAIR_REQUIRED';
  if (status !== 'operating' && !source) return 'VERIFICATION_REQUIRED';
  if (previousStatus !== null && previousStatus !== status && (!verificationProvided || !source)) {
    return 'VERIFICATION_REQUIRED';
  }
  if (verifiedAt && Date.parse(verifiedAt) > now) return 'FUTURE_DATETIME';
  return null;
}

export type OpeningProblem = 'OPENING_PAIR_REQUIRED' | 'FUTURE_DATE';

/** 개업일과 출처는 함께 입력하거나 함께 비운다. 확인된 실제 개업일이므로 미래 날짜는 받지 않는다. */
export function openingProblem(openedOn: string | null, source: string | null, today: string): OpeningProblem | null {
  if (!!openedOn !== !!source) return 'OPENING_PAIR_REQUIRED';
  if (openedOn && openedOn > today) return 'FUTURE_DATE';
  return null;
}

/** 한국 날짜 YYYY-MM-DD */
export function todayInKorea(now: number = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
