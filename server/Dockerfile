# The Bun adapter as a container (ADR-0013 decision 6): self-hosting on a machine of our own.
# Bun runs the TypeScript as it is, with no dependencies to install: build with
#   docker build -t open-oca-server .
# Run: docker run -p 8787:8787 -v oca-data:/data -e MONITOR_TOKEN=… -e TRUST_PROXY=1 open-oca-server
FROM oven/bun:1.4.5-alpine
WORKDIR /app
COPY config.json ./
COPY src/core ./src/core
COPY src/bun ./src/bun
ENV HOST=0.0.0.0 PORT=8787 OCA_DB=/data/monitor.sqlite OCA_CONFIG=/app/config.json
VOLUME /data
EXPOSE 8787
USER bun
CMD ["bun", "src/bun/main.ts"]
