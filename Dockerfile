FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY frontend/package*.json frontend/
COPY backend/package*.json backend/
RUN npm ci --prefix frontend && npm ci --prefix backend
COPY frontend/ frontend/
COPY backend/ backend/
RUN npm run build --prefix frontend && npm run build --prefix backend && npm prune --omit=dev --prefix backend

FROM node:24-bookworm-slim
WORKDIR /app/backend
COPY --from=build /app/frontend/dist /app/frontend/dist
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/package.json ./
ENV NODE_ENV=production QUICKBOOK_SERVE_UI=true PORT=3000
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
