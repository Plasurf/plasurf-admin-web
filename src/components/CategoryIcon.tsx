import {
  IconBook,
  IconCoffee,
  IconGlassFull,
  IconMapPin,
  IconPalette,
  IconToolsKitchen2,
  IconTrees,
} from '@tabler/icons-react';

/** 회원 웹(plasurf-web)의 TypeIcon과 같은 iconCode를 같은 의미의 아이콘으로 보여준다. */
const ICONS = {
  coffee: IconCoffee,
  utensils: IconToolsKitchen2,
  wine: IconGlassFull,
  book: IconBook,
  palette: IconPalette,
  trees: IconTrees,
} as const;

export const CATEGORY_ICON_LABELS: Record<keyof typeof ICONS, string> = {
  coffee: '커피',
  utensils: '식기',
  wine: '와인잔',
  book: '책',
  palette: '팔레트',
  trees: '나무',
};

export function CategoryIcon({ iconCode, size = 16 }: { iconCode: string; size?: number }) {
  const Icon = ICONS[iconCode as keyof typeof ICONS] ?? IconMapPin;
  return <Icon size={size} stroke={1.7} aria-hidden />;
}
