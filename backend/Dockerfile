# ─── Stage 1: builder ─────────────────────────────────────────────────────────
# Installs all dependencies (including devDependencies) and prunes them
# down to production-only in the next stage.
FROM node:20-alpine AS builder

WORKDIR /app

# Copy manifest files first to leverage Docker layer caching.
# Dependencies are only re-installed when package*.json changes.
COPY package.json package-lock.json ./

RUN npm ci

# Copy application source — test/, scripts/ and .env are excluded via .dockerignore
COPY src/ ./src/

# ─── Stage 2: production ──────────────────────────────────────────────────────
# Lean image with only the runtime dependencies.
FROM node:20-alpine AS production

# Run as non-root user for security hardening.
# The "node" user is built into the official Node Alpine image.
USER node

WORKDIR /app

# Copy manifest files and install production dependencies only.
COPY --chown=node:node package.json package-lock.json ./

RUN npm ci --omit=dev

# Copy application source from the builder stage.
COPY --chown=node:node --from=builder /app/src ./src

EXPOSE 4000

# NODE_ENV and all other runtime variables are injected at container startup
# via docker-compose env_file or the hosting platform's secrets mechanism.
# Never bake secrets into the image.
CMD ["node", "src/index.js"]
