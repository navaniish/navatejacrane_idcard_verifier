FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont

FROM base AS deps
COPY package.json tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/api-contract/package.json ./packages/api-contract/package.json
COPY packages/validation/package.json ./packages/validation/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/card-template/package.json ./packages/card-template/package.json
RUN npm ci

FROM deps AS builder
COPY . .
ENV CHROME_EXECUTABLE_PATH=/usr/bin/chromium-browser
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV CHROME_EXECUTABLE_PATH=/usr/bin/chromium-browser
COPY --from=builder /app ./
EXPOSE 3000
CMD ["npm", "run", "start"]
