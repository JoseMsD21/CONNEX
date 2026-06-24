# ─── Stage 1: builder ─────────────────────────────────────────────────────────
# Installs all dependencies and builds the Vite/React production bundle.
FROM node:20-alpine AS builder

WORKDIR /app

# Copy manifest files first to leverage Docker layer caching.
# Dependencies are only re-installed when package*.json changes.
COPY package.json package-lock.json ./

RUN npm ci

# Copy application source — node_modules and .env are excluded via .dockerignore
COPY . .

# Build-time env vars must be provided as Docker build arguments so Vite can
# inline them into the bundle at compile time (VITE_* prefix required).
# Example: docker build --build-arg VITE_API_URL=https://api.connex.app .
ARG VITE_API_URL=http://localhost:4000/api
ARG VITE_WS_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_WS_URL=$VITE_WS_URL

RUN npm run build

# ─── Stage 2: production ──────────────────────────────────────────────────────
# Lean nginx image that serves the compiled static bundle.
# nginx handles SPA routing by redirecting all unknown paths to index.html.
FROM nginx:1.27-alpine AS production

# Remove default nginx configuration before copying the project-specific one.
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx configuration for SPA routing.
COPY nginx.conf /etc/nginx/conf.d/connex.conf

# Copy the compiled bundle from the builder stage.
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
