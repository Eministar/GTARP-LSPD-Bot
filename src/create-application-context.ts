import { Client, GatewayIntentBits } from 'discord.js';
import { loadAppConfig, loadRuntimeSecrets, readPackageVersion } from './config-loader.js';
import { PermissionGuard } from './discord/permission-guard.js';
import { DiscordLogService } from './discord/discord-log-service.js';
import { createAktenStore } from './storage/create-store.js';
import { AktenService } from './akten/akten-service.js';
import { WizardSessionStore } from './akten/session-store.js';
import { PermissionService } from './system/permission-service.js';
import type { ApplicationContext } from './application-context.js';

export const createApplicationContext = async (): Promise<ApplicationContext> => {
  const runtimeSecrets = loadRuntimeSecrets();
  const appConfig = loadAppConfig(runtimeSecrets.configFile);
  const version = readPackageVersion();
  const store = createAktenStore(appConfig.storage);

  await store.initialize();

  const aktenService = new AktenService(
    store,
    appConfig.caseTypes,
    appConfig.panels,
    appConfig.behavior.modalPageSize,
    appConfig.behavior.searchResultLimit,
  );
  const sessionStore = new WizardSessionStore();
  const permissionService = new PermissionService(appConfig.permissions, appConfig.rolePresets);
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  });
  const logService = new DiscordLogService(client, appConfig.logging, appConfig.branding);
  const permissionGuard = new PermissionGuard(permissionService, logService);

  return {
    runtimeSecrets,
    appConfig,
    version,
    client,
    store,
    aktenService,
    sessionStore,
    permissionService,
    permissionGuard,
    logService,
  };
};
