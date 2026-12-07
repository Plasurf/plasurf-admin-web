import type { AdminAccountsClient } from './adminAccounts';
import type { AdminAuthClient } from './adminAuth';
import type { DashboardClient } from './dashboard';
import type { ModerationClient } from './moderation';
import type { PlacesAdminClient } from './places';
import type { TaxonomyClient } from './taxonomy';

export type { AdminAccountsClient } from './adminAccounts';
export type { AdminAuthClient, LinkPurpose, LinkValidation, LoginInput, TokenPasswordInput } from './adminAuth';
export type { Page, PageParams } from './common';
export type { DashboardClient } from './dashboard';
export type { ModerationClient } from './moderation';
export type { PlacesAdminClient } from './places';
export type { TaxonomyClient } from './taxonomy';

/** 화면이 의존하는 클라이언트 묶음. 기능이 늘면 여기에 추가한다. */
export interface AdminClients {
  auth: AdminAuthClient;
  adminAccounts: AdminAccountsClient;
  dashboard: DashboardClient;
  places: PlacesAdminClient;
  moderation: ModerationClient;
  taxonomy: TaxonomyClient;
}
