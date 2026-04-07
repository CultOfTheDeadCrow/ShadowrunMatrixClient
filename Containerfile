# Stage 1: Build the Vite SPA
FROM docker.io/node:22-alpine AS build

WORKDIR /app

# Build args for Vite env vars (baked into JS bundle at build time)
ARG VITE_HOMESERVER_URL
ARG VITE_SHEET_SERVICE_URL
ARG VITE_GIT_COMMIT=dev

ENV VITE_HOMESERVER_URL=$VITE_HOMESERVER_URL
ENV VITE_SHEET_SERVICE_URL=$VITE_SHEET_SERVICE_URL
ENV VITE_GIT_COMMIT=$VITE_GIT_COMMIT

COPY package*.json .npmrc ./
RUN npm ci

COPY index.html ./
COPY tsconfig*.json ./
COPY vite.config.ts ./
COPY src/ ./src/

RUN npm run build

# Stage 2: Serve with nginx
FROM docker.io/nginx:alpine AS serve

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY scripts/99-autoreload.sh /docker-entrypoint.d/99-autoreload.sh
RUN chmod +x /docker-entrypoint.d/99-autoreload.sh

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
