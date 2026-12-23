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

/**
 * Тимчасові голосові канали (Join-to-Create).
 * Коли користувач заходить у канал «Создать ...», бот створює приватний/командний войс
 * у відповідній категорії та автоматично переносить туди користувача.
 * Після виходу всіх учасників канал видаляється.
 */
const VOICE_CREATORS = [
  {
    id: 'faceit',
    label: 'Faceit',
    triggerChannelId: process.env.VC_TRIGGER_FACEIT || '1584269020012617728',
    targetCategoryId: process.env.VC_CAT_FACEIT || '1585396578733265016',
    namePrefix: '🎮 Faceit',
    userLimit: 5,
  },
  {
    id: 'premier',
    label: 'CS2 Premier',
    triggerChannelId: process.env.VC_TRIGGER_PREMIER || '1584268903645978685',
    targetCategoryId: process.env.VC_CAT_PREMIER || '1585396730936041573',
    namePrefix: '🏆 Premier',
    userLimit: 5,
  },
  {
    id: 'mm',
    label: 'MM',
    triggerChannelId: process.env.VC_TRIGGER_MM || '1584268965319020574',
    targetCategoryId: process.env.VC_CAT_MM || '1585396801282768986',
    namePrefix: '🎯 MM',
    userLimit: 5,
  },
  {
    id: 'wingman',
    label: 'Напарники',
    triggerChannelId: process.env.VC_TRIGGER_WINGMAN || '1584269152066207874',
    targetCategoryId: process.env.VC_CAT_WINGMAN || '1585396870203707632',
    namePrefix: '👥 Напарники',
    userLimit: 2,
  },
];

function findVoiceCreatorByTrigger(channelId) {
  return VOICE_CREATORS.find((vc) => vc.triggerChannelId === channelId) || null;
}

function findCategoryById(id) {
  return SUPPORT_CATEGORIES.find((cat) => cat.id === id) || null;
}

module.exports = {
  CLEAR_OPTION,
  SUPPORT_CATEGORIES,
  CUSTOM_IDS,
  VOICE_CREATORS,
  findCategoryById,
  findVoiceCreatorByTrigger,
};
