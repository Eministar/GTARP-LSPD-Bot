import { DiscordLogService } from './discord-log-service.js';
import { PermissionService } from '../system/permission-service.js';
import type { PermissionAction } from '../types.js';
import { getChannelName, resolveInteractionMember, sendError } from './helpers.js';
import type { SupportedInteraction } from './interaction-types.js';

export class PermissionGuard {
  public constructor(
    private readonly permissionService: PermissionService,
    private readonly logService: DiscordLogService,
  ) {}

  public async ensure(interaction: SupportedInteraction, action: PermissionAction): Promise<boolean> {
    const member = await resolveInteractionMember(interaction);

    if (this.permissionService.can(member, action)) {
      return true;
    }

    const channelName = getChannelName(interaction);

    await this.logService.logPermissionDenied({
      userTag: interaction.user.tag,
      actionLabel: this.permissionService.labelFor(action),
      ...(channelName ? { channelName } : {}),
    });
    await sendError(interaction, `Dir fehlt die Berechtigung für „${this.permissionService.labelFor(action)}“.`);

    return false;
  }
}
