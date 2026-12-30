FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY web web
RUN npm run build && npm prune --omit=dev --workspace server

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production DB_PATH=/data/elu.db
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/web/dist web/dist
COPY server server
RUN mkdir /data && chown node /data
USER node
VOLUME /data
EXPOSE 3000
CMD ["node", "server/src/index.js"]
