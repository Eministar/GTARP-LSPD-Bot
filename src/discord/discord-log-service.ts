import { type Client, type SendableChannels } from 'discord.js';
import { buildEmbedFrame, codeText, infoLine, joinBlocks, quoteText, sectionBlock } from '../embed-style.js';
import type { BrandingDefinition, CaseRecord, CaseTypeDefinition, LoggingConfig } from '../types.js';

const isSendableChannel = (channel: unknown): channel is SendableChannels =>
  Boolean(
    channel &&
      typeof channel === 'object' &&
      'send' in channel &&
      'isSendable' in channel &&
      typeof channel.isSendable === 'function' &&
      channel.isSendable(),
  );

export class DiscordLogService {
  public constructor(
    private readonly client: Client,
    private readonly config: LoggingConfig,
    private readonly branding: BrandingDefinition,
  ) {}

  public async logCaseCreated(record: CaseRecord, caseType: CaseTypeDefinition, historyCount: number): Promise<void> {
    const channelId = this.config.caseLogChannelId;

    if (!channelId) {
      return;
    }

    await this.send(
      channelId,
      buildEmbedFrame({
        branding: this.branding,
        color: this.branding.successColor,
        title: '✅ Neue Akte erfolgreich erstellt',
        description: joinBlocks(
          quoteText(`${caseType.emoji ?? '📁'} **${caseType.label}** wurde soeben in das System aufgenommen.`),
          sectionBlock(
            '📋 Akten-Details',
            [
              infoLine('🆔 ID', codeText(record.id)),
              infoLine('👤 Betroffene Person', record.subject),
              infoLine('📚 Vorakten', `${codeText(String(historyCount))} ${historyCount > 0 ? '⚠️' : '✓'}`),
            ].join('\n'),
          ),
        ),
        footerTag: 'Aktenlog',
        timestamp: true,
      }),
    );
  }

  public async logRoleChange(input: {
    action: 'vergeben' | 'entfernt';
    actorTag: string;
    targetTag: string;
    presetLabel: string;
  }): Promise<void> {
    const channelId = this.config.auditLogChannelId;

    if (!channelId) {
      return;
    }

    await this.send(
      channelId,
      buildEmbedFrame({
        branding: this.branding,
        color: input.action === 'vergeben' ? this.branding.successColor : this.branding.warningColor,
        title: input.action === 'vergeben' ? '🛡️ Rollenpaket zugewiesen' : '🧹 Rollenpaket entfernt',
        description: joinBlocks(
          quoteText(`**${input.presetLabel}** wurde ${input.targetTag} soeben ${input.action}.`),
          sectionBlock('👤 Ausführende Person', codeText(input.actorTag)),
        ),
        footerTag: 'Auditlog • Rollenverwaltung',
        timestamp: true,
      }),
    );
  }

  public async logPermissionDenied(input: {
    userTag: string;
    actionLabel: string;
    channelName?: string;
  }): Promise<void> {
    const channelId = this.config.permissionLogChannelId;

    if (!channelId) {
      return;
    }

    await this.send(
      channelId,
      buildEmbedFrame({
        branding: this.branding,
        color: this.branding.warningColor,
        title: '🚫 Berechtigung verweigert',
        description: joinBlocks(
          quoteText(`${input.userTag} versuchte **${input.actionLabel}** auszuführen, hat aber nicht die erforderlichen Rechte.`),
          sectionBlock('📍 Kontext', infoLine('Kanal', codeText(input.channelName ?? 'Unbekannt'))),
        ),
        footerTag: 'Sicherheitsprotokoll • Rechte',
        timestamp: true,
      }),
    );
  }

  public async logSystem(title: string, description: string): Promise<void> {
    const channelId = this.config.systemLogChannelId;

    if (!channelId) {
      return;
    }

    await this.send(
      channelId,
      buildEmbedFrame({
        branding: this.branding,
        color: this.branding.accentColor,
        title: `ℹ️ ${title}`,
        description: quoteText(description),
        footerTag: 'Systemlog • Betrieb',
        timestamp: true,
      }),
    );
  }

  private async send(channelId: string, embed: ReturnType<typeof buildEmbedFrame>): Promise<void> {
    try {
      const channel = await this.client.channels.fetch(channelId);

      if (!isSendableChannel(channel)) {
        return;
      }

      await channel.send({
        embeds: [embed],
      });
    } catch (error) {
      console.error('Log-Kanal konnte nicht erreicht werden:', error);
    }
  }
}
