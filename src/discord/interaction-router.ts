import { Events, type Client, type Interaction } from 'discord.js';
import { sendError } from './helpers.js';
import type { DiscordInteractionHandler } from './interaction-types.js';

export class InteractionRouter {
  public constructor(private readonly handlers: DiscordInteractionHandler[]) {}

  public register(client: Client): void {
    client.on(Events.InteractionCreate, async (interaction: Interaction) => {
      try {
        if (interaction.isChatInputCommand()) {
          for (const handler of this.handlers) {
            if (handler.handleChatInputCommand && (await handler.handleChatInputCommand(interaction))) {
              return;
            }
          }

          return;
        }

        if (interaction.isButton()) {
          for (const handler of this.handlers) {
            if (handler.handleButton && (await handler.handleButton(interaction))) {
              return;
            }
          }

          return;
        }

        if (interaction.isStringSelectMenu()) {
          for (const handler of this.handlers) {
            if (handler.handleStringSelectMenu && (await handler.handleStringSelectMenu(interaction))) {
              return;
            }
          }

          return;
        }

        if (interaction.isModalSubmit()) {
          for (const handler of this.handlers) {
            if (handler.handleModalSubmit && (await handler.handleModalSubmit(interaction))) {
              return;
            }
          }
        }
      } catch (error) {
        console.error(error);

        if (
          interaction.isChatInputCommand() ||
          interaction.isButton() ||
          interaction.isStringSelectMenu() ||
          interaction.isModalSubmit()
        ) {
          await sendError(interaction, 'Beim Verarbeiten deiner Anfrage ist ein interner Fehler aufgetreten.');
        }
      }
    });
  }
}
