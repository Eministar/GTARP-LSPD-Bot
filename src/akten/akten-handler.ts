import type {
  ButtonInteraction,
  ChatInputCommandInteraction,
  ModalSubmitInteraction,
  SendableChannels,
  StringSelectMenuInteraction,
} from 'discord.js';
import type { ApplicationContext } from '../application-context.js';
import {
  EPHEMERAL_FLAGS,
  buildActorFromModal,
  isSendableChannel,
  sendError,
  type CommandLaunchInteraction,
} from '../discord/helpers.js';
import type { DiscordInteractionHandler } from '../discord/interaction-types.js';
import {
  buildCaseEmbed,
  buildCompletionEmbed,
  buildContinueComponents,
  buildContinueEmbed,
  buildPanelComponents,
  buildPanelEmbed,
  buildPanelSentEmbed,
  buildSearchEmbed,
  buildSearchSelect,
  createCaseModal,
} from './akten-ui.js';

export class AktenInteractionHandler implements DiscordInteractionHandler {
  public constructor(private readonly context: ApplicationContext) {}

  public async handleChatInputCommand(interaction: ChatInputCommandInteraction): Promise<boolean> {
    if (interaction.commandName !== 'akten') {
      return false;
    }

    const subcommand = interaction.options.getSubcommand();

    switch (subcommand) {
      case 'panel': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'manage_panels'))) {
          return true;
        }

        const panelId = interaction.options.getString('panel', true);
        const panel = this.context.aktenService.requirePanel(panelId);
        const caseTypes = this.context.aktenService.getCaseTypesForPanel(panel.id);
        const channel = interaction.channel;

        if (!isSendableChannel(channel)) {
          throw new Error('Panels können nur in sendbaren Textkanälen gesendet werden.');
        }

        await channel.send({
          embeds: [buildPanelEmbed(panel, caseTypes, this.context.appConfig)],
          components: buildPanelComponents(panel, caseTypes),
        });
        await interaction.reply({
          embeds: [buildPanelSentEmbed(panel, caseTypes, this.context.appConfig, `<#${channel.id}>`)],
          flags: EPHEMERAL_FLAGS,
        });
        return true;
      }
      case 'erstellen': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'create_case'))) {
          return true;
        }

        await this.startWizard(interaction, interaction.options.getString('aktenart', true));
        return true;
      }
      case 'suche': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'view_history'))) {
          return true;
        }

        const query = interaction.options.getString('name', true);
        const records = await this.context.aktenService.search(query);
        await this.replyWithRecords(
          interaction,
          `Akten-Suche: ${query}`,
          'Wähle bei Treffern unten eine Akte aus, um sie im Detail zu öffnen.',
          records,
        );
        return true;
      }
      case 'liste': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'view_history'))) {
          return true;
        }

        const caseTypeId = interaction.options.getString('aktenart') ?? undefined;
        const subject = interaction.options.getString('person') ?? undefined;
        const records = await this.context.aktenService.listRecent(this.context.appConfig.behavior.searchResultLimit, {
          ...(caseTypeId ? { caseTypeId } : {}),
          ...(subject ? { subject } : {}),
        });
        const subtitleParts = [
          caseTypeId ? `Aktenart: ${this.context.aktenService.requireCaseType(caseTypeId).label}` : undefined,
          subject ? `Person: ${subject}` : undefined,
        ].filter(Boolean);

        await this.replyWithRecords(
          interaction,
          'Akten-Übersicht',
          subtitleParts.length > 0 ? subtitleParts.join(' | ') : 'Neueste Akten im System',
          records,
        );
        return true;
      }
      case 'details': {
        if (!(await this.context.permissionGuard.ensure(interaction, 'view_history'))) {
          return true;
        }

        await this.replyWithRecordDetails(interaction, interaction.options.getString('akten-id', true));
        return true;
      }
      default: {
        await sendError(interaction, 'Dieser Aktenbefehl ist derzeit nicht verfügbar.');
        return true;
      }
    }
  }

  public async handleButton(interaction: ButtonInteraction): Promise<boolean> {
    const [scope, action, valueA, valueB] = interaction.customId.split('|');

    if (scope !== 'akten') {
      return false;
    }

    if (action === 'panel') {
      if (!(await this.context.permissionGuard.ensure(interaction, 'create_case'))) {
        return true;
      }

      if (!valueA || !valueB) {
        await sendError(interaction, 'Dieses Panel ist unvollständig konfiguriert.');
        return true;
      }

      await this.startWizard(interaction, valueB, valueA);
      return true;
    }

    if (action === 'continue') {
      if (!(await this.context.permissionGuard.ensure(interaction, 'create_case'))) {
        return true;
      }

      if (!valueA || valueB === undefined) {
        await sendError(interaction, 'Die Fortsetzung dieser Akte ist ungültig.');
        return true;
      }

      const session = this.context.sessionStore.get(valueA, interaction.user.id);

      if (!session) {
        await sendError(interaction, 'Diese Eingabesitzung ist abgelaufen. Starte die Akte bitte neu.');
        return true;
      }

      const pageIndex = Number(valueB);
      const pages = this.context.aktenService.getFieldPages(session.caseTypeId);
      const pageFields = pages[pageIndex];

      if (!Number.isInteger(pageIndex) || !pageFields) {
        await sendError(interaction, 'Der nächste Eingabeschritt konnte nicht gefunden werden.');
        return true;
      }

      const caseType = this.context.aktenService.requireCaseType(session.caseTypeId);
      const modal = createCaseModal(caseType, session.id, pageIndex, pages.length, pageFields, session.values);

      await interaction.showModal(modal);
      return true;
    }

    return false;
  }

  public async handleStringSelectMenu(interaction: StringSelectMenuInteraction): Promise<boolean> {
    const [scope, action, panelId] = interaction.customId.split('|');

    if (scope !== 'akten') {
      return false;
    }

    if (action === 'panel-select') {
      if (!(await this.context.permissionGuard.ensure(interaction, 'create_case'))) {
        return true;
      }

      const caseTypeId = interaction.values[0];

      if (!panelId || !caseTypeId) {
        await sendError(interaction, 'Die Auswahl aus diesem Panel ist ungültig.');
        return true;
      }

      await this.startWizard(interaction, caseTypeId, panelId);
      return true;
    }

    if (action === 'search-select') {
      if (!(await this.context.permissionGuard.ensure(interaction, 'view_history'))) {
        return true;
      }

      const recordId = interaction.values[0];

      if (!recordId) {
        await sendError(interaction, 'Es wurde keine Akte ausgewählt.');
        return true;
      }

      await this.replyWithRecordDetails(interaction, recordId);
      return true;
    }

    return false;
  }

  public async handleModalSubmit(interaction: ModalSubmitInteraction): Promise<boolean> {
    const [scope, action, sessionId, pageIndexRaw] = interaction.customId.split('|');

    if (scope !== 'akten' || action !== 'modal') {
      return false;
    }

    if (!sessionId || pageIndexRaw === undefined) {
      await sendError(interaction, 'Die übermittelte Akte ist ungültig.');
      return true;
    }

    const session = this.context.sessionStore.get(sessionId, interaction.user.id);

    if (!session) {
      await sendError(interaction, 'Diese Eingabesitzung ist abgelaufen. Starte die Akte bitte neu.');
      return true;
    }

    const pageIndex = Number(pageIndexRaw);
    const pages = this.context.aktenService.getFieldPages(session.caseTypeId);
    const pageFields = pages[pageIndex];

    if (!Number.isInteger(pageIndex) || !pageFields) {
      await sendError(interaction, 'Der Eingabeschritt konnte nicht verarbeitet werden.');
      return true;
    }

    const submittedValues = Object.fromEntries(
      pageFields.map((field) => [field.id, interaction.fields.getTextInputValue(field.id)]),
    );
    const mergedSession = this.context.sessionStore.merge(sessionId, interaction.user.id, submittedValues);

    if (!mergedSession) {
      await sendError(interaction, 'Die Akte konnte nicht zusammengeführt werden.');
      return true;
    }

    const nextPage = pageIndex + 1;
    const caseType = this.context.aktenService.requireCaseType(mergedSession.caseTypeId);

    if (nextPage < pages.length) {
      await interaction.reply({
        embeds: [buildContinueEmbed(caseType, nextPage, pages.length, this.context.appConfig)],
        components: [buildContinueComponents(sessionId, nextPage)],
        flags: EPHEMERAL_FLAGS,
      });
      return true;
    }

    const completedSession = this.context.sessionStore.consume(sessionId, interaction.user.id);

    if (!completedSession) {
      await sendError(interaction, 'Die Akte konnte nicht abgeschlossen werden.');
      return true;
    }

    const { record, historyCount } = await this.context.aktenService.createRecord({
      caseTypeId: completedSession.caseTypeId,
      ...(completedSession.panelId ? { panelId: completedSession.panelId } : {}),
      values: completedSession.values,
      actor: buildActorFromModal(interaction),
    });
    const publishTargets = await this.resolvePublishTargets(interaction, completedSession.panelId);
    const detailEmbed = buildCaseEmbed(record, caseType, this.context.appConfig, historyCount);

    for (const target of publishTargets) {
      await target.send({
        embeds: [detailEmbed],
      });
    }

    await this.context.logService.logCaseCreated(record, caseType, historyCount);

    const targetText =
      publishTargets.length > 0
        ? `Veröffentlicht in ${publishTargets.map((target) => `<#${target.id}>`).join(', ')}`
        : 'Kein Zielkanal gefunden, die Akte wurde aber sicher gespeichert';

    await interaction.reply({
      embeds: [buildCompletionEmbed(record, caseType, this.context.appConfig, historyCount, targetText)],
      flags: EPHEMERAL_FLAGS,
    });
    return true;
  }

  private async startWizard(
    interaction: CommandLaunchInteraction,
    caseTypeId: string,
    panelId?: string,
  ): Promise<void> {
    const caseType = this.context.aktenService.requireCaseType(caseTypeId);
    const pages = this.context.aktenService.getFieldPages(caseTypeId);

    if (pages.length === 0 || !pages[0]) {
      throw new Error(`Keine Felder für Aktenart ${caseType.label} konfiguriert.`);
    }

    const session = this.context.sessionStore.start(interaction.user.id, caseTypeId, pages.length, panelId);
    const modal = createCaseModal(caseType, session.id, 0, pages.length, pages[0], session.values);

    await interaction.showModal(modal);
  }

  private async replyWithRecords(
    interaction: ChatInputCommandInteraction,
    title: string,
    subtitle: string,
    records?: Awaited<ReturnType<ApplicationContext['aktenService']['listRecent']>>,
  ): Promise<void> {
    const resolvedRecords = records ?? (await this.context.aktenService.listRecent());
    const selectRow = buildSearchSelect(resolvedRecords, this.context.appConfig.caseTypes, this.context.appConfig);

    await interaction.reply({
      embeds: [buildSearchEmbed(title, subtitle, resolvedRecords, this.context.appConfig.caseTypes, this.context.appConfig)],
      components: selectRow ? [selectRow] : [],
      flags: EPHEMERAL_FLAGS,
    });
  }

  private async replyWithRecordDetails(
    interaction: ChatInputCommandInteraction | StringSelectMenuInteraction,
    recordId: string,
  ): Promise<void> {
    const record = await this.context.aktenService.getRecord(recordId);

    if (!record) {
      await sendError(interaction, 'Die angeforderte Akte wurde nicht gefunden.');
      return;
    }

    const caseType = this.context.aktenService.requireCaseType(record.caseTypeId);
    const historyCount = (await this.context.aktenService.getHistoryBySubject(record.subject, record.id)).length;

    if (interaction.isStringSelectMenu()) {
      await interaction.update({
        embeds: [buildCaseEmbed(record, caseType, this.context.appConfig, historyCount)],
        components: [],
      });
      return;
    }

    await interaction.reply({
      embeds: [buildCaseEmbed(record, caseType, this.context.appConfig, historyCount)],
      flags: EPHEMERAL_FLAGS,
    });
  }

  private async resolvePublishTargets(
    interaction: ModalSubmitInteraction,
    panelId?: string,
  ): Promise<SendableChannels[]> {
    const targets: SendableChannels[] = [];
    const seen = new Set<string>();
    const panel = panelId ? this.context.aktenService.getPanel(panelId) : undefined;
    const publishMode = panel?.publishMode ?? this.context.appConfig.defaultPublishMode;

    const pushChannel = (channel: unknown): void => {
      if (!isSendableChannel(channel) || seen.has(channel.id)) {
        return;
      }

      seen.add(channel.id);
      targets.push(channel);
    };

    if (publishMode === 'same_channel' || publishMode === 'both') {
      pushChannel(interaction.channel);
    }

    if (
      (publishMode === 'log_channel' || publishMode === 'both') &&
      this.context.appConfig.logging.caseLogChannelId &&
      interaction.guild
    ) {
      const fetchedChannel = await interaction.guild.channels
        .fetch(this.context.appConfig.logging.caseLogChannelId)
        .catch(() => null);
      pushChannel(fetchedChannel);
    }

    return targets;
  }
}
