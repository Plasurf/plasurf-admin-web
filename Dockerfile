# check=skip=SecretsUsedInArgOrEnv
# ↑ VITE_KAKAO_MAP_APP_KEY는 브라우저 번들에 그대로 들어가는 공개 키라 비밀값 경고를 끈다. 비밀값은 이 이미지에 넣지 않는다.
# 관리자 웹 운영 이미지. 관리 API(같은 출처의 /api/v1)에 붙는 http 모드로 빌드하고 nginx로 정적 파일을 서빙한다.
# 로드밸런서가 관리자 도메인의 /api/*는 관리 API로, 그 밖의 경로는 이 이미지(Cloud Run plasurf-admin-web)로 보낸다.
# 근거: docs/deploy.md

FROM node:24.22.3-alpine AS build
WORKDIR /app
# pnpm 버전은 package.json의 packageManager를 따른다.
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# 카카오 지도 JavaScript 키는 브라우저 번들에 그대로 들어가는 공개 키다(카카오 콘솔의 도메인 제한으로 보호).
ARG VITE_KAKAO_MAP_APP_KEY=""
ENV VITE_API_MODE=http \
    VITE_APP_ENV=production \
    VITE_KAKAO_MAP_APP_KEY=${VITE_KAKAO_MAP_APP_KEY}
RUN pnpm exec vite build

# 루트가 아닌 사용자로 8080 포트에서 동작하는 nginx (Cloud Run 기본 포트)
FROM nginxinc/nginx-unprivileged:1.30.6-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
