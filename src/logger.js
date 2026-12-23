const fs = require('fs');
const path = require('path');

const LOG_DIR = process.env.LOG_DIR || path.join(__dirname, '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'bot.log');

function ensureLogDir() {
  try {
    if (!fs.existsSync(LOG_DIR)) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
    }
  } catch (err) {
    process.stderr.write(`Не вдалося створити папку логів ${LOG_DIR}: ${err.message}\n`);
  }
}

function formatError(err) {
  if (!err) return '';
  if (err instanceof Error) return err.stack || err.message;
  return String(err);
}

function writeLog(level, message, meta) {
  const timestamp = new Date().toISOString();
  const suffix = meta !== undefined ? ` | ${formatError(meta)}` : '';
  const line = `[${timestamp}] [${level}] ${message}${suffix}`;

  if (level === 'ERROR') {
    console.error(line);
  } else if (level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }

  try {
    ensureLogDir();
    fs.appendFileSync(LOG_FILE, `${line}\n`, 'utf8');
  } catch {
    // Ігноруємо помилку запису у файл, щоб логування ніколи не зупинило бота
  }
}

module.exports = {
  LOG_DIR,
  LOG_FILE,
  info: (message, meta) => writeLog('INFO', message, meta),
  warn: (message, meta) => writeLog('WARN', message, meta),
  error: (message, meta) => writeLog('ERROR', message, meta),
};
