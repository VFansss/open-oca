# The Node adapter as a container (ADR-0013 decision 6): self-hosting on a machine of our own.
# Build the bundle first: `npm ci && npm run build:node`, then `docker build -t open-oca-server .`
# Run: docker run -p 8787:8787 -v oca-data:/data -e MONITOR_TOKEN=… -e TRUST_PROXY=1 open-oca-server
FROM node:24-alpine
WORKDIR /app
COPY config.json ./
COPY dist/node.mjs ./
ENV HOST=0.0.0.0 PORT=8787 OCA_DB=/data/monitor.sqlite OCA_CONFIG=/app/config.json
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "node.mjs"]
