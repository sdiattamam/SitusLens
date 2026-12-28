FROM ghcr.io/puppeteer/puppeteer:22.0.0

USER root
WORKDIR /usr/src/app

ENV NODE_ENV=production \
    PORT=8080 \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

EXPOSE 8080
CMD ["node", "server.js"]
