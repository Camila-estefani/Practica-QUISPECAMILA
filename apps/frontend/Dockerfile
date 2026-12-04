# ── Build stage ────────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
# (Sin dependencias de build; listo para agregar un bundler si se necesita)
WORKDIR /build
COPY index.html ./

# ── Runtime stage ──────────────────────────────────────────────────────────────
FROM nginx:1.27-alpine

# Usuario no root
RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && chown -R appuser:appgroup /usr/share/nginx/html /var/cache/nginx /var/log/nginx \
    && touch /var/run/nginx.pid && chown appuser:appgroup /var/run/nginx.pid

COPY --from=builder /build/index.html /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf

USER appuser

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:80/health || exit 1
