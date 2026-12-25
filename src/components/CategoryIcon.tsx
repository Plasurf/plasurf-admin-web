import {
  BookOpen,
  Coffee,
  Dumbbell,
  GraduationCap,
  MapPin,
  Palette,
  Plane,
  Scissors,
  ShoppingBag,
  Stethoscope,
  Trees,
  Utensils,
  Wine,
} from 'lucide-react';
import type { CategoryIconCode } from '../domain/taxonomy';

/**
 * 카테고리 아이콘. 회원 웹(plasurf-web)의 TypeIcon과 같은 라이브러리(Lucide)·아이콘·선 굵기를 써서
 * 관리자가 고르는 아이콘이 회원에게 보이는 모양과 같게 한다. 다른 UI 아이콘은 Tabler를 쓴다.
 */
const ICONS = {
  coffee: Coffee,
  utensils: Utensils,
  wine: Wine,
  book: BookOpen,
  palette: Palette,
  trees: Trees,
  'shopping-bag': ShoppingBag,
  scissors: Scissors,
  dumbbell: Dumbbell,
  plane: Plane,
  stethoscope: Stethoscope,
  'graduation-cap': GraduationCap,
  'map-pin': MapPin,
} satisfies Record<CategoryIconCode, unknown>;

export const CATEGORY_ICON_LABELS: Record<keyof typeof ICONS, string> = {
  coffee: '커피',
  utensils: '식기',
  wine: '와인잔',
  book: '책',
  palette: '팔레트',
  trees: '나무',
  'shopping-bag': '쇼핑백',
  scissors: '가위',
  dumbbell: '덤벨',
  plane: '비행기',
  stethoscope: '청진기',
  'graduation-cap': '학사모',
  'map-pin': '위치 핀',
};

export function CategoryIcon({ iconCode, size = 16 }: { iconCode: string; size?: number }) {
  const Icon = ICONS[iconCode as keyof typeof ICONS] ?? MapPin;
  return <Icon size={size} strokeWidth={1.8} aria-hidden />;
}
