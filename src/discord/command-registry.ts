import { REST, Routes, type RESTPostAPIApplicationCommandsJSONBody } from 'discord.js';
import type { RuntimeSecrets } from '../types.js';

export const registerGuildCommands = async (
  runtimeSecrets: RuntimeSecrets,
  commands: RESTPostAPIApplicationCommandsJSONBody[],
): Promise<void> => {
  const rest = new REST({ version: '10' }).setToken(runtimeSecrets.token);

  await rest.put(Routes.applicationGuildCommands(runtimeSecrets.clientId, runtimeSecrets.guildId), {
    body: commands,
  });
};
