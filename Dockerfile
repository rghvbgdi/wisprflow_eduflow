# One-service image used by Railway or any single-container host: builds the React app and serves it from the API.
# (docker compose builds this same image and adds a Chroma service next to it.)
FROM node:22-trixie-slim AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci --no-audit --no-fund
COPY client/ .
RUN npm run build

# Debian (glibc) base: the local embedding runtime (onnxruntime) does not run on Alpine/musl.
FROM node:22-trixie-slim
WORKDIR /app
COPY server/package*.json server/.npmrc ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server/src ./src
COPY ["class 9 science.pdf", "./book/class 9 science.pdf"]
COPY --from=client /client/dist ./public
# Download the embedding model at build time so the first question never waits for it (build continues if offline).
RUN node --no-warnings -e "import('@langchain/community/embeddings/huggingface_transformers').then(async m=>{await new m.HuggingFaceTransformersEmbeddings({model:'Xenova/all-MiniLM-L6-v2'}).embedQuery('warm up');console.log('embedding model cached')})" || echo "embedding model will be downloaded on first start"
ENV NODE_ENV=production
EXPOSE 4000
# Hosts (and `docker compose ps`) can see whether the app is up. Start period covers the one-time textbook indexing.
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/index.js"]
