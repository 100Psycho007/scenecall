FROM node:22-slim

WORKDIR /app

ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
ENV PUPPETEER_SKIP_DOWNLOAD=true

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY tsconfig.json vite.config.ts tailwind.config.js postcss.config.js ./
COPY shared ./shared
COPY server ./server
COPY client ./client

RUN npm run build:client

ENV NODE_ENV=production
EXPOSE 3001

CMD ["npx", "tsx", "server/index.ts"]
