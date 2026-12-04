/**
 * Plasurf 브랜드 로고. 회원 웹과 같이 흑백 UI에 맞춘 mono 로고를 쓴다(원본 SVG에서 색만 바꿈).
 * 컬러 원본(logo.svg, symbol.svg)도 public/brand에 함께 둔다. 기준은 docs/design-system.md.
 */
export function BrandLogo({ height = 24 }: { height?: number }) {
  // 원본 viewBox 344×102
  return (
    <img
      src="/brand/logo-mono.svg"
      alt="Plasurf"
      height={height}
      width={Math.round((height * 344) / 102)}
      style={{ display: 'block' }}
    />
  );
}

export function BrandSymbol({ size = 32, decorative = false }: { size?: number; decorative?: boolean }) {
  return (
    <img
      src="/brand/symbol-mono.svg"
      alt={decorative ? '' : 'Plasurf'}
      width={size}
      height={size}
      style={{ display: 'block' }}
    />
  );
}
