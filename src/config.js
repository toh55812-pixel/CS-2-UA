const { ButtonStyle } = require('discord.js');

/**
 * Категорії підтримки для випадаючого меню «Оберіть категорію».
 * Іконки автоматично підвантажуються з .env (мінімалістичні прозорі емодзі).
 */
const CLEAR_OPTION = {
  value: 'clear',
  label: 'Очистити вибір',
  emoji: process.env.EMOJI_CLEAR || '🔄',
  description: 'Скинути обраний пункт підтримки',
};

const SUPPORT_CATEGORIES = [
  {
    id: 'tech',
    label: 'Технічна допомога',
    emoji: process.env.EMOJI_TECH || '🛠️',
    buttonStyle: ButtonStyle.Primary,
    channelPrefix: 'tech',
    embedColor: 0x3b82f6,
    description: 'Питання по серверу, баги, проблеми з доступом або налаштуванням.',
    shortDescription: 'Питання по серверу, баги, проблеми з доступом',
  },
  {
    id: 'partner',
    label: 'Партнерство',
    emoji: process.env.EMOJI_PARTNER || '🤝',
    buttonStyle: ButtonStyle.Success,
    channelPrefix: 'partner',
    embedColor: 0x22c55e,
    description: 'Співпраця, реклама, турніри, пропозиції щодо партнерства.',
    shortDescription: 'Співпраця, реклама, турніри та пропозиції',
  },
  {
    id: 'shop',
    label: 'Магазин',
    emoji: process.env.EMOJI_SHOP || '🛒',
    buttonStyle: ButtonStyle.Secondary,
    channelPrefix: 'shop',
    embedColor: 0xf59e0b,
    description: 'Покупки, привілеї, донат, питання щодо оплати та видачі товарів.',
    shortDescription: 'Покупки, привілеї, донат та видача товарів',
  },
];

const CUSTOM_IDS = {
  SUPPORT_SELECT: 'support_category_select',
  OPEN_TICKET_PREFIX: 'ticket_open:',
  CLOSE_REQUEST: 'ticket_close_request',
  CLOSE_CONFIRM: 'ticket_close_confirm',
  CLOSE_CANCEL: 'ticket_close_cancel',
};

function findCategoryById(id) {
  return SUPPORT_CATEGORIES.find((cat) => cat.id === id) || null;
}

module.exports = {
  CLEAR_OPTION,
  SUPPORT_CATEGORIES,
  CUSTOM_IDS,
  findCategoryById,
};
