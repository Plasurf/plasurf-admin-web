/**
 * 이미지 업로드 입력 기준. policies/product-policy.md#이미지-업로드와-변환
 * 실제 형식·픽셀 수·애니메이션 여부는 서버가 검증한다. 화면은 형식과 크기만 먼저 거른다.
 */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
/** HEIC는 브라우저가 type을 비워 줄 때가 있어 확장자도 본다. */
const ACCEPTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];

/** 파일 선택 창의 accept 값 */
export const IMAGE_ACCEPT = [...ACCEPTED_TYPES, '.heic', '.heif'].join(',');

export type ImageFileProblem = 'UNSUPPORTED_TYPE' | 'TOO_LARGE';

/** 업로드 요청에 보낼 contentType. HEIC는 type이 비어 있으면 확장자로 정한다. */
export function imageContentType(file: { name: string; type: string }): string {
  if (file.type) return file.type;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (extension === 'heic' || extension === 'heif') return `image/${extension}`;
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  return extension ? `image/${extension}` : '';
}

export function checkImageFile(file: { name: string; type: string; size: number }): ImageFileProblem | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const typeOk = file.type ? ACCEPTED_TYPES.includes(file.type) : ACCEPTED_EXTENSIONS.includes(extension);
  if (!typeOk) return 'UNSUPPORTED_TYPE';
  if (file.size > MAX_IMAGE_BYTES) return 'TOO_LARGE';
  return null;
}

export const IMAGE_PROBLEM_MESSAGES: Record<string, string> = {
  UNSUPPORTED_TYPE: 'JPEG·PNG·WebP·HEIC 이미지만 올릴 수 있습니다. GIF·애니메이션 이미지는 제외합니다.',
  TOO_LARGE: '한 장당 20MB 이하만 올릴 수 있습니다.',
  PROCESSING_FAILED: '이미지를 처리하지 못했습니다. 다른 파일로 다시 시도해 주세요.',
  PROCESSING_TIMEOUT: '처리 결과를 확인하지 못했습니다. 다시 올려 주세요.',
};
