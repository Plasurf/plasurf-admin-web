import { MAX_IMAGE_PIXELS, isAnimatedImage } from '../../domain/image';

/** 업로드 뒤 서버 판정으로 거절된 이미지. code는 업로드 상태의 errorCode가 된다. */
export class ImageRejectedError extends Error {
  constructor(readonly code: 'UNSUPPORTED_TYPE' | 'TOO_LARGE') {
    super(code);
  }
}

/**
 * mock의 이미지 처리. 서버처럼 애니메이션 이미지(UNSUPPORTED_TYPE)와 가로 × 세로 5,000만 픽셀 초과(TOO_LARGE)를
 * 거절하고, 표시용 파일을 WebP(품질 0.82, 투명도 보존)로 만든다.
 * 실제 서버는 긴 변 2,048px를 넘을 때만 줄이지만, mock은 localStorage 용량(약 5MB) 때문에 긴 변 800px로 줄인다.
 * 다시 인코딩하므로 촬영 위치 같은 메타데이터도 남지 않는다. 해독하지 못하는 파일은 변환 실패로 처리한다.
 */
export async function processMockImage(file: Blob, maxSide = 800, quality = 0.82): Promise<string> {
  if (isAnimatedImage(new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer()))) {
    throw new ImageRejectedError('UNSUPPORTED_TYPE');
  }
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
    bitmap.close();
    throw new ImageRejectedError('TOO_LARGE');
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas를 사용할 수 없습니다.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/webp', quality);
}
