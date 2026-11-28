# One-service image (used by Railway or any single-container host): builds the React app and
# serves it from the API, so there is one URL and nothing to wire together.
# (docker compose uses ./client and ./server separately; this file is not needed for it.)
FROM node:22-alpine AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci --no-audit --no-fund
COPY client/ .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server/src ./src
COPY --from=client /client/dist ./public
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "src/index.js"]
