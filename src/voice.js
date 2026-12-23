const fs = require('fs');
const path = require('path');
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const { findVoiceCreatorByTrigger } = require('./config');
const logger = require('./logger');

const STATE_FILE = path.join(logger.LOG_DIR, 'temp-voice.json');

// Map<channelId, { ownerId, creatorId, label, guildId }>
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

async function deleteTempChannelIfEmpty(channel) {
  if (!channel) return;
  if (!tempChannels.has(channel.id)) return;
  if (channel.members.size > 0) return;

  const meta = tempChannels.get(channel.id);
  tempChannels.delete(channel.id);
  saveTempChannels();

  try {
    await channel.delete(`Тимчасовий войс (${meta?.label || 'voice'}) спорожнів`);
    logger.info(`Видалено порожній войс-канал #${channel.name} (${channel.id})`);
  } catch (error) {
    if (error.code !== 10003) {
      logger.error(`Не вдалося видалити войс-канал ${channel.id}`, error);
    }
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
        tempChannels.delete(channelId);
        changed = true;
        continue;
      }
      if (channel.type === ChannelType.GuildVoice && channel.members.size === 0) {
        await channel.delete(`Очищення порожнього войс-каналу (${meta?.label || 'voice'})`);
        tempChannels.delete(channelId);
        changed = true;
        logger.info(`Очищено порожній войс-канал після запуску: #${channel.name} (${channelId})`);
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

  try {
    const parent =
      guild.channels.cache.get(creator.targetCategoryId) ||
      (await guild.channels.fetch(creator.targetCategoryId).catch(() => null));

    const permissionOverwrites = [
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
        id: guild.members.me?.id || guild.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.MoveMembers,
        ],
      },
    ];

    const channelOptions = {
      name: buildVoiceChannelName(creator.namePrefix, member.displayName || member.user.username),
      type: ChannelType.GuildVoice,
      userLimit: creator.userLimit,
      permissionOverwrites,
      reason: `Тимчасовий войс (${creator.label}) для ${member.user.tag}`,
    };

    if (parent && parent.type === ChannelType.GuildCategory) {
      channelOptions.parent = parent.id;
    } else {
      logger.warn(
        `Категорію ${creator.label} (${creator.targetCategoryId}) не знайдено. Канал буде створено без категорії.`
      );
    }

    createdChannel = await guild.channels.create(channelOptions);

    tempChannels.set(createdChannel.id, {
      ownerId: member.id,
      creatorId: creator.id,
      label: creator.label,
      guildId: guild.id,
    });
    saveTempChannels();

    logger.info(
      `Створено войс #${createdChannel.name} (${createdChannel.id}) | категорія=${creator.label} | власник=${member.user.tag} (${member.id})`
    );

    // Перевіряємо, чи користувач ще у голосовому каналі, перш ніж переносити
    const freshVoiceState = member.voice;
    if (!freshVoiceState || !freshVoiceState.channelId) {
      await deleteTempChannelIfEmpty(createdChannel);
      return;
    }

    await freshVoiceState.setChannel(createdChannel, `Переміщено у свій войс (${creator.label})`);
    logger.info(`Переміщено ${member.user.tag} у #${createdChannel.name} (${createdChannel.id})`);
  } catch (error) {
    logger.error(`Помилка створення/переміщення у войс (${creator.label})`, error);

    if (createdChannel) {
      tempChannels.delete(createdChannel.id);
      saveTempChannels();
      await createdChannel.delete('Помилка переміщення користувача').catch(() => {});
    }
  } finally {
    creatingUsers.delete(lockKey);
  }
}

async function handleVoiceStateUpdate(oldState, newState) {
  // 1. Якщо користувач вийшов із тимчасового войс-каналу — перевіряємо, чи він спорожнів
  if (oldState.channelId && oldState.channelId !== newState.channelId) {
    await deleteTempChannelIfEmpty(oldState.channel);
  }

  // 2. Якщо користувач зайшов у один із каналів «Создать ...» — створюємо войс у потрібній категорії
  if (newState.channelId && newState.channelId !== oldState.channelId) {
    const creator = findVoiceCreatorByTrigger(newState.channelId);
    if (creator) {
      await handleVoiceCreate(newState, creator);
    }
  }
}

module.exports = {
  cleanupOrphanTempChannels,
  handleVoiceStateUpdate,
};
