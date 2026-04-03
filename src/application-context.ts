import type { Client } from 'discord.js';
import type { AppConfig, RuntimeSecrets } from './types.js';
import { PermissionGuard } from './discord/permission-guard.js';
import type { AktenStore } from './storage/store.js';
import { DiscordLogService } from './discord/discord-log-service.js';
import { AktenService } from './akten/akten-service.js';
import { WizardSessionStore } from './akten/session-store.js';
import { PermissionService } from './system/permission-service.js';
import { DashboardServer } from './dashboard/dashboard-server.js';

export interface ApplicationContext {
  runtimeSecrets: RuntimeSecrets;
  appConfig: AppConfig;
  version: string;
  client: Client;
  store: AktenStore;
  aktenService: AktenService;
  sessionStore: WizardSessionStore;
  permissionService: PermissionService;
  permissionGuard: PermissionGuard;
  logService: DiscordLogService;
  dashboardServer: DashboardServer;
}
