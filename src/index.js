require('dotenv').config();

const {
  Client,
  ChannelType,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');
const { CUSTOM_IDS, findCategoryById } = require('./config');
const {
  buildSelectMenuRow,
  buildSupportPanel,
  buildTicketWelcome,
  buildCloseConfirmRow,
} = require('./panels');

const token = process.env.DISCORD_TOKEN;
const ticketCategoryId = process.env.TICKET_CATEGORY_ID || null;
const supportRoleId = process.env.SUPPORT_ROLE_ID || null;

if (!token || token.includes('ВСТАВТЕ_')) {
  console.error(
    'Помилка: не вказано DISCORD_TOKEN у файлі .env. ' +
      'Скопіюйте .env.example у .env і додайте НОВИЙ токен бота.'
  );
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

function parseTicketTopic(topic) {
  if (!topic || !topic.startsWith('ticket:')) return null;
  const parts = topic.split(':');
  if (parts.length < 3) return null;
  return { userId: parts[1], categoryId: parts[2] };
}

function buildSafeChannelName(prefix, username, userId) {
  const cleaned = (username || '')
    .toLowerCase()
    .replace(/[^a-z0-9а-яіїєґ_-]/gi, '')
    .slice(0, 16);
  const suffix = cleaned || userId.slice(-6);
  return `${prefix}-${suffix}`;
}

function canManageTicket(interaction) {
  const meta = parseTicketTopic(interaction.channel?.topic);
  if (meta && meta.userId === interaction.user.id) return true;
  if (interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return true;
  if (supportRoleId && interaction.member?.roles?.cache?.has(supportRoleId)) return true;
  return false;
}

async function handleSetupSupport(interaction) {
  const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

  if (!targetChannel || targetChannel.type !== ChannelType.GuildText) {
    return interaction.reply({
      content: 'Оберіть звичайний текстовий канал для панелі підтримки.',
      flags: MessageFlags.Ephemeral,
    });
  }

  try {
    await targetChannel.send(buildSupportPanel());
    return interaction.reply({
      content: `✅ Панель підтримки успішно відправлено у ${targetChannel}.`,
      flags: MessageFlags.Ephemeral,
    });
  } catch (error) {
    console.error('Не вдалося відправити панель підтримки:', error);
    return interaction.reply({
      content: '❌ Не вдалося надіслати панель. Перевірте права бота на надсилання повідомлень у цьому каналі.',
      flags: MessageFlags.Ephemeral,
    });
  }
}

async function handleOpenTicket(interaction, categoryId) {
  const category = findCategoryById(categoryId);
  if (!category) {
    return interaction.reply({
      content: '❌ Невідома категорія підтримки.',
      flags: MessageFlags.Ephemeral,
    });
  }

  const guild = interaction.guild;
  if (!guild) {
    return interaction.reply({
      content: '❌ Ця кнопка працює лише на сервері.',
      flags: MessageFlags.Ephemeral,
    });
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  // Перевірка, чи вже є відкритий тікет у цього користувача в цій категорії
  const expectedTopic = `ticket:${interaction.user.id}:${category.id}`;
  const existingChannel = guild.channels.cache.find(
    (ch) => ch.type === ChannelType.GuildText && ch.topic === expectedTopic
  );

  if (existingChannel) {
    return interaction.editReply({
      content: `У вас вже є відкритий тікет у категорії **${category.label}**: ${existingChannel}`,
    });
  }

  const permissionOverwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    {
      id: interaction.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageMessages,
      ],
    },
  ];

  if (supportRoleId) {
    permissionOverwrites.push({
      id: supportRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    });
  }

  const channelOptions = {
    name: buildSafeChannelName(
      category.channelPrefix,
      interaction.user.username,
      interaction.user.id
    ),
    type: ChannelType.GuildText,
    topic: expectedTopic,
    permissionOverwrites,
    reason: `Тікет (${category.label}) від ${interaction.user.tag}`,
  };

  if (ticketCategoryId) {
    const parent = guild.channels.cache.get(ticketCategoryId);
    if (parent && parent.type === ChannelType.GuildCategory) {
      channelOptions.parent = parent.id;
    } else {
      console.warn(
        `Попередження: TICKET_CATEGORY_ID (${ticketCategoryId}) не знайдено або це не категорія. Канал буде створено без категорії.`
      );
    }
  }

  try {
    const ticketChannel = await guild.channels.create(channelOptions);
    await ticketChannel.send(buildTicketWelcome(category, interaction.user, supportRoleId));

    return interaction.editReply({
      content: `${category.emoji} Створено тікет **${category.label}**: ${ticketChannel}`,
    });
  } catch (error) {
    console.error('Не вдалося створити канал тікета:', error);
    return interaction.editReply({
      content:
        '❌ Не вдалося створити канал тікета. Перевірте, що бот має право **Керувати каналами (Manage Channels)**.',
    });
  }
}

async function handleCloseRequest(interaction) {
  if (!parseTicketTopic(interaction.channel?.topic)) {
    return interaction.reply({
      content: '❌ Ця кнопка працює лише всередині каналу тікета.',
      flags: MessageFlags.Ephemeral,
    });
  }

  if (!canManageTicket(interaction)) {
    return interaction.reply({
      content: '❌ Закрити тікет може лише його автор або команда підтримки.',
      flags: MessageFlags.Ephemeral,
    });
  }

  return interaction.reply({
    content: 'Ви впевнені, що хочете закрити та видалити цей тікет?',
    components: [buildCloseConfirmRow()],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleCloseConfirm(interaction) {
  if (!parseTicketTopic(interaction.channel?.topic)) {
    return interaction.update({
      content: '❌ Цей канал не є тікетом.',
      components: [],
    });
  }

  if (!canManageTicket(interaction)) {
    return interaction.update({
      content: '❌ Недостатньо прав для закриття тікета.',
      components: [],
    });
  }

  const channel = interaction.channel;

  await interaction.update({
    content: '🔒 Тікет буде видалено через 5 секунд...',
    components: [],
  });

  await channel.send(`🔒 Тікет закрито користувачем ${interaction.user}. Канал видалиться через 5 секунд.`);

  setTimeout(async () => {
    try {
      await channel.delete(`Тікет закрито: ${interaction.user.tag}`);
    } catch (error) {
      if (error.code !== 10003) {
        console.error('Помилка під час видалення каналу тікета:', error);
      }
    }
  }, 5000);
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`✅ Бот успішно запущений як ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'setup-support') {
        await handleSetupSupport(interaction);
      }
      return;
    }

    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === CUSTOM_IDS.SUPPORT_SELECT) {
        const selected = interaction.values[0];
        if (selected === 'clear') {
          await interaction.update({ components: [buildSelectMenuRow()] });
          return;
        }
        await handleOpenTicket(interaction, selected);
        await interaction.message
          .edit({ components: [buildSelectMenuRow()] })
          .catch(() => {});
      }
      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith(CUSTOM_IDS.OPEN_TICKET_PREFIX)) {
        const categoryId = interaction.customId.slice(CUSTOM_IDS.OPEN_TICKET_PREFIX.length);
        await handleOpenTicket(interaction, categoryId);
        return;
      }

      if (interaction.customId === CUSTOM_IDS.CLOSE_REQUEST) {
        await handleCloseRequest(interaction);
        return;
      }

      if (interaction.customId === CUSTOM_IDS.CLOSE_CONFIRM) {
        await handleCloseConfirm(interaction);
        return;
      }

      if (interaction.customId === CUSTOM_IDS.CLOSE_CANCEL) {
        await interaction.update({
          content: 'Закриття тікета скасовано.',
          components: [],
        });
      }
    }
  } catch (error) {
    console.error('Помилка обробки взаємодії:', error);
    const replyPayload = {
      content: '❌ Сталася внутрішня помилка. Спробуйте ще раз.',
      flags: MessageFlags.Ephemeral,
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(replyPayload).catch(() => {});
    } else {
      await interaction.reply(replyPayload).catch(() => {});
    }
  }
});

client.login(token);
