import type { ComponentType } from 'react';
import { IconFlag, IconHome, IconMapPin, IconTags, IconUsersGroup } from '@tabler/icons-react';
import type { Permission } from '../domain/permissions';

export interface NavItem {
  path: string;
  label: string;
  description: string;
  icon: ComponentType<{ size?: number | string; stroke?: number }>;
  /** 없으면 로그인한 모든 관리자에게 표시 */
  permission?: Permission;
}

export const HOME_NAV: NavItem = { path: '/', label: '홈', description: '', icon: IconHome };

export const SECTION_NAV: NavItem[] = [
  {
    path: '/reports',
    label: '신고',
    description: '접수된 신고와 신고 당시 증빙을 확인하고 노출 제한·해제를 기록합니다.',
    icon: IconFlag,
    permission: 'reports:read',
  },
  {
    path: '/places',
    label: '장소',
    description: '공용 장소를 검색·등록하고 주소·분류·영업 상태를 관리합니다.',
    icon: IconMapPin,
    permission: 'places:manage',
  },
  {
    path: '/taxonomy',
    label: '분류',
    description: '장소 카테고리와 레이블을 관리합니다.',
    icon: IconTags,
    permission: 'taxonomy:manage',
  },
  {
    path: '/admins',
    label: '관리자',
    description: '관리자를 초대하고 역할을 부여·해제합니다.',
    icon: IconUsersGroup,
    permission: 'admins:manage',
  },
];
