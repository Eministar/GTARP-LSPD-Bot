import {
  GuildMember,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type ModalSubmitInteraction,
  type SendableChannels,
  type StringSelectMenuInteraction,
} from 'discord.js';
import { buildEmbedFrame, joinBlocks, quoteText } from '../embed-style.js';
import type { ActorInfo } from '../types.js';
import type { SupportedInteraction } from './interaction-types.js';

export const EPHEMERAL_FLAGS = ['Ephemeral'] as const;

export const isSendableChannel = (channel: unknown): channel is SendableChannels =>
  Boolean(
    channel &&
      typeof channel === 'object' &&
      'send' in channel &&
      'isSendable' in channel &&
      typeof channel.isSendable === 'function' &&
      channel.isSendable(),
  );

export const sendError = async (interaction: SupportedInteraction, message: string): Promise<void> => {
  const payload = {
    embeds: [
      buildEmbedFrame({
        branding: {
          name: 'AktenHelper',
          footerText: 'AktenHelper',
          accentColor: 0xdc2626,
          successColor: 0x15803d,
          warningColor: 0xf59e0b,
        },
        color: 0xdc2626,
        title: '⚠️ Aktion nicht möglich',
        description: joinBlocks(
          quoteText(message),
          quoteText('Prüfe Eingabe, Rechte oder Konfiguration und versuche es dann erneut.'),
        ),
        footerTag: 'Fehlerhinweis',
        timestamp: true,
      }),
    ],
    flags: EPHEMERAL_FLAGS,
  };

  if (interaction.replied || interaction.deferred) {
    await interaction.followUp(payload);
    return;
  }

  await interaction.reply(payload);
};

export const getChannelName = (interaction: SupportedInteraction): string | undefined => {
  const channel = interaction.channel;

  if (!channel || typeof channel !== 'object' || !('name' in channel)) {
    return undefined;
  }

  return typeof channel.name === 'string' ? channel.name : undefined;
};

export const resolveInteractionMember = async (interaction: SupportedInteraction): Promise<GuildMember | null> => {
  if (!interaction.guild) {
    return null;
  }

  if (interaction.member instanceof GuildMember) {
    return interaction.member;
  }

  return interaction.guild.members.fetch(interaction.user.id).catch(() => null);
};

export const resolveTargetMember = async (
  interaction: ChatInputCommandInteraction,
  userId: string,
): Promise<GuildMember | null> => {
  if (!interaction.guild) {
    return null;
  }

  return interaction.guild.members.fetch(userId).catch(() => null);
};

export const buildActorFromModal = (interaction: ModalSubmitInteraction): ActorInfo => ({
  id: interaction.user.id,
  tag: interaction.user.tag,
  displayName: interaction.user.globalName ?? interaction.user.username,
});

export type CommandLaunchInteraction =
  | ChatInputCommandInteraction
  | ButtonInteraction
  | StringSelectMenuInteraction;
