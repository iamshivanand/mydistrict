FROM node:24-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json* ./
COPY services/api/package.json ./services/api/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/api-client/package.json ./packages/api-client/
RUN npm install --workspaces --include-workspace-root || npm install
COPY . .
RUN npm run build -w packages/shared-types && npm run build -w packages/api-client
WORKDIR /app/services/api
RUN npx prisma generate
EXPOSE 4000
CMD ["npm", "run", "dev"]
