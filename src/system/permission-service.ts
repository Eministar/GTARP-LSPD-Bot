import { GuildMember, PermissionFlagsBits } from 'discord.js';
import type { PermissionAction, PermissionConfig, RolePresetDefinition } from '../types.js';

const actionLabels: Record<PermissionAction, string> = {
  create_case: 'Akten erstellen',
  view_history: 'Aktenhistorie ansehen',
  manage_panels: 'Panels senden',
  manage_roles: 'Rollen verwalten',
  view_system_info: 'Systeminformationen ansehen',
};

export class PermissionService {
  private readonly rolePresetMap: Map<string, RolePresetDefinition>;

  public constructor(
    private readonly permissions: PermissionConfig,
    rolePresets: RolePresetDefinition[],
  ) {
    this.rolePresetMap = new Map(rolePresets.map((preset) => [preset.id, preset]));
  }

  public getRolePresets(): RolePresetDefinition[] {
    return [...this.rolePresetMap.values()];
  }

  public requireRolePreset(presetId: string): RolePresetDefinition {
    const preset = this.rolePresetMap.get(presetId);

    if (!preset) {
      throw new Error(`Unbekanntes Rollenpaket: ${presetId}`);
    }

    return preset;
  }

  public can(member: GuildMember | null, action: PermissionAction): boolean {
    if (!member) {
      return false;
    }

    if (member.permissions.has(PermissionFlagsBits.Administrator)) {
      return true;
    }

    if (this.hasAnyRole(member, this.permissions.adminRoleIds)) {
      return true;
    }

    const roleIds = this.getActionRoleIds(action);

    if (roleIds.length === 0) {
      return action === 'create_case' || action === 'view_history';
    }

    return this.hasAnyRole(member, roleIds);
  }

  public labelFor(action: PermissionAction): string {
    return actionLabels[action];
  }

  private getActionRoleIds(action: PermissionAction): string[] {
    switch (action) {
      case 'create_case':
        return this.permissions.createCaseRoleIds;
      case 'view_history':
        return this.permissions.viewHistoryRoleIds;
      case 'manage_panels':
        return this.permissions.managePanelRoleIds;
      case 'manage_roles':
        return this.permissions.manageRoleRoleIds;
      case 'view_system_info':
        return this.permissions.systemInfoRoleIds;
    }
  }

  private hasAnyRole(member: GuildMember, roleIds: string[]): boolean {
    return roleIds.some((roleId) => member.roles.cache.has(roleId));
  }
}
