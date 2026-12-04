import type { AdminSession } from '../../domain/admin';

export interface LoginInput {
  email: string;
  password: string;
}

export interface TokenPasswordInput {
  token: string;
  password: string;
}

/** 관리자 인증. design/api/admin.md#관리자-인증 */
export interface AdminAuthClient {
  /** 성공 시 서버가 관리자 세션 쿠키를 발급한다고 가정 */
  login(input: LoginInput): Promise<AdminSession>;
  logout(): Promise<void>;
  /** 현재 세션과 요청 시점 역할. 세션이 없으면 401 */
  getMe(): Promise<AdminSession>;
  /** 계정 존재 여부와 관계없이 성공한다(202). */
  requestPasswordReset(input: { email: string }): Promise<void>;
  /** 성공하면 해당 관리자의 기존 세션이 모두 폐기된다. 자동 로그인하지 않는다. */
  resetPassword(input: TokenPasswordInput): Promise<void>;
  /** 최초 비밀번호를 설정하고 계정을 활성화한다. 세션은 발급하지 않는다. */
  acceptInvitation(input: TokenPasswordInput): Promise<void>;
}
