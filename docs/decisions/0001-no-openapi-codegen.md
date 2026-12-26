# 0001. OpenAPI로 클라이언트 코드를 생성하지 않는다

- 상태: 채택
- 날짜: 2026-12-25

## 맥락

plasurf-docs에는 관리자 API의 OpenAPI 명세(`design/api/openapi/admin.yaml`)가 있다. 회원 웹(plasurf-web)은 회원 API 명세로 클라이언트를 생성하는 쪽으로 옮기고 있다. 관리자 웹은 처음부터 포트(`src/clients/ports`)와 직접 쓴 타입 위에 화면을 만들었고, 서버(plasurf-admin-api)도 명세를 읽고 DTO를 직접 쓴다(plasurf-admin-api ADR 0001).

## 결정

관리자 웹은 OpenAPI로 타입이나 클라이언트를 생성하지 않는다. 계약은 `src/domain`, `src/clients/ports`, `src/clients/http`에 직접 옮겨 쓴다.

## 결과

- 화면이 기대는 타입을 화면에 맞는 이름과 모양으로 둘 수 있다. http 구현이 서버 응답을 이 모양으로 바꾼다(예: 증빙 사진 `accessPath` → 이미지 주소).
- 계약이 바뀌면 자동으로 따라가지 않는다. plasurf-docs 변경을 읽고 포트·mock·http를 손으로 고치며, 반영 상태는 [API 계약 반영 현황](../api-contract.md)에 적는다.
- 서버와 어긋난 것을 컴파일러가 잡지 못하므로 http 구현 테스트(`src/clients/http/*.test.ts`)와 로컬 관리 API로 확인한다.
