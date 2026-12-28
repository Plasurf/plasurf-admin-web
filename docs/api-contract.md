# API 계약 반영 현황

관리자 콘솔이 따르는 관리자 API 계약(plasurf-docs `design/api/admin.md`, `design/api/openapi/admin.yaml`) 가운데 화면과 mock에 반영한 내용이다.

## 확정 계약으로 반영함

- **공통 오류와 페이지**: 오류 본문의 `requestId`(`X-Request-Id`와 같은 값)를 오류 안내 아래에 "요청 ID"로 보여준다(mock도 붙인다). `400 VALIDATION_FAILED`는 `fieldErrors`를 보내지 않아 화면은 코드로만 분기한다. `limit`는 1~100(벗어나면 `400 VALIDATION_FAILED`), 쓸 수 없는 커서는 `400 INVALID_CURSOR`이고 화면은 커서를 버리고 첫 페이지부터 다시 읽는다.
- **비밀번호 오류**: `400 PASSWORD_INVALID`와 `password` 필드 코드 `TOO_SHORT`·`TOO_LONG`·`BLOCKED`.
- **분류 사용 수**: `AdminCategory.placeCount`·`primaryPlaceCount`, `AdminLabel.placeCount`. 폐업·휴업 장소도 센다.
- **대상별 신고 수**: `GET /reports/summary` → `{ reportCount, uniqueReporterAccountCount }`. 신고 대상 화면의 수는 이 API로 읽는다.
- **카테고리 아이콘**: `AdminCategory.iconCode`. 등록 시 필수, 수정은 바꿀 때만 보낸다. 선택지는 13종(coffee·utensils·wine·book·palette·trees·shopping-bag·scissors·dumbbell·plane·stethoscope·graduation-cap·map-pin).
- **분류 설명**: 카테고리·레이블의 `description`(선택, 문자열 또는 `null`). 앞뒤 공백 제거·NFC 정규화 후 최대 500자, 넘으면 `400 TAXONOMY_INVALID`의 `description` `TOO_LONG`. 비우면 `null`로 지우고, 등록에서 생략하면 비우고, 수정에서 생략하면 유지한다. 응답에는 항상 들어 있다(없으면 `null`). 목록에서는 이름 아래에 보여준다.
- **레이블 타입**: `AdminLabel.type`은 `cuisine`(음식 계열)·`menu`(대표 메뉴)·`atmosphere`(분위기)·`amenity`(시설)·`visit_condition`(이용 조건). 등록 시 필수(생략은 `VALIDATION_FAILED`), 수정에서 생략하면 유지, 목록 밖 값은 `type`의 `UNSUPPORTED_VALUE`. 바꿔도 코드와 장소 연결은 그대로다.
- **초기 카테고리**: 정책의 11개(`restaurant`·`cafe`·`bar`·`shopping`·`services`·`culture`·`sports`·`travel`·`health`·`education`·`other`)를 mock seed로 쓰고, 분류 기준을 설명에, 정책 표의 기본 아이콘을 `iconCode`에 넣었다.
- **주소 정규화**: `roadAddress`·`lotAddress`는 NFC, 앞뒤 공백 제거, 내부의 연속 공백 문자를 공백 한 칸으로 줄인 값을 보낸다(mock도 같게 저장). 비우면 `null`.
- **카테고리 비활성화**: 대표로 쓰는 장소가 있으면 `409 CATEGORY_STILL_PRIMARY`와 `details.affectedPlaceCount`. 화면은 개수와 "대표로 쓰는 장소 보기"(`/places?category=코드`, `primaryCategoryCode` 검색)로 안내한다. 일반 카테고리 연결은 유지된다.
- **장소 검색 `primaryCategoryCode`**: 장소 목록에 대표 카테고리 필터를 추가했다.
- **장소 사진**: 최대 5장, 첫 번째가 대표. `POST /place-photo-uploads`로 업로드 주소를 받아 원본을 보내고(mock은 전송을 흉내 냄), `GET /place-photo-uploads/{uploadId}`를 조회해 `ready`가 되면 목록에 넣는다. 저장은 `photos: [{ photoId } | { uploadId, source? }]`, 생략하면 유지·`[]`는 모두 제거. 출처는 새 사진에만 선택 입력. 준비 안 됨·소비·만료 업로드는 `409 PLACE_PHOTO_UPLOAD_UNAVAILABLE`로 사진 목록에 오류를 보여준다. 응답 사진은 `{ id, url, source }`.
- **초대 메일 발송 상태**: 초대는 `201 AdminAccountSummary`, 재발급은 `202 { invitationDelivery }`. `invitationDelivery.status`(`pending`·`accepted`·`failed`·`unknown`)와 갱신 시각을 보여주고, `pending` 동안 목록·상세를 1.5초마다 다시 읽는다. `accepted`는 발송 서비스가 접수했다는 뜻이고, 5초 안에 접수를 확인하지 못하면 `unknown`이다(mock도 5초).
- **공통 오류 `details`**: `ApiError.details`로 오류별 부가 값을 받는다.
- **관리자 계정 상세**: `GET /admins/{adminId}` → `AdminAccountDetail`(`activatedAt`, `invitationIssuedBy { id, email }`).
- **재설정 요청 한도**: 직전 60분 동안 접속 출처 IP당 10회(초과 `429 PASSWORD_RESET_RATE_LIMITED` + 가장 오래된 요청이 60분 구간에서 빠질 때까지의 `Retry-After`), 정규화한 대상 이메일당 3회(초과 시 발송 생략, 같은 `202`). 링크는 발급부터 30분.
- **로그인 실패 제한**: 15분 안에 이메일 기준 5회 실패하면 5분, 접속 출처 기준 20회 실패하면 15분 차단. 반복 차단마다 두 배(최대 30분·1시간). 기준에 닿은 실패는 `401 INVALID_CREDENTIALS`, 다음 요청부터 `429 LOGIN_RATE_LIMITED` + `Retry-After`(두 제한이 모두 풀릴 때까지). 로그인에 성공하면 이메일 집계만 초기화한다. mock은 브라우저 하나를 접속 출처 하나로 본다.
- **관리자 세션**: 마지막 유효한 요청부터 30분, 로그인부터 최대 8시간. 만료되면 `401 SESSION_UNAVAILABLE`.
- **관리 장소 목록**: `AdminPlaceSummary`에 `lotAddress`·`region`·대표 `photo`. 목록 주소는 도로명주소 → 지번주소 → 확인된 지역명 순으로 표시한다.
- **장소 편집 버전**: `AdminPlace.version`·`updatedAt`, `PATCH /places/{placeId}`의 필수 `expectedVersion`, 다르면 `409 PLACE_VERSION_CONFLICT`(아무것도 바꾸지 않음).
- **초대 링크 활성화**: 링크는 최신 발송 시도의 접수가 확인되면 활성화되고 그때부터 24시간 뒤 만료된다. 활성화할 때 기존 활성 링크를 폐기한다. 실패·확인 불가면 새 링크를 활성화하지 않고 이전 활성 링크는 원래 만료까지 쓸 수 있다. 새 시도를 시작하면 아직 활성화되지 않은 이전 시도는 폐기돼 늦게 접수돼도 활성화하지 않는다. `invitation`은 활성화된 최신 미사용·미폐기 링크만(만료돼도) 보여주고, 링크 사전 확인·수락은 활성화 여부를 확인한다. 수락하면 다른 미사용 초대 링크를 함께 폐기한다.
- **중복 이메일 초대**: `409 ADMIN_EMAIL_IN_USE`(필드 오류 없음, 추가 발송·역할 변경 없음). `GET /admins?email=`는 정규화한 이메일과 정확히 일치하는 계정만 준다. 목록은 등록 시각 → ID 내림차순.
- **초대 링크 재발급 충돌**: 이미 활성화된 계정이면 `409 ADMIN_NOT_INVITED`. 화면은 안내를 띄우고 계정 상세를 다시 읽는다.
- **대상별 신고 목록**: `GET /report-targets`(`targetType`·`restricted`·`cursor`·`limit`) → `{ targetType, targetId, reportCount, uniqueReporterAccountCount, latestReportedAt, activeRestrictionId, targetPreview, nextPurgeAt }`. 최근 신고 시각 → 대상 유형(`post`·`profile`·`review`) → 대상 ID 순. `targetPreview`는 프로필 `{ username, nickname }`, 게시글 `{ place }`, 리뷰 `{ place, rating }`, 삭제됐으면 `null`.
- **활성 제한 미리보기**: `GET /moderation-actions?activeOnly=true`의 각 행에 `targetPreview`.
- **관리자 홈 요약**: `GET /dashboard/summary` → `{ unrestrictedReportTargetCount, activeRestrictionCount, temporarilyClosedPlaceCount }`(SUPERADMIN).
- **역할 이력**: `GET /admins/{adminId}/role-assignments` → `{ id, roleCode, grantedAt, grantedBy, revokedAt, revokedBy }`, 부여 시각 → ID 내림차순.
- **보관 기한**: 신고·조치 `retainUntil`, 대상 `nextPurgeAt`. 신고는 접수 후 90일과 연결된 조치 기한 중 늦은 쪽(적용 중인 제한의 근거면 `null`), 조치는 제한 종료 후 90일(활성 제한은 `null`, 해제 기록은 원래 제한과 같음). 기한이 지난 기록은 파기 전이라도 신고 목록·상세(`404`), 대상별 신고 수, 홈 집계, 조치 이력, 근거 선택에서 빠지고, 증빙은 보관 중인 신고가 참조할 때만 열린다.
- **사진 업로드**: 발급 요청의 `contentType`은 `image/jpeg`·`image/png`·`image/webp`, `sizeBytes`는 20MiB(20,971,520바이트) 이하. 그 밖의 형식은 `400 IMAGE_INVALID`(`contentType`의 `UNSUPPORTED_TYPE`), 초과는 `sizeBytes`의 `TOO_LARGE`. HEIC는 화면에서 업로드 전에 막고 기기에서 변환해 올리도록 안내한다. 업로드 뒤 애니메이션 이미지는 `errorCode: UNSUPPORTED_TYPE`, 가로 × 세로 50,000,000픽셀 초과는 `TOO_LARGE`, 손상·변환 실패는 `PROCESSING_FAILED`.
- **증빙 사진**: `GET /report-snapshots/{snapshotId}`의 `photos`는 신고 당시 표시 순서의 `{ id, accessPath }`(없으면 빈 배열, 프로필은 최대 1장). `accessPath`는 `/report-snapshots/{snapshotId}/photos/{photoId}`이고, 어댑터가 관리 API 기본 주소(`/api/v1` 포함) 뒤에 붙여 이미지 주소(`url`)로 바꾼다. 화면은 그 주소만 쓴다. 열람 경로는 `302`로 최대 2분 서명 URL에 연결되며, 증빙 조회와 같은 보관 조건을 적용한다(그 증빙에 없는 사진은 `404`). mock 어댑터는 같은 경로를 가짜 서버의 사진 열람으로 풀어 이미지 주소를 얻는다.
- **장소 소개**: `PlaceWrite.description`(선택, 문자열 또는 `null`), 응답은 `place.description`(없으면 `null`). 앞뒤 공백 제거·NFC 정규화 후 최대 500자, 넘으면 `400 PLACE_INVALID`의 `description` `TOO_LONG`. 등록에서 생략하면 비우고, 수정에서 생략하면 유지한다.
- **장소 입력 오류**(plasurf-docs #104·#110·#112·#128): 등록의 `name`·`position`·`categoryCodes`·`primaryCategoryCode` 누락과 수정의 `expectedVersion` 누락은 `400 VALIDATION_FAILED`(`fieldErrors` 없음). 그 밖의 값 오류는 `400 PLACE_INVALID`의 `fieldErrors`:
  - 이름: 정규화 후 비면 `name` `REQUIRED`, 100자를 넘으면 `TOO_LONG`. 좌표 범위 밖은 `position` `OUT_OF_RANGE`. 상세 위치 100자 초과는 `locationDetail` `TOO_LONG`.
  - 분류: 빈 카테고리 목록은 `categoryCodes` `REQUIRED`, 같은 코드 반복은 `DUPLICATE`, 형식이 틀리거나 없거나 중지된 분류를 새로 붙이면 `categoryCodes`·`labelCodes` `UNSUPPORTED_VALUE`. 대표가 목록에 없거나 형식이 틀리거나 새 대표가 없거나 중지됐으면 `primaryCategoryCode` `UNSUPPORTED_VALUE`.
  - 영업 상태: 허용하지 않는 값은 `businessStatus` `UNSUPPORTED_VALUE`. 확인 출처·시각이 없으면 각각 `REQUIRED`, 확인 시각이 미래면 `businessStatusVerifiedAt` `UNSUPPORTED_VALUE`. 저장된 확인 정보를 `null`로 지우려 하면 해당 필드 `REQUIRED`(둘 다 비어 있고 상태 변경이 없으면 `null` 허용).
  - 개업: 한쪽만 남으면 값이 없는 쪽 `REQUIRED`, 한국 날짜 기준 오늘보다 늦은 개업일은 `openedOn` `UNSUPPORTED_VALUE`(개업 예정일은 저장하지 않는다). 수정에서 저장된 개업일과 다른 날짜를 보내면서 출처를 생략하면 `openingSource` `REQUIRED`(같은 날짜면 생략 가능, 출처만 수정 가능). 화면은 개업일이나 출처가 바뀌면 둘을 함께 보낸다.
  - 사진: 5장 초과 `TOO_MANY`, 같은 사진·업로드 반복 `DUPLICATE`, 이 장소에 없는 `photoId` `UNKNOWN_PHOTO`(모두 `photos`).
  - 수정의 검사 순서: 본문만으로 판단할 수 있는 값 오류 → 장소 조회 → 편집 버전(`409`) → 저장된 상태가 필요한 오류(분류 상태, 확인 정보 삭제, 개업일 변경 시 출처, 사진 연결). mock도 같은 순서다.
  - 화면은 대부분 제출 전에 막고(이름 100자, 미래 날짜, 기록된 확인 정보 삭제 포함), 서버가 거절하면 필드와 코드 조합으로 안내한다(`placeErrorMessage`).
- **주소 공백**(plasurf-docs #112): 유니코드 `White_Space`(U+00A0·U+0085 포함)를 공백으로 보고 앞뒤를 지우고 내부 공백 구간을 한 칸으로 바꾼다(`normalizeAddress`).
- **신고 목록**: `GET /reports`는 접수 시각 → ID 내림차순. 항목에 `ownerProfileIdAtReport`(신고 당시 소유 프로필)가 있고, `ownerProfileId`로 그 프로필 자체와 그 프로필이 작성한 게시글·대표 리뷰의 신고를 찾는다. 프로필 조치의 근거 신고를 고를 때 쓴다.
- **노출 조치 오류**: 입력 오류는 `400 MODERATION_INVALID`(`targetType`·`actionType`의 `UNSUPPORTED_VALUE`, `reversesActionId`의 `REQUIRED`(해제)·`NOT_ALLOWED`(제한)·`NOT_FOUND`, `reason`의 `REQUIRED`·`TOO_LONG`, `reportIds`의 `NOT_LINKABLE`), 상태 충돌은 `409 MODERATION_CONFLICT`(이미 제한 중, 없거나 삭제된 대상 제한, 이미 종료된 제한 해제. 화면은 최신 상태를 다시 읽는다). 판단 근거는 1~1,000자. 조치 이력의 조회 조건 오류는 공통 `400 VALIDATION_FAILED`(`targetId`만 보내면 항상, 전체 이력은 유형과 ID가 모두 필요).
- **분류 코드**: 형식 `^[a-z][a-z0-9_]{1,31}$`(`TAXONOMY_INVALID`의 `code` `INVALID_FORMAT`), 중복은 `409 CODE_DUPLICATE`(`code`의 `DUPLICATE`). 수정 경로의 코드 형식이 틀리면 `400 VALIDATION_FAILED`. 아이콘 코드는 등록에서 생략하면 `VALIDATION_FAILED`, 지원 목록 밖이면 `iconCode`의 `UNSUPPORTED_VALUE`.
- **분류 이름과 활성 여부**: 이름은 앞뒤 공백 제거·NFC 정규화 후 1~50자(내부 공백 유지). 비면 `name`의 `REQUIRED`, 넘으면 `TOO_LONG`, 저장할 수 없는 문자는 `INVALID_FORMAT`. 등록에서 이름 누락·비문자열, 불리언이 아닌 `active`(`null` 포함)는 `VALIDATION_FAILED`. `active`를 생략하면 등록은 활성, 수정은 유지.
- **레이블 목록**: `GET /labels`는 `code` 오름차순.
- **초대 입력 오류**: 이메일 형식은 `400 VALIDATION_FAILED`(필드 오류 없음, 화면은 이메일 칸에 표시), 역할 오류만 `400 ADMIN_INVALID`(`roleCodes`의 `REQUIRED`·`UNSUPPORTED_VALUE`·`DUPLICATE`).
- **장소 없음**: 공통 `404 NOT_FOUND`.
- **링크 사전 확인**: `POST /auth/link-validations { purpose, token }` → `200 { expiresAt, email? }`, 쓸 수 없으면 `404 LINK_INVALID`. 링크를 소비하지 않고 발급자의 현재 초대 권한까지 확인한다.
- **이메일 링크**: `/invitation#token=<token>`, `/password-reset/confirm#token=<token>`. 토큰은 프래그먼트에서 읽어 메모리에 두고 주소에서 지운다. 이미 발급한 `?token=` 링크도 만료될 때까지 읽는다.
- **저장할 수 없는 문자**: 널 문자·짝 없는 서로게이트가 있으면 값을 고치지 않고 거절한다. 장소 텍스트 필드·새 사진 출처(`photos`)·분류 이름·설명·조치 판단 근거 모두 `INVALID_FORMAT`이다(plasurf-docs #82).

## 관리 API(plasurf-admin-api)와 맞춘 것

`VITE_API_MODE=http`로 로컬 관리 API에 붙여 확인했다(로그인·로그아웃·세션 유지, 홈 요약, 관리자 목록·상세·초대·초대 수락·역할 부여/해제, 분류 조회·등록·코드 중복, 신고 대상 목록).

- **아직 서버에 없음**: 장소 사진 업로드(`/place-photo-uploads`)와 증빙 사진 열람(`GET /report-snapshots/{snapshotId}/photos/{photoId}`). HTTP 구현은 계약대로 부르므로 서버가 생기면 그대로 쓴다. 지금은 사진 추가가 실패하고 증빙 사진이 열리지 않는다.
- **장소 검색·상세·등록·수정**: 관리 API `main`에 생겼고(plasurf-admin-api #104, 입력 오류 코드는 #111에서 계약에 맞춤) 웹 HTTP 구현도 계약대로 부른다. 로컬 관리 API에 붙여 화면에서 확인하지는 않았다.
- **레이블 타입 `null`**: 서버는 타입을 정하기 전에 만든 기존 레이블의 `type`을 `null`로 준다(계약은 항상 값이 있음). 목록은 "미지정"으로 보이고 수정할 때 타입을 고르게 한다.
- **시각 형식**: 서버 시각은 소수 자릿수가 일정하지 않아, 시각 정렬은 문자열이 아니라 `Date.parse`로 비교한다.
- **신고·조치 화면**: 로컬 DB에 신고 데이터가 없어 빈 목록까지만 확인했다. 신고 상세·조치 작성은 실제 데이터로 확인하지 않았다.

## 아직 맞지 않는 것

- **초대 발송 1분 규칙**: 서버는 1분 넘게 `pending`에 남은 시도를 `unknown`으로 응답한다. mock의 시도는 5초 안에 확정되므로 이 경우를 재현하지 않는다.

관리자 웹이 쓰는 API는 모두 docs 계약에 있다. 계약은 신고 대상 하나를 조회하는 API를 두지 않기로 정했다(plasurf-docs #91). 신고 대상·조치 작성 화면은 대상별 신고 수·신고 목록·조치 이력·증빙을 조합하고 대상의 현재 상태·버전은 보여주지 않는다. 화면 단계에서 정한 동작 중 정책으로 정할 만한 것으로 plasurf-docs#79에 올린 네 가지(파기 임박 기준, 목록 주소 순서, 동시 수정 충돌 비교 단위, 초대 실패 뒤 처리)는 plasurf-docs #83의 관리자 시나리오와 화면 기준으로 확정됐다. 오류 코드의 확정/임시 구분은 [errors.ts](../src/clients/errors.ts)에 있다.

## 회원 웹(plasurf-web)과 다른 점

회원 웹 프로토타입의 타입은 문서 API와 일부 다르다. 관리자 콘솔은 문서(design/api)를 따른다.

| 항목         | plasurf-web      | 관리자 콘솔 (문서 API)                            |
| ------------ | ---------------- | ------------------------------------------------- |
| 휴업 상태 값 | `suspended`      | `temporarilyClosed`                               |
| 주소         | `address` 하나   | `roadAddress`·`lotAddress` 분리, `locationDetail` |
| 장소 ID      | `p1` 같은 문자열 | UUID                                              |
