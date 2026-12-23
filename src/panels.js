const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const { CLEAR_OPTION, SUPPORT_CATEGORIES, CUSTOM_IDS } = require('./config');

const BANNER_PATH = path.join(__dirname, '..', 'icons', 'support-banner.png');

/**
 * Створює рядок із випадаючим меню «Оберіть категорію» (як у навігаційному меню Discord).
 */
function buildSelectMenuRow() {
  const options = [
    new StringSelectMenuOptionBuilder()
      .setValue(CLEAR_OPTION.value)
      .setLabel(CLEAR_OPTION.label)
      .setDescription(CLEAR_OPTION.description)
      .setEmoji(CLEAR_OPTION.emoji),
    ...SUPPORT_CATEGORIES.map((cat) =>
      new StringSelectMenuOptionBuilder()
        .setValue(cat.id)
        .setLabel(cat.label)
        .setDescription(cat.shortDescription || cat.description.slice(0, 95))
        .setEmoji(cat.emoji)
    ),
  ];

  const select = new StringSelectMenuBuilder()
    .setCustomId(CUSTOM_IDS.SUPPORT_SELECT)
    .setPlaceholder('Оберіть категорію')
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(options);

  return new ActionRowBuilder().addComponents(select);
}

/**
 * Створює головну панель підтримки з банером та випадаючим меню з іконками.
 */
function buildSupportPanel() {
  const embed = new EmbedBuilder()
    .setColor(0x2b2d31)
    .setTitle('Служба підтримки')
    .setDescription(
      'Оберіть потрібну категорію у меню нижче, щоб створити приватний тікет.'
    )
    .setFooter({ text: 'CS2 UA COR • Натисніть «Оберіть категорію» нижче' });

  const payload = {
    embeds: [embed],
    components: [buildSelectMenuRow()],
  };

  if (fs.existsSync(BANNER_PATH)) {
    const banner = new AttachmentBuilder(BANNER_PATH, { name: 'support-banner.png' });
    embed.setImage('attachment://support-banner.png');
    payload.files = [banner];
  }

  return payload;
}

/**
 * Створює вітальне повідомлення всередині нового тікета.
 */
function buildTicketWelcome(category, user, supportRoleId) {
  const embed = new EmbedBuilder()
    .setColor(category.embedColor)
    .setTitle(`${category.emoji} ${category.label}`)
    .setDescription(
      [
        `Вітаємо, ${user}!`,
        '',
        `Ви відкрили тікет у категорії **${category.label}**.`,
        'Опишіть ваше питання якомога детальніше — команда підтримки відповість найближчим часом.',
      ].join('\n')
    )
    .setFooter({ text: 'Щоб завершити звернення, натисніть кнопку «Закрити тікет».' })
    .setTimestamp();

  const closeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(CUSTOM_IDS.CLOSE_REQUEST)
      .setLabel('Закрити тікет')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );

  const mention = supportRoleId ? `${user} <@&${supportRoleId}>` : `${user}`;

  return {
    content: mention,
    embeds: [embed],
    components: [closeRow],
    allowedMentions: {
      users: [user.id],
      roles: supportRoleId ? [supportRoleId] : [],
    },
  };
}

/**
 * Кнопки підтвердження закриття тікета.
 */
function buildCloseConfirmRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(CUSTOM_IDS.CLOSE_CONFIRM)
      .setLabel('Підтвердити закриття')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(CUSTOM_IDS.CLOSE_CANCEL)
      .setLabel('Скасувати')
      .setEmoji('❌')
      .setStyle(ButtonStyle.Secondary)
  );
}

module.exports = {
  buildSelectMenuRow,
  buildSupportPanel,
  buildTicketWelcome,
  buildCloseConfirmRow,
};
