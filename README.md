# CS 2 UA COR — Discord Support Bot

Discord-бот підтримки на **Node.js (discord.js v14)** з панеллю та кнопками-іконками для 3 категорій:

1. 🛠️ **Технічна допомога**
2. 🤝 **Партнерство**
3. 🛒 **Магазин**

## Важливо щодо безпеки

Якщо ви раніше надсилали токен бота в чат або публічне місце — **обов'язково скиньте його**:
1. Відкрийте [Discord Developer Portal](https://discord.com/developers/applications) → ваш застосунок → вкладка **Bot**.
2. Натисніть **Reset Token** і скопіюйте новий токен.
3. Вставляйте токен лише у локальний файл `.env` (файл `.env` уже додано в `.gitignore`).

## Встановлення та запуск

1. Встановіть залежності:
   ```bash
   npm install
   ```

2. Створіть файл `.env` на основі `.env.example` (у PowerShell):
   ```powershell
   Copy-Item .env.example .env
   ```

3. Заповніть `.env`:
   - `DISCORD_TOKEN` — **новий** токен бота
   - `CLIENT_ID` — Application ID (у Developer Portal → **General Information**)
   - `GUILD_ID` — ID вашого Discord-сервера (для миттєвої реєстрації команд; необов'язково)
   - `TICKET_CATEGORY_ID` — ID категорії, куди створювати тікети (необов'язково)
   - `SUPPORT_ROLE_ID` — ID ролі підтримки, яка бачитиме всі тікети (необов'язково)

4. Запросіть бота на сервер із правами:
   - Scopes: `bot`, `applications.commands`
   - Permissions: `View Channels`, `Send Messages`, `Embed Links`, `Attach Files`, `Read Message History`, `Manage Channels`, `Manage Messages`

5. Зареєструйте команду `/setup-support`:
   ```bash
   npm run deploy
   ```

6. Запустіть бота:
   ```bash
   npm start
   ```

7. На Discord-сервері виконайте команду `/setup-support` (доступна адміністраторам), щоб опублікувати панель підтримки з кнопками.

## Як поставити власні іконки (кастомні емодзі)

1. Завантажте ваші PNG/WebP іконки у **Налаштування сервера → Емодзі**.
2. У Discord надішліть `\:назва_емодзі:`, щоб отримати рядок вигляду `<:tech:123456789012345678>`.
3. Вставте його у `.env`:
   ```env
   EMOJI_TECH=<:tech:123456789012345678>
   EMOJI_PARTNER=<:partner:123456789012345678>
   EMOJI_SHOP=<:shop:123456789012345678>
   ```
4. Перезапустіть бота та знову виконайте `/setup-support`.

## Запуск у Docker та логи

Проєкт містить `Dockerfile`, `.dockerignore` та `docker-compose.yml` із налаштованою ротацією Docker-логів (`10m × 5 файлів`) і збереженням файлу логів у папку `./logs/bot.log`.

### Збірка та запуск
```powershell
docker compose up -d --build
```

### Перегляд логів Docker у реальному часі
```powershell
docker compose logs -f bot
```

### Перегляд файлу логів на комп'ютері
```powershell
Get-Content .\logs\bot.log -Wait
```

### Зупинка контейнера
```powershell
docker compose down
```

### Перевірка логів вручну
Усі ключові події бота записуються одночасно в stdout/stderr (для `docker logs`) та у файл `logs/bot.log`:
- запуск і зупинка бота (`SIGINT` / `SIGTERM`);
- відправлення панелі підтримки (`/setup-support`);
- створення, закриття та видалення тікетів;
- створення, переміщення учасників та видалення тимчасових голосових каналів;
- попередження та помилки Discord API / необроблені винятки.

## Тимчасові голосові канали (Join-to-Create)

Коли гравець заходить у один із каналів створення у категорії **Поиск пати**, бот автоматично створює окремий войс у потрібній категорії, переносить гравця туди й видаляє канал після виходу всіх учасників:

| Вхідний войс | Цільова категорія | Ліміт |
|---|---|---|
| `Создать Faceit` | `Faceit` | 5 |
| `Создать CS2 Premier` | `CS Primier` | 5 |
| `Создать ММ` | `MM` | 5 |
| `Создать Напарники` | `Напарники` | 2 |

Для коректної роботи бот повинен мати права **Manage Channels**, **Move Members**, **Connect** і **View Channels**.
