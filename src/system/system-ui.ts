import { EmbedBuilder } from 'discord.js';
import {
  buildEmbedFrame,
  clipText,
  codeText,
  infoLine,
  joinBlocks,
  quoteText,
  sectionBlock,
} from '../embed-style.js';
import type {
  AppConfig,
  CaseTypeDefinition,
  OverviewStats,
  RolePresetDefinition,
  StorageHealth,
} from '../types.js';

const getCaseEmoji = (caseType?: Pick<CaseTypeDefinition, 'emoji'>): string => caseType?.emoji?.trim() || '📁';

const getPresetEmoji = (preset: Pick<RolePresetDefinition, 'emoji'>): string => preset.emoji?.trim() || '🛡️';

export const buildSystemInfoEmbed = (input: {
  appConfig: AppConfig;
  version: string;
  storageHealth: StorageHealth;
  overview: OverviewStats;
  caseTypes: CaseTypeDefinition[];
}): EmbedBuilder => {
  const caseTypeMap = new Map(input.caseTypes.map((caseType) => [caseType.id, caseType]));
  const distribution =
    input.overview.countsByCaseType.length > 0
      ? input.overview.countsByCaseType
          .map(({ caseTypeId, count }) => {
            const caseType = caseTypeMap.get(caseTypeId);
            return `> ${getCaseEmoji(caseType)} ${caseType?.label ?? caseTypeId}: ${codeText(String(count))}`;
          })
          .join('\n')
      : quoteText('Noch keine Akten gespeichert.');
  const latestRecord = input.overview.latestRecord
    ? (() => {
        const caseType = caseTypeMap.get(input.overview.latestRecord.caseTypeId);
        return [
          `> ${getCaseEmoji(caseType)} **${input.appConfig.terminology.recordIdLabel}:** ${codeText(input.overview.latestRecord.id)}`,
          `> 👤 **${input.appConfig.terminology.suspectIdPrefix}:** ${clipText(input.overview.latestRecord.subject, 160)}`,
        ].join('\n');
      })()
    : quoteText('Noch keine Akte vorhanden.');

  return buildEmbedFrame({
    branding: input.appConfig.branding,
    color: input.appConfig.branding.accentColor,
    title: '🛠️ AktenHelper Systemübersicht',
    description: joinBlocks(
      quoteText('Aktueller Status, Speicher-Auslastung und Akten-Statistik.'),
      sectionBlock(
        '📊 Basis-Daten',
        [
          infoLine('📌 Bot-Version', codeText(input.version)),
          infoLine('🗄️ Speicher-Engine', `${codeText(input.storageHealth.driver)} [${input.storageHealth.ok ? '🟢 ONLINE' : '🔴 FEHLER'}]`),
          infoLine('📚 Akten gesamt', codeText(`${input.overview.totalRecords} Einträge`)),
        ].join('\n'),
      ),
    ),
    footerTag: 'Systemstatus',
    timestamp: true,
  }).addFields(
    {
      name: '🗂️ Verteilung',
      value: clipText(distribution, 1024),
      inline: false,
    },
    {
      name: '🕒 Letzte Akte',
      value: clipText(latestRecord, 1024),
      inline: false,
    },
  );
};

export const buildRolePresetEmbed = (
  appConfig: AppConfig,
  preset: RolePresetDefinition,
  action: 'vergeben' | 'entfernt',
  targetLabel: string,
): EmbedBuilder => {
  const actionLabel = action === 'vergeben' ? 'vergeben' : 'entfernt';
  const actionEmoji = action === 'vergeben' ? '✅' : '🧹';

  return buildEmbedFrame({
    branding: appConfig.branding,
    color: action === 'vergeben' ? appConfig.branding.successColor : appConfig.branding.warningColor,
    title: `${actionEmoji} Rollenpaket ${actionLabel}`,
    description: joinBlocks(
      quoteText(`**${getPresetEmoji(preset)} ${preset.label}** wurde für ${targetLabel} ${actionLabel}.`),
      sectionBlock(
        'Überblick',
        [
          infoLine('Paket', `${getPresetEmoji(preset)} ${codeText(preset.label)}`),
          infoLine('Beschreibung', clipText(preset.description, 180)),
          infoLine('Rollen', codeText(String(preset.roleIds.length))),
        ].join('\n'),
      ),
    ),
    footerTag: 'Rollenverwaltung',
  }).addFields({
    name: '🎚️ Enthaltene Rollen',
    value: preset.roleIds.length > 0 ? preset.roleIds.map((roleId) => `<@&${roleId}>`).join(', ') : quoteText('Keine Rollen hinterlegt.'),
    inline: false,
  });
};
