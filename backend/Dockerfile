FROM node:24-alpine

WORKDIR /app

# Copy package manifests first for layer caching
COPY package*.json ./
RUN npm ci --omit=dev

# Copy backend source
COPY src ./src

# Cloud Run sets PORT (default 8080)
ENV NODE_ENV=production
ENV PORT=8080

# Run as non-root user
USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 8080) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
