import { SlashCommandBuilder, type SlashCommandSubcommandsOnlyBuilder } from 'discord.js';
import type { RolePresetDefinition } from '../types.js';

const clipChoice = (value: string): string => (value.length > 100 ? `${value.slice(0, 97)}...` : value);

export const buildSystemCommand = (rolePresets: RolePresetDefinition[]): SlashCommandSubcommandsOnlyBuilder =>
  new SlashCommandBuilder()
    .setName('system')
    .setDescription('Systemstatus und Rollenverwaltung')
    .addSubcommand((subcommand) => subcommand.setName('info').setDescription('Zeigt Status, Speicher und Aktenlage'))
    .addSubcommand((subcommand) =>
      subcommand
        .setName('rolle-vergeben')
        .setDescription('Vergibt ein konfiguriertes Rollenpaket')
        .addUserOption((option) => option.setName('mitglied').setDescription('Welches Mitglied?').setRequired(true))
        .addStringOption((option) => {
          option.setName('paket').setDescription('Rollenpaket').setRequired(true);

          for (const preset of rolePresets.slice(0, 25)) {
            option.addChoices({
              name: clipChoice(`${preset.emoji ?? '🛡️'} ${preset.label}`),
              value: preset.id,
            });
          }

          return option;
        }),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('rolle-entfernen')
        .setDescription('Entfernt ein konfiguriertes Rollenpaket')
        .addUserOption((option) => option.setName('mitglied').setDescription('Welches Mitglied?').setRequired(true))
        .addStringOption((option) => {
          option.setName('paket').setDescription('Rollenpaket').setRequired(true);

          for (const preset of rolePresets.slice(0, 25)) {
            option.addChoices({
              name: clipChoice(`${preset.emoji ?? '🛡️'} ${preset.label}`),
              value: preset.id,
            });
          }

          return option;
        }),
    );
