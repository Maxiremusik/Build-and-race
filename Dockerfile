# Das Projektarchiv enthält diese beiden Produktionsartefakte bereits.
# Nach Quelltextänderungen erzeugt npm ci && npm run build beide neu.
FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/app/data STATIC_DIR=/app/dist
COPY --chown=node:node dist/ ./dist/
COPY --chown=node:node build/ ./build/
RUN install -d -o node -g node /app/data
ARG REVISION=local
LABEL org.opencontainers.image.revision=$REVISION
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=4s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","build/server/index.js"]
