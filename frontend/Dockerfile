# --- Frontend Dockerfile (multi-stage) ---
FROM node:20-alpine AS build

WORKDIR /app/frontend

# Install deps
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000

# Copy source & build
COPY . .

# REACT_APP_BACKEND_URL must be set at BUILD time (CRA inlines env vars).
# It's passed by docker-compose as a build arg.
ARG REACT_APP_BACKEND_URL=http://localhost:8001
ENV REACT_APP_BACKEND_URL=$REACT_APP_BACKEND_URL

RUN yarn build

# --- Runtime stage: nginx serves the static build ---
FROM nginx:1.27-alpine AS runtime

# App bundle
COPY --from=build /app/frontend/build /usr/share/nginx/html

# SPA fallback + gzip + long-cache headers
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O - http://localhost/ >/dev/null || exit 1
