/**
 * mock의 이미지 "변환": 브라우저에서 긴 변 800px JPEG로 줄인다.
 * 다시 인코딩하므로 촬영 위치 같은 메타데이터도 남지 않는다.
 * 원본을 그대로 두면 localStorage 용량(약 5MB)을 금방 넘기기 때문이다.
 * 브라우저가 해독하지 못하는 형식(예: Chrome의 HEIC)은 변환 실패로 처리한다.
 */
export async function downscaleToJpegDataUrl(file: Blob, maxSide = 800, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas를 사용할 수 없습니다.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}
