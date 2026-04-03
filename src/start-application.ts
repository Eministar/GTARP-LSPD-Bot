import { Events } from 'discord.js';
import { buildAktenCommand } from './akten/akten-command.js';
import { AktenInteractionHandler } from './akten/akten-handler.js';
import { renderBootScreen } from './boot-screen.js';
import { registerGuildCommands } from './discord/command-registry.js';
import { InteractionRouter } from './discord/interaction-router.js';
import { applyConfiguredPresence } from './discord/presence.js';
import { buildSystemCommand } from './system/system-command.js';
import { SystemInteractionHandler } from './system/system-handler.js';
import { createApplicationContext } from './create-application-context.js';

export const startApplication = async (): Promise<void> => {
  const context = await createApplicationContext();
  const aktenHandler = new AktenInteractionHandler(context);
  const systemHandler = new SystemInteractionHandler(context);
  const interactionRouter = new InteractionRouter([aktenHandler, systemHandler]);
  const commands = [
    buildAktenCommand(context.appConfig).toJSON(),
    buildSystemCommand(context.permissionService.getRolePresets()).toJSON(),
  ];

  interactionRouter.register(context.client);

  context.client.once(Events.ClientReady, async (readyClient) => {
    applyConfiguredPresence(readyClient, context.appConfig.bot);

    await context.logService.logSystem(
      'Bot gestartet',
      `${context.appConfig.branding.name} ist online als ${readyClient.user.tag}`,
    );
  });

  await registerGuildCommands(context.runtimeSecrets, commands);

  const storageHealth = await context.store.getHealth();
  await context.dashboardServer.start();

  console.log(
    renderBootScreen({
      appConfig: context.appConfig,
      runtimeSecrets: context.runtimeSecrets,
      version: context.version,
      storageHealth,
    }),
  );

  await context.client.login(context.runtimeSecrets.token);
};
