const fs = require('fs');
const path = require('path');
const { ChannelType, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { findVoiceCreatorByTrigger } = require('./config');
const logger = require('./logger');

const STATE_FILE = path.join(logger.LOG_DIR, 'temp-voice.json');

// Map<voiceChannelId, { ownerId, creatorId, label, guildId, textChannelId }>
const tempChannels = new Map();
const creatingUsers = new Set();

function loadTempChannels() {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') {
      for (const [channelId, meta] of Object.entries(data)) {
        tempChannels.set(channelId, meta);
      }
    }
    if (tempChannels.size > 0) {
      logger.info(`Завантажено ${tempChannels.size} активних тимчасових войс-каналів із кешу.`);
    }
  } catch (error) {
    logger.warn('Не вдалося завантажити temp-voice.json', error);
  }
}

function saveTempChannels() {
  try {
    if (!fs.existsSync(logger.LOG_DIR)) {
      fs.mkdirSync(logger.LOG_DIR, { recursive: true });
    }
    const obj = Object.fromEntries(tempChannels.entries());
    fs.writeFileSync(STATE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (error) {
    logger.warn('Не вдалося зберегти temp-voice.json', error);
  }
}

function buildVoiceChannelName(prefix, displayName) {
  const cleanName = (displayName || 'Гравець')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return `${prefix} | ${cleanName}`;
}

function buildTextChannelName(creatorId, displayName, userId) {
  const slug = (displayName || '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9а-яіїєґ_-]/gi, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);
  const suffix = slug || userId.slice(-6);
  return `💬-${creatorId}-${suffix}`;
}

async function deleteChannelSafely(channel, reason) {
  if (!channel) return;
  try {
    await channel.delete(reason);
    logger.info(`Видалено тимчасовий канал #${channel.name} (${channel.id})`);
  } catch (error) {
    if (error.code !== 10003) {
      logger.error(`Не вдалося видалити канал ${channel.id}`, error);
    }
  }
}

async function deleteTempRoom(voiceChannel, metaOverride) {
  if (!voiceChannel) return;
  const meta = metaOverride || tempChannels.get(voiceChannel.id);
  tempChannels.delete(voiceChannel.id);
  saveTempChannels();

  const reason = `Тимчасова кімната (${meta?.label || 'voice'}) спорожніла`;
  await deleteChannelSafely(voiceChannel, reason);

  if (meta?.textChannelId) {
    const guild = voiceChannel.guild;
    const textChannel =
      guild.channels.cache.get(meta.textChannelId) ||
      (await guild.channels.fetch(meta.textChannelId).catch(() => null));
    await deleteChannelSafely(textChannel, reason);
  }
}

async function deleteTempChannelIfEmpty(channel) {
  if (!channel) return;
  if (!tempChannels.has(channel.id)) return;
  if (channel.members.size > 0) return;

  await deleteTempRoom(channel);
}

async function syncChatAccess(voiceChannel, member, allow) {
  if (!voiceChannel || !member || member.user.bot) return;
  const meta = tempChannels.get(voiceChannel.id);
  if (!meta?.textChannelId) return;

  // Власник кімнати завжди зберігає доступ до свого чату
  if (!allow && member.id === meta.ownerId) return;

  try {
    const textChannel =
      voiceChannel.guild.channels.cache.get(meta.textChannelId) ||
      (await voiceChannel.guild.channels.fetch(meta.textChannelId).catch(() => null));
    if (!textChannel) return;

    if (allow) {
      await textChannel.permissionOverwrites.edit(member.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true,
        EmbedLinks: true,
      });
    } else {
      await textChannel.permissionOverwrites.delete(member.id).catch(() => {});
    }
  } catch (error) {
    logger.warn(`Не вдалося оновити доступ до чату ${meta.textChannelId} для ${member.user.tag}`, error);
  }
}

async function cleanupOrphanTempChannels(client) {
  loadTempChannels();
  if (tempChannels.size === 0) return;

  let changed = false;
  for (const [channelId, meta] of [...tempChannels.entries()]) {
    try {
      const channel = await client.channels.fetch(channelId).catch(() => null);
      if (!channel) {
        if (meta?.textChannelId) {
          const orphanText = await client.channels.fetch(meta.textChannelId).catch(() => null);
          await deleteChannelSafely(orphanText, 'Очищення чату без войс-каналу');
        }
        tempChannels.delete(channelId);
        changed = true;
        continue;
      }
      if (channel.type === ChannelType.GuildVoice && channel.members.size === 0) {
        await deleteTempRoom(channel, meta);
        changed = true;
      }
    } catch (error) {
      if (error.code === 10003) {
        tempChannels.delete(channelId);
        changed = true;
      } else {
        logger.warn(`Помилка перевірки войс-каналу ${channelId}`, error);
      }
    }
  }

  if (changed) saveTempChannels();
}

async function handleVoiceCreate(newState, creator) {
  const member = newState.member;
  const guild = newState.guild;
  if (!member || !guild || member.user.bot) return;

  const lockKey = `${guild.id}:${member.id}`;
  if (creatingUsers.has(lockKey)) return;
  creatingUsers.add(lockKey);

  let createdChannel = null;
  let createdTextChannel = null;

  try {
    const parent =
      guild.channels.cache.get(creator.targetCategoryId) ||
      (await guild.channels.fetch(creator.targetCategoryId).catch(() => null));

    const botId = guild.members.me?.id || guild.client.user.id;
    const displayName = member.displayName || member.user.username;

    const voicePermissionOverwrites = [
      {
        id: member.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.Stream,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.MoveMembers,
        ],
      },
      {
        id: botId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.MoveMembers,
        ],
      },
    ];

    const voiceOptions = {
      name: buildVoiceChannelName(creator.namePrefix, displayName),
      type: ChannelType.GuildVoice,
      userLimit: creator.userLimit,
      permissionOverwrites: voicePermissionOverwrites,
      reason: `Тимчасовий войс (${creator.label}) для ${member.user.tag}`,
    };

    const textPermissionOverwrites = [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: member.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
          PermissionFlagsBits.ManageMessages,
        ],
      },
      {
        id: botId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ManageMessages,
        ],
      },
    ];

    const textOptions = {
      name: buildTextChannelName(creator.id, displayName, member.id),
      type: ChannelType.GuildText,
      topic: `Чат кімнати ${creator.label} | власник: ${member.user.tag}`,
      permissionOverwrites: textPermissionOverwrites,
      reason: `Чат для тимчасового войсу (${creator.label}) — ${member.user.tag}`,
    };

    if (parent && parent.type === ChannelType.GuildCategory) {
      voiceOptions.parent = parent.id;
      textOptions.parent = parent.id;
    } else {
      logger.warn(
        `Категорію ${creator.label} (${creator.targetCategoryId}) не знайдено. Канали буде створено без категорії.`
      );
    }

    createdChannel = await guild.channels.create(voiceOptions);
    createdTextChannel = await guild.channels.create(textOptions);

    tempChannels.set(createdChannel.id, {
      ownerId: member.id,
      creatorId: creator.id,
      label: creator.label,
      guildId: guild.id,
      textChannelId: createdTextChannel.id,
    });
    saveTempChannels();

    logger.info(
      `Створено кімнату: войс=#${createdChannel.name} (${createdChannel.id}), чат=#${createdTextChannel.name} (${createdTextChannel.id}) | категорія=${creator.label} | власник=${member.user.tag} (${member.id})`
    );

    const welcomeEmbed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`💬 Чат кімнати • ${creator.label}`)
      .setDescription(
        [
          `Вітаємо, ${member}!`,
          '',
          `Голосовий канал: ${createdChannel}`,
          `Ліміт гравців: **${creator.userLimit}**`,
          '',
          'Усі, хто зайде у ваш войс, автоматично отримають доступ до цього чату.',
          'Коли всі вийдуть із голосового каналу — кімната та чат видаляться автоматично.',
        ].join('\n')
      )
      .setTimestamp();

    await createdTextChannel.send({
      content: `${member}`,
      embeds: [welcomeEmbed],
      allowedMentions: { users: [member.id] },
    }).catch((err) => {
      logger.warn(`Не вдалося надіслати вітальне повідомлення у #${createdTextChannel.name}`, err);
    });

    // Перевіряємо, чи користувач ще у голосовому каналі, перш ніж переносити
    const freshVoiceState = member.voice;
    if (!freshVoiceState || !freshVoiceState.channelId) {
      await deleteTempRoom(createdChannel);
      return;
    }

    await freshVoiceState.setChannel(createdChannel, `Переміщено у свій войс (${creator.label})`);
    logger.info(`Переміщено ${member.user.tag} у #${createdChannel.name} (${createdChannel.id})`);
  } catch (error) {
    logger.error(`Помилка створення/переміщення у войс (${creator.label})`, error);

    if (createdChannel) {
      tempChannels.delete(createdChannel.id);
      saveTempChannels();
      await deleteChannelSafely(createdChannel, 'Помилка переміщення користувача');
    }
    if (createdTextChannel) {
      await deleteChannelSafely(createdTextChannel, 'Помилка створення кімнати');
    }
  } finally {
    creatingUsers.delete(lockKey);
  }
}

async function handleVoiceStateUpdate(oldState, newState) {
  const movedChannel = oldState.channelId !== newState.channelId;
  if (!movedChannel) return;

  // 1. Вихід зі старого тимчасового войсу: прибираємо доступ до чату або видаляємо кімнату, якщо порожня
  if (oldState.channelId && tempChannels.has(oldState.channelId)) {
    const oldChannel = oldState.channel;
    if (oldChannel && oldChannel.members.size === 0) {
      await deleteTempChannelIfEmpty(oldChannel);
    } else {
      await syncChatAccess(oldChannel, oldState.member, false);
    }
  }

  // 2. Вхід у новий канал
  if (newState.channelId) {
    // 2a. Якщо це канал «Создать ...» — створюємо войс + чат у потрібній категорії
    const creator = findVoiceCreatorByTrigger(newState.channelId);
    if (creator) {
      await handleVoiceCreate(newState, creator);
      return;
    }

    // 2b. Якщо це існуюча тимчасова кімната — відкриваємо учаснику доступ до її чату
    if (tempChannels.has(newState.channelId)) {
      await syncChatAccess(newState.channel, newState.member, true);
    }
  }
}

module.exports = {
  cleanupOrphanTempChannels,
  handleVoiceStateUpdate,
};
