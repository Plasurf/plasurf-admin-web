/**
 * 이미지 업로드 입력 기준. policies/product-policy.md#이미지-업로드와-변환 · design/api/README.md
 * 업로드 발급 전에 형식(JPEG·PNG·WebP)과 20MiB를 거른다. 실제 형식·정지 이미지 여부·픽셀 수는 업로드 뒤 서버가 확인한다.
 */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
/** 가로 × 세로 픽셀 상한. 업로드 뒤 서버가 검사하고 넘으면 errorCode TOO_LARGE */
export const MAX_IMAGE_PIXELS = 50_000_000;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** 파일 선택 창의 accept 값 */
export const IMAGE_ACCEPT = ACCEPTED_TYPES.join(',');

export type ImageFileProblem = 'UNSUPPORTED_TYPE' | 'TOO_LARGE';

const extensionOf = (name: string) => (name.includes('.') ? (name.split('.').pop()?.toLowerCase() ?? '') : '');

/** 업로드 요청에 보낼 contentType. 브라우저가 type을 비워 주면 확장자로 정한다. */
export function imageContentType(file: { name: string; type: string }): string {
  return file.type || EXTENSION_TYPES[extensionOf(file.name)] || '';
}

/**
 * HEIC는 받지 않는다. 기기에서 지원 형식으로 변환해 올리도록 따로 안내한다.
 * 브라우저가 type을 비워 줄 때가 있어 확장자도 본다.
 */
export function isHeicFile(file: { name: string; type: string }): boolean {
  return ['image/heic', 'image/heif'].includes(file.type) || ['heic', 'heif'].includes(extensionOf(file.name));
}

export function checkImageFile(file: { name: string; type: string; size: number }): ImageFileProblem | null {
  if (!ACCEPTED_TYPES.includes(imageContentType(file))) return 'UNSUPPORTED_TYPE';
  if (file.size > MAX_IMAGE_BYTES) return 'TOO_LARGE';
  return null;
}

export const IMAGE_PROBLEM_MESSAGES: Record<string, string> = {
  HEIC: 'HEIC 사진은 기기에서 JPEG·PNG·WebP로 변환한 뒤 올려 주세요.',
  UNSUPPORTED_TYPE: 'JPEG·PNG·WebP 정지 이미지만 올릴 수 있습니다. GIF·애니메이션 이미지는 제외합니다.',
  TOO_LARGE: '한 장당 20MiB 이하, 가로 × 세로 5,000만 픽셀 이하만 올릴 수 있습니다.',
  PROCESSING_FAILED: '이미지를 처리하지 못했습니다. 다른 파일로 다시 시도해 주세요.',
  PROCESSING_TIMEOUT: '처리 결과를 확인하지 못했습니다. 다시 올려 주세요.',
};

/**
 * 애니메이션 PNG(acTL 청크)·WebP(VP8X의 애니메이션 플래그) 여부. 서버는 업로드 뒤 정지 이미지만 받는다.
 * mock 처리에서 서버 판정을 흉내 내는 데 쓴다.
 */
export function isAnimatedImage(bytes: Uint8Array): boolean {
  const ascii = (start: number, text: string) => [...text].every((ch, i) => bytes[start + i] === ch.charCodeAt(0));
  const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (PNG_SIGNATURE.every((b, i) => bytes[i] === b)) {
    // 청크: 길이(4) + 타입(4) + 데이터 + CRC(4). acTL은 첫 IDAT보다 앞에 온다.
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      const length =
        ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
      if (ascii(offset + 4, 'acTL')) return true;
      if (ascii(offset + 4, 'IDAT')) return false;
      offset += 12 + length;
    }
    return false;
  }
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP') && ascii(12, 'VP8X')) {
    // VP8X 청크 데이터의 첫 바이트, 0x02 비트가 애니메이션
    return ((bytes[20] ?? 0) & 0x02) !== 0;
  }
  return false;
}
