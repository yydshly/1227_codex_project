FROM node:24-bookworm-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8080 DATA_DIR=/var/lib/wildbound
COPY --chown=node:node db.mjs server.mjs feedback.mjs ./
COPY --chown=node:node public/ ./public/
RUN mkdir -p /var/lib/wildbound && chown node:node /var/lib/wildbound
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=12s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.mjs"]
