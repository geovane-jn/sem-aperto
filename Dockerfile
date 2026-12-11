# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS build
ENV EXPO_NO_TELEMETRY=1
RUN --mount=type=bind,target=/source,readonly \
    mkdir -p /tmp/project /release/src \
    && cp -a /source/. /tmp/project/ \
    && cd /tmp/project \
    && npm ci --no-audit \
    && npm run build \
    && cp -a dist package.json server /release/ \
    && cp src/*.js /release/src/ \
    && npm ci --workspace sem-aperto-server --omit=dev --ignore-scripts --no-audit \
    && mv node_modules /release/ \
    && cd / \
    && rm -rf /tmp/project /root/.npm

FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=7860
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-por \
    && rm -rf /var/lib/apt/lists/*
COPY --chown=node:node --from=build /release/ ./
USER node
EXPOSE 7860
CMD ["node", "server/index.js"]
