import { createTheme, type MantineColorsTuple } from '@mantine/core';

/**
 * 관리자 콘솔 테마. 회원 웹(plasurf-web/docs/design/foundations.md)과 같은 기준:
 * 흑백 바탕에 파란 강조색 하나, 상태는 정해진 세 색. 기준과 쓰임은 docs/design-system.md.
 * 각 팔레트의 6번이 기준색이다(Mantine primaryShade 6).
 */

/** 강조색. 6 = #2A64E0(로고 블루 #367CF5를 흰 바탕 대비 5.3:1로 어둡게), 7 = 호버, 0 = 옅은 바탕 */
const brand: MantineColorsTuple = [
  '#eef4ff',
  '#dce8ff',
  '#bcd2fd',
  '#8fb2ff',
  '#5f90f2',
  '#3f78ea',
  '#2a64e0',
  '#1f4fb8',
  '#1a4196',
  '#14326f',
];

/** 무채색 단계. 3 = 구분선(#E5E5E5), 6 = 보조 글자(#737373) */
const gray: MantineColorsTuple = [
  '#fafafa',
  '#f5f5f5',
  '#efefef',
  '#e5e5e5',
  '#d4d4d4',
  '#a3a3a3',
  '#737373',
  '#525252',
  '#404040',
  '#262626',
];

/** 오류·제한. 6 = #C43D3D, 0 = 옅은 바탕, 8 = 진한 글자 */
const red: MantineColorsTuple = [
  '#fdeeee',
  '#fadada',
  '#f2b5b5',
  '#e88a8a',
  '#dd6464',
  '#d14b4b',
  '#c43d3d',
  '#a93434',
  '#8f2c2c',
  '#6e2222',
];

/** 완료·활성. 6 = #207550 */
const green: MantineColorsTuple = [
  '#e8f5ee',
  '#cfeadb',
  '#a3d6b9',
  '#73bf94',
  '#4aa874',
  '#2f8e5d',
  '#207550',
  '#1b6243',
  '#164f36',
  '#103b28',
];

/** 주의. 6 = #8A5A00(글자), 0 = #FFF4E0(바탕) */
const amber: MantineColorsTuple = [
  '#fff4e0',
  '#ffe8bf',
  '#fbd38a',
  '#f2b955',
  '#e19d2c',
  '#b97b0f',
  '#8a5a00',
  '#744b00',
  '#5e3d00',
  '#472e00',
];

const FONT = 'Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: 6,
  colors: { brand, gray, red, green, amber },
  black: '#101010',
  fontFamily: FONT,
  headings: { fontFamily: FONT, fontWeight: '700' },
  radius: { xs: '2px', sm: '4px', md: '8px', lg: '12px', xl: '18px' },
  defaultRadius: 'md',
});
