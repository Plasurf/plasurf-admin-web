import { describe, expect, it } from 'vitest';
import { checkImageFile, imageContentType, isAnimatedImage, isHeicFile, MAX_IMAGE_BYTES } from './image';

const chunk = (type: string, data: number[] = []) => [
  0,
  0,
  0,
  data.length,
  ...[...type].map((c) => c.charCodeAt(0)),
  ...data,
  0,
  0,
  0,
  0,
];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const webp = (flags: number) => [
  ...[...'RIFF'].map((c) => c.charCodeAt(0)),
  0,
  0,
  0,
  0,
  ...[...'WEBPVP8X'].map((c) => c.charCodeAt(0)),
  10,
  0,
  0,
  0,
  flags,
  0,
  0,
  0,
];

describe('이미지 입력 기준', () => {
  it('JPEG·PNG·WebP만, 20MiB까지 받는다', () => {
    expect(checkImageFile({ name: 'a.webp', type: 'image/webp', size: MAX_IMAGE_BYTES })).toBeNull();
    expect(checkImageFile({ name: 'a.png', type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toBe('TOO_LARGE');
    expect(checkImageFile({ name: 'a.gif', type: 'image/gif', size: 1 })).toBe('UNSUPPORTED_TYPE');
    expect(checkImageFile({ name: 'a.heic', type: '', size: 1 })).toBe('UNSUPPORTED_TYPE');
    expect(checkImageFile({ name: 'a.JPG', type: '', size: 1 })).toBeNull();
  });

  it('type이 비어 있으면 확장자로 contentType을 정한다', () => {
    expect(imageContentType({ name: 'a.jpg', type: '' })).toBe('image/jpeg');
    expect(imageContentType({ name: 'a.png', type: 'image/png' })).toBe('image/png');
    expect(imageContentType({ name: 'noext', type: '' })).toBe('');
  });

  it('HEIC는 type이나 확장자로 알아본다', () => {
    expect(isHeicFile({ name: 'a.HEIC', type: '' })).toBe(true);
    expect(isHeicFile({ name: 'a', type: 'image/heif' })).toBe(true);
    expect(isHeicFile({ name: 'a.jpg', type: 'image/jpeg' })).toBe(false);
  });

  it('애니메이션 PNG(acTL)·WebP(VP8X 애니메이션 플래그)를 알아본다', () => {
    const ihdr = chunk('IHDR', Array(13).fill(0));
    expect(
      isAnimatedImage(new Uint8Array([...PNG, ...ihdr, ...chunk('acTL', Array(8).fill(0)), ...chunk('IDAT')])),
    ).toBe(true);
    expect(isAnimatedImage(new Uint8Array([...PNG, ...ihdr, ...chunk('IDAT'), ...chunk('acTL')]))).toBe(false);
    expect(isAnimatedImage(new Uint8Array(webp(0x02)))).toBe(true);
    expect(isAnimatedImage(new Uint8Array(webp(0x10)))).toBe(false);
    expect(isAnimatedImage(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false);
  });
});
