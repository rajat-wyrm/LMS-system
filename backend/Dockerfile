FROM node:20-alpine

WORKDIR /app

# Copy package manifests and Prisma schema first for better layer caching
COPY package*.json ./
COPY prisma ./prisma/
COPY prisma.config.ts ./

RUN npm ci

# Copy application source
COPY . .

EXPOSE 5000

CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
