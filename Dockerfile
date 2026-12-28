FROM ghcr.io/puppeteer/puppeteer:22.0.0

USER root
WORKDIR /usr/src/app

# Konfigurasi environment agar Chrome bawaan container langsung terbaca
ENV NODE_ENV=production \
    PORT=8080 \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

# Salin package.json dan install seluruh dependencies (dengan --legacy-peer-deps)
COPY package*.json ./
RUN npm install --include=dev --legacy-peer-deps --no-audit --no-fund && \
    npm install puppeteer --legacy-peer-deps --no-save

# Salin seluruh kode proyek
COPY . .

# Build tampilan frontend React (Vite) menjadi folder dist
RUN npm run build

# Jalankan server TypeScript menggunakan tsx
EXPOSE 8080
CMD ["npx", "tsx", "server.ts"]
