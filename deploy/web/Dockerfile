FROM oven/bun:1.4.2
WORKDIR /app
COPY --chown=bun:bun dist dist
COPY --chown=bun:bun server server
COPY --chown=bun:bun src src
COPY --chown=bun:bun package.json package.json
RUN mkdir -p /data && chown bun:bun /data
USER bun
ENV SONORAMA_DB=/data/churches.sqlite
ENV SONORAMA_HOST=0.0.0.0
EXPOSE 4173
CMD ["bun", "server/church/main.ts"]
