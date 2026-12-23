require('dotenv').config();

const {
  ChannelType,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID || null;

if (!token || token.includes('ВСТАВТЕ_')) {
  console.error('Помилка: вкажіть DISCORD_TOKEN у файлі .env.');
  process.exit(1);
}

if (!clientId || clientId.includes('ВСТАВТЕ_')) {
  console.error('Помилка: вкажіть CLIENT_ID у файлі .env.');
  process.exit(1);
}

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

async function deploy() {
  try {
    console.log('Реєстрація slash-команд...');

    if (guildId) {
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
        body: commands,
      });
      console.log(`✅ Команди миттєво зареєстровано для сервера ${guildId}.`);
    } else {
      await rest.put(Routes.applicationCommands(clientId), {
        body: commands,
      });
      console.log('✅ Команди зареєстровано глобально (оновлення може зайняти до 1 години).');
    }
  } catch (error) {
    console.error('Помилка реєстрації команд:', error);
    process.exit(1);
  }
}

deploy();
