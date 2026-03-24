import { SlashCommandBuilder, type SlashCommandSubcommandsOnlyBuilder } from 'discord.js';
import type { AppConfig } from '../types.js';

const clipChoice = (value: string): string => (value.length > 100 ? `${value.slice(0, 97)}...` : value);

export const buildAktenCommand = (appConfig: AppConfig): SlashCommandSubcommandsOnlyBuilder =>
  new SlashCommandBuilder()
    .setName('akten')
    .setDescription('Akten, Vorakten und Fallübersichten verwalten')
    .addSubcommand((subcommand) =>
      subcommand
        .setName('panel')
        .setDescription('Veröffentlicht ein Aktenpanel im aktuellen Kanal')
        .addStringOption((option) => {
          option.setName('panel').setDescription('Welches Aktenpanel soll gesendet werden?').setRequired(true);

          for (const panel of appConfig.panels.slice(0, 25)) {
            option.addChoices({
              name: clipChoice(`${panel.emoji ?? '🧩'} ${panel.label}`),
              value: panel.id,
            });
          }

          return option;
        }),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('erstellen')
        .setDescription('Startet direkt eine neue Akte')
        .addStringOption((option) => {
          option.setName('aktenart').setDescription('Welche Aktenart soll erstellt werden?').setRequired(true);

          for (const caseType of appConfig.caseTypes.slice(0, 25)) {
            option.addChoices({
              name: clipChoice(`${caseType.emoji ?? '📁'} ${caseType.label}`),
              value: caseType.id,
            });
          }

          return option;
        }),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('suche')
        .setDescription('Durchsucht vorhandene Akten')
        .addStringOption((option) =>
          option.setName('name').setDescription('Name, Kennung oder Suchbegriff').setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('liste')
        .setDescription('Zeigt die neuesten oder gefilterten Akten')
        .addStringOption((option) => {
          option.setName('aktenart').setDescription('Optional nach Aktenart filtern').setRequired(false);

          for (const caseType of appConfig.caseTypes.slice(0, 25)) {
            option.addChoices({
              name: clipChoice(`${caseType.emoji ?? '📁'} ${caseType.label}`),
              value: caseType.id,
            });
          }

          return option;
        })
        .addStringOption((option) =>
          option.setName('person').setDescription('Optional nach Person filtern').setRequired(false),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('details')
        .setDescription('Zeigt eine Akte direkt anhand der Akten-ID')
        .addStringOption((option) =>
          option.setName('akten-id').setDescription('Zum Beispiel AKT-0001').setRequired(true),
        ),
    );
