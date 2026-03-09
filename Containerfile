# Stage 1: Build the Vite SPA
FROM docker.io/node:20-alpine AS build

WORKDIR /app

# Build args for Vite env vars (baked into JS bundle at build time)
ARG VITE_HOMESERVER_URL
ARG VITE_SHEET_SERVICE_URL

ENV VITE_HOMESERVER_URL=$VITE_HOMESERVER_URL
ENV VITE_SHEET_SERVICE_URL=$VITE_SHEET_SERVICE_URL

COPY package*.json ./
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

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
