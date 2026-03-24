import type {
  ButtonInteraction,
  ChatInputCommandInteraction,
  ModalSubmitInteraction,
  StringSelectMenuInteraction,
} from 'discord.js';

export type SupportedInteraction =
  | ChatInputCommandInteraction
  | ButtonInteraction
  | StringSelectMenuInteraction
  | ModalSubmitInteraction;

export interface DiscordInteractionHandler {
  handleChatInputCommand?(interaction: ChatInputCommandInteraction): Promise<boolean>;
  handleButton?(interaction: ButtonInteraction): Promise<boolean>;
  handleStringSelectMenu?(interaction: StringSelectMenuInteraction): Promise<boolean>;
  handleModalSubmit?(interaction: ModalSubmitInteraction): Promise<boolean>;
}
