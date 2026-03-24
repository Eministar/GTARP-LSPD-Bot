import type { ChatInputCommandInteraction } from 'discord.js';
import type { ApplicationContext } from '../application-context.js';
import { EPHEMERAL_FLAGS, resolveTargetMember, sendError } from '../discord/helpers.js';
import type { DiscordInteractionHandler } from '../discord/interaction-types.js';
import { buildRolePresetEmbed, buildSystemInfoEmbed } from './system-ui.js';

export class SystemInteractionHandler implements DiscordInteractionHandler {
  public constructor(private readonly context: ApplicationContext) {}

  public async handleChatInputCommand(interaction: ChatInputCommandInteraction): Promise<boolean> {
    if (interaction.commandName !== 'system') {
      return false;
    }

    const subcommand = interaction.options.getSubcommand();

    switch (subcommand) {
      case 'info': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'view_system_info'))) {
          return true;
        }

        const overview = await this.context.aktenService.getOverview();
        const storageHealth = await this.context.store.getHealth();

        await interaction.reply({
          embeds: [
            buildSystemInfoEmbed({
              appConfig: this.context.appConfig,
              version: this.context.version,
              storageHealth,
              overview,
              caseTypes: this.context.appConfig.caseTypes,
            }),
          ],
          flags: EPHEMERAL_FLAGS,
        });
        return true;
      }
      case 'rolle-vergeben':
      case 'rolle-entfernen': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'manage_roles'))) {
          return true;
        }

        const targetUser = interaction.options.getUser('mitglied', true);
        const presetId = interaction.options.getString('paket', true);
        const targetMember = await resolveTargetMember(interaction, targetUser.id);

        if (!targetMember) {
          await sendError(interaction, 'Das ausgewählte Mitglied konnte auf diesem Server nicht gefunden werden.');
          return true;
        }

        const preset = this.context.permissionService.requireRolePreset(presetId);
        const action = subcommand === 'rolle-vergeben' ? 'vergeben' : 'entfernt';

        if (preset.roleIds.length > 0) {
          if (subcommand === 'rolle-vergeben') {
            await targetMember.roles.add(preset.roleIds, `${interaction.user.tag} hat ${preset.label} vergeben`);
          } else {
            await targetMember.roles.remove(preset.roleIds, `${interaction.user.tag} hat ${preset.label} entfernt`);
          }
        }

        await interaction.reply({
          embeds: [buildRolePresetEmbed(this.context.appConfig, preset, action, targetMember.toString())],
          flags: EPHEMERAL_FLAGS,
        });
        await this.context.logService.logRoleChange({
          action,
          actorTag: interaction.user.tag,
          targetTag: targetUser.tag,
          presetLabel: preset.label,
        });
        return true;
      }
      default: {
        await sendError(interaction, 'Dieser Systembefehl ist derzeit nicht verfügbar.');
        return true;
      }
    }
  }
}
