require('dotenv').config();

const fs = require('fs');
const path = require('path');
const {
  Client,
  ChannelType,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;

if (!token || token.includes('ВСТАВТЕ_')) {
  console.error('Помилка: DISCORD_TOKEN не вказано у .env');
  process.exit(1);
}

function updateEnvFile(updates) {
  const envPath = path.join(__dirname, '..', '.env');
  let content = fs.readFileSync(envPath, 'utf8');
  for (const [key, value] of Object.entries(updates)) {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${value}`);
    } else {
      content += `\n${key}=${value}`;
    }
  }
  fs.writeFileSync(envPath, content, 'utf8');
}

async function ensureCustomEmojis(guild) {
  const iconSpecs = [
    { envKey: 'EMOJI_CLEAR', name: 'sup_clear', file: path.join('menu', 'sup_clear.png') },
    { envKey: 'EMOJI_TECH', name: 'sup_tech', file: path.join('menu', 'sup_tech.png') },
    { envKey: 'EMOJI_PARTNER', name: 'sup_partner', file: path.join('menu', 'sup_partner.png') },
    { envKey: 'EMOJI_SHOP', name: 'sup_shop', file: path.join('menu', 'sup_shop.png') },
  ];

  const envUpdates = {};
  const existing = await guild.emojis.fetch().catch(() => null);

  for (const spec of iconSpecs) {
    const already = existing?.find((e) => e.name === spec.name);
    if (already) {
      const tag = `<:${already.name}:${already.id}>`;
      process.env[spec.envKey] = tag;
      envUpdates[spec.envKey] = tag;
      console.log(`ℹ️ Знайдено існуюче емодзі: ${spec.name}`);
      continue;
    }

    const filePath = path.join(__dirname, '..', 'icons', spec.file);
    if (!fs.existsSync(filePath)) continue;

    try {
      const created = await guild.emojis.create({
        attachment: filePath,
        name: spec.name,
        reason: 'Іконка для панелі підтримки',
      });
      const tag = `<:${created.name}:${created.id}>`;
      process.env[spec.envKey] = tag;
      envUpdates[spec.envKey] = tag;
      console.log(`✅ Завантажено емодзі: ${spec.name} (${created.id})`);
    } catch (err) {
      console.warn(`⚠️ Не вдалося завантажити емодзі ${spec.name} (${err.code || err.message}). Буде використано стандартне емодзі.`);
    }
  }

  return envUpdates;
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

client.once(Events.ClientReady, async (readyClient) => {
  try {
    console.log(`✅ Підключено як ${readyClient.user.tag}`);

    const guilds = await readyClient.guilds.fetch();
    if (guilds.size === 0) {
      console.error('❌ Бот ще не доданий на жоден Discord-сервер!');
      process.exit(1);
    }

    let targetGuildOAuth =
      [...guilds.values()].find((g) => g.name.toLowerCase().includes('cs2 ua')) ||
      guilds.first();

    const guild = await readyClient.guilds.fetch(targetGuildOAuth.id);
    console.log(`Сервер: ${guild.name} (${guild.id})`);

    const channels = await guild.channels.fetch();
    const textChannels = channels.filter((ch) => ch && ch.type === ChannelType.GuildText);
    const supportChannel =
      textChannels.find((ch) => ch.name.toLowerCase().includes('поддержка')) ||
      textChannels.find((ch) => ch.name.toLowerCase().includes('підтримка')) ||
      textChannels.find((ch) => ch.name.toLowerCase() === 'support') ||
      textChannels.find((ch) => ch.name.toLowerCase().includes('support')) ||
      textChannels.find((ch) => ch.name.toLowerCase().includes('ticket')) ||
      null;

    if (!supportChannel) {
      console.error('❌ Не знайдено текстовий канал підтримки.');
      console.log(
        'Доступні канали:',
        channels
          .filter((ch) => ch && ch.type === ChannelType.GuildText)
          .map((ch) => `${ch.name} (${ch.id})`)
          .join(', ')
      );
      process.exit(1);
    }

    console.log(`Цільовий канал: #${supportChannel.name} (${supportChannel.id})`);

    const envUpdates = { GUILD_ID: guild.id };
    const emojiUpdates = await ensureCustomEmojis(guild);
    Object.assign(envUpdates, emojiUpdates);

    updateEnvFile(envUpdates);

    // Реєстрація /setup-support миттєво для цього сервера
    if (clientId) {
      const commands = [
        new SlashCommandBuilder()
          .setName('setup-support')
          .setDescription('Надіслати панель підтримки з кнопками-іконками (Технічна допомога, Партнерство, Магазин)')
          .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
          .addChannelOption((option) =>
            option
              .setName('channel')
              .setDescription('Текстовий канал для панелі (якщо не вказано — поточний канал)')
              .addChannelTypes(ChannelType.GuildText)
              .setRequired(false)
          )
          .toJSON(),
      ];

      const rest = new REST({ version: '10' }).setToken(token);
      await rest.put(Routes.applicationGuildCommands(clientId, guild.id), {
        body: commands,
      });
      console.log('✅ Команда /setup-support зареєстрована для сервера.');
    }

    // Видаляємо попереднє повідомлення панелі від цього бота (якщо є), щоб не було дублікатів
    const recent = await supportChannel.messages.fetch({ limit: 20 }).catch(() => null);
    if (recent) {
      const botMsgs = recent.filter((m) => m.author.id === readyClient.user.id);
      for (const oldMsg of botMsgs.values()) {
        await oldMsg.delete().catch(() => {});
      }
    }

    const { buildSupportPanel } = require('./panels');
    const message = await supportChannel.send(buildSupportPanel());
    console.log(`✅ Панель підтримки успішно опубліковано! Message ID: ${message.id}`);

    await readyClient.destroy();
    process.exit(0);
  } catch (error) {
    console.error('❌ Помилка:', error);
    await readyClient.destroy().catch(() => {});
    process.exit(1);
  }
});

client.login(token).catch((err) => {
  console.error('❌ Не вдалося увійти в Discord:', err.message);
  process.exit(1);
});
