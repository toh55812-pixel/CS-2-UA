FROM node:22-alpine

ENV NODE_ENV=production
ENV LOG_DIR=/app/logs

WORKDIR /app

# Встановлюємо лише продакшн-залежності (використовує package-lock.json для стабільного білду)
COPY package*.json ./
RUN npm ci --omit=dev

# Копіюємо код бота та іконки
COPY src ./src
COPY icons ./icons

# Створюємо папку для логів і переходимо на непривілейованого користувача
RUN mkdir -p /app/logs && chown -R node:node /app
USER node

CMD ["node", "src/index.js"]
