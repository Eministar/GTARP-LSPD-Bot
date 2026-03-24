import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import {
  buildEmbedFrame,
  chunkTextLines,
  clipText,
  codeText,
  infoLine,
  joinBlocks,
  quoteText,
  sectionBlock,
} from '../embed-style.js';
import type {
  AkteFieldDefinition,
  AppConfig,
  CaseRecord,
  CaseTypeDefinition,
  PanelDefinition,
  TerminologyConfig,
} from '../types.js';
import { generateTvId } from '../text.js';

type MessageRow = ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>;

const formatDateTime = (isoDate: string): string =>
  new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(isoDate));

const chunk = <Item>(items: Item[], size: number): Item[][] => {
  const result: Item[][] = [];

  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }

  return result;
};


const getCaseEmoji = (caseType: Pick<CaseTypeDefinition, 'emoji'>): string => caseType.emoji?.trim() || '📁';

const getPanelEmoji = (panel: Pick<PanelDefinition, 'emoji'>): string => panel.emoji?.trim() || '🧩';

const formatPanelMode = (mode: PanelDefinition['mode']): string =>
  mode === 'select' ? 'Dropdown-Auswahl' : 'Button-Panel';

const formatPublishMode = (mode: PanelDefinition['publishMode']): string => {
  switch (mode) {
    case 'same_channel':
      return 'Aktueller Kanal';
    case 'log_channel':
      return 'Akten-Logkanal';
    case 'both':
      return 'Kanal und Akten-Log';
  }
};

const formatShortValue = (value: string): string => codeText(clipText(value, 180));

const formatParagraphValue = (value: string): string => quoteText(clipText(value, 1024));

const buildCaseCard = (caseType: CaseTypeDefinition): string =>
  joinBlocks(`${getCaseEmoji(caseType)} ${codeText(caseType.label)}`, quoteText(caseType.description));

const buildRecordCard = (record: CaseRecord, appConfig: AppConfig, caseType?: CaseTypeDefinition): string =>
  joinBlocks(
    `${caseType ? getCaseEmoji(caseType) : '📁'} **Aktenzeichen:** ${codeText(record.id)}`,
    quoteText(`**TV:** ${record.subject} \n**TV-Nummer:** ${codeText(generateTvId(record.subject))}`),
    [
      infoLine('Aktenart', caseType ? `${getCaseEmoji(caseType)} ${codeText(caseType.label)}` : codeText(record.caseTypeId)),
      infoLine('Beamter', codeText(record.createdBy.displayName)),
      infoLine('Erfasst am', codeText(formatDateTime(record.createdAt))),
    ].join('\n'),
  );

const buildSummaryBlock = (record: CaseRecord, caseType: CaseTypeDefinition): string | undefined => {
  const lines = caseType.fields
    .filter((field) => field.summary)
    .slice(0, 6)
    .map((field) => {
      const value = clipText(record.values[field.id] ?? '/', 120);
      const formattedValue = field.style === 'paragraph' ? value : codeText(value);
      return `> **${field.label}:** ${formattedValue}`;
    });

  return lines.length > 0 ? sectionBlock('Kurzlage', lines.join('\n')) : undefined;
};

const buildShortFieldGroups = (record: CaseRecord, caseType: CaseTypeDefinition): Array<{
  name: string;
  value: string;
  inline: false;
}> =>
  chunkTextLines(
    caseType.fields
      .filter((field) => field.style === 'short')
      .map((field) => infoLine(field.label, formatShortValue(record.values[field.id] ?? '/'))),
  ).map((value, index) => ({
    name: index === 0 ? '🏷️ Eckdaten' : '🏷️ Weitere Eckdaten',
    value,
    inline: false,
  }));

const buildParagraphFields = (record: CaseRecord, caseType: CaseTypeDefinition): Array<{
  name: string;
  value: string;
  inline: false;
}> =>
  caseType.fields
    .filter((field) => field.style === 'paragraph')
    .map((field) => ({
      name: `📝 ${field.label}`,
      value: formatParagraphValue(record.values[field.id] ?? '/'),
      inline: false,
    }));

export const buildPanelEmbed = (
  panel: PanelDefinition,
  caseTypes: CaseTypeDefinition[],
  appConfig: AppConfig,
): EmbedBuilder =>
  buildEmbedFrame({
    branding: appConfig.branding,
    color: panel.accentColor,
    title: `${getPanelEmoji(panel)} ${panel.embedTitle}`,
    description: joinBlocks(
      quoteText(panel.embedDescription),
      sectionBlock('Aktenarten', caseTypes.map(buildCaseCard).join('\n\n')),
    ),
    footerTag: 'Panelbereit',
  });

export const buildPanelComponents = (panel: PanelDefinition, caseTypes: CaseTypeDefinition[]): MessageRow[] => {
  if (panel.mode === 'select') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`akten|panel-select|${panel.id}`)
      .setPlaceholder('🗂️ Aktenart auswählen')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(
        caseTypes.map((caseType) => ({
          label: clipText(`${getCaseEmoji(caseType)} ${caseType.label}`, 100),
          value: caseType.id,
          description: clipText(caseType.description, 100),
        })),
      );

    return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];
  }

  return chunk(caseTypes, 5).map((rowCaseTypes) =>
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      rowCaseTypes.map((caseType) => {
        const button = new ButtonBuilder()
          .setCustomId(`akten|panel|${panel.id}|${caseType.id}`)
          .setLabel(clipText(caseType.label, 80))
          .setStyle(ButtonStyle.Primary);

        if (caseType.emoji?.trim()) {
          button.setEmoji(caseType.emoji.trim());
        }

        return button;
      }),
    ),
  );
};

export const createCaseModal = (
  caseType: CaseTypeDefinition,
  sessionId: string,
  pageIndex: number,
  pageCount: number,
  pageFields: AkteFieldDefinition[],
  existingValues: Record<string, string>,
): ModalBuilder => {
  const modal = new ModalBuilder()
    .setCustomId(`akten|modal|${sessionId}|${pageIndex}`)
    .setTitle(clipText(`${getCaseEmoji(caseType)} ${caseType.label} • ${pageIndex + 1}/${pageCount}`, 45));

  const rows = pageFields.map((field) => {
    const input = new TextInputBuilder()
      .setCustomId(field.id)
      .setLabel(clipText(field.label, 45))
      .setPlaceholder(clipText(field.placeholder, 100))
      .setRequired(field.required)
      .setStyle(field.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short);

    const existingValue = existingValues[field.id];

    if (existingValue && existingValue !== '/') {
      input.setValue(clipText(existingValue, 4000));
    }

    return new ActionRowBuilder<TextInputBuilder>().addComponents(input);
  });

  modal.addComponents(rows);

  return modal;
};

export const buildContinueEmbed = (
  caseType: CaseTypeDefinition,
  nextPage: number,
  pageCount: number,
  appConfig: AppConfig,
): EmbedBuilder =>
  buildEmbedFrame({
    branding: appConfig.branding,
    color: appConfig.branding.warningColor,
    title: `📝 ${getCaseEmoji(caseType)} ${caseType.label} zwischengespeichert`,
    description: joinBlocks(
      quoteText('Deine bisherigen Angaben wurden sicher übernommen.'),
      sectionBlock(
        'Status',
        [
          infoLine('Akte', `${getCaseEmoji(caseType)} ${codeText(caseType.label)}`),
          infoLine('Fortschritt', codeText(`${nextPage}/${pageCount}`)),
        ].join('\n'),
      ),
    ),
    footerTag: 'Eingabe fortsetzen',
  });

export const buildContinueComponents = (
  sessionId: string,
  nextPage: number,
): ActionRowBuilder<ButtonBuilder> =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`akten|continue|${sessionId}|${nextPage}`)
      .setLabel('Weiter zur nächsten Eingabe')
      .setEmoji('➡️')
      .setStyle(ButtonStyle.Primary),
  );

export const buildCaseEmbed = (
  record: CaseRecord,
  caseType: CaseTypeDefinition,
  appConfig: AppConfig,
  historyCount?: number,
): EmbedBuilder =>
  buildEmbedFrame({
    branding: appConfig.branding,
    color: caseType.accentColor,
    title: `${getCaseEmoji(caseType)} ${caseType.label} • ${appConfig.terminology.recordIdLabel}: ${record.id}`,
    description: joinBlocks(quoteText(caseType.description), buildSummaryBlock(record, caseType)),
    footerTag: 'Offizielle LSPD Akte',
    timestamp: new Date(record.createdAt),
  }).addFields(
    {
      name: '📌 Akten-Übersicht',
      value: [
        infoLine(`🔖 ${appConfig.terminology.recordIdLabel}`, codeText(record.id)),
        infoLine(`📁 ${appConfig.terminology.caseTypeLabel}`, `${getCaseEmoji(caseType)} ${codeText(caseType.label)}`),
        infoLine('⏰ Erfasst am', codeText(formatDateTime(record.createdAt))),
        infoLine(`📚 ${appConfig.terminology.historyCountLabel}`, historyCount ? codeText(`${historyCount} Einträge`) : codeText('0 (Ersttäter)')),
      ].join('\n'),
      inline: false,
    },
    {
      name: '👥 Personen- & Beamten-Info',
      value: [
        infoLine(`👤 ${appConfig.terminology.suspectLabel}`, `**${clipText(record.subject, 100)}**`),
        infoLine(`🆔 ${appConfig.terminology.suspectIdPrefix}-Nummer`, codeText(generateTvId(record.subject, appConfig.terminology.suspectIdPrefix))),
        infoLine(`👮 ${appConfig.terminology.creatorLabel}`, clipText(`**${record.createdBy.displayName}** (${codeText(record.createdBy.tag)})`, 180)),
      ].join('\n'),
      inline: false,
    },
    ...buildShortFieldGroups(record, caseType),
    ...buildParagraphFields(record, caseType),
  );

export const buildCompletionEmbed = (
  record: CaseRecord,
  caseType: CaseTypeDefinition,
  appConfig: AppConfig,
  historyCount: number,
  publicationSummary: string,
): EmbedBuilder =>
  buildEmbedFrame({
    branding: appConfig.branding,
    color: appConfig.branding.successColor,
    title: `✅ Akte erfolgreich angelegt`,
    description: joinBlocks(
      quoteText(`Die Einsatzakte vom Typ **${caseType.label}** wurde sicher in der Datenbank gespeichert. ${caseType.successNote}`),
      sectionBlock(
        '📊 Register-Daten',
        [
          infoLine(`🔖 ${appConfig.terminology.recordIdLabel}`, codeText(record.id)),
          infoLine(`👤 ${appConfig.terminology.suspectLabel}`, clipText(`**${record.subject}**`, 180)),
          infoLine(`🆔 ${appConfig.terminology.suspectIdPrefix}-Nummer`, codeText(generateTvId(record.subject, appConfig.terminology.suspectIdPrefix))),
          infoLine(`📚 ${appConfig.terminology.historyCountLabel}`, historyCount ? codeText(`Achtung: ${historyCount} bekannte Vorakten!`) : codeText('Keine vorherigen Einträge gefunden.')),
        ].join('\n'),
      ),
    ),
    footerTag: 'System-Speicherung',
  }).addFields({
    name: '📡 Veröffentlichungs-Status',
    value: quoteText(clipText(publicationSummary, 1024)),
    inline: false,
  });

export const buildPanelSentEmbed = (
  panel: PanelDefinition,
  caseTypes: CaseTypeDefinition[],
  appConfig: AppConfig,
  targetLabel: string,
): EmbedBuilder =>
  buildEmbedFrame({
    branding: appConfig.branding,
    color: appConfig.branding.successColor,
    title: `📣 ${getPanelEmoji(panel)} Panel veröffentlicht`,
    description: joinBlocks(
      quoteText(`Das Panel **${panel.label}** wurde erfolgreich veröffentlicht.`),
      sectionBlock(
        'Status',
        [
          infoLine('Zielkanal', targetLabel),
          infoLine('Modus', codeText(formatPanelMode(panel.mode))),
          infoLine('Veröffentlichung', codeText(formatPublishMode(panel.publishMode))),
          infoLine('Aktenarten', codeText(String(caseTypes.length))),
        ].join('\n'),
      ),
    ),
    footerTag: 'Panel aktiv',
  });

export const buildSearchEmbed = (
  title: string,
  subtitle: string,
  records: CaseRecord[],
  caseTypes: CaseTypeDefinition[],
  appConfig: AppConfig,
): EmbedBuilder => {
  const caseTypeMap = new Map(caseTypes.map((caseType) => [caseType.id, caseType]));
  const resultBlock =
    records.length === 0
      ? `\`\`\`md\n# Keine Treffer\n- Prüfe die Schreibweise\n- Nutze Teilnamen oder ${appConfig.terminology.recordIdLabel}\n- Versuche einen breiteren Suchbegriff\n\`\`\``
      : records.map((record) => buildRecordCard(record, appConfig, caseTypeMap.get(record.caseTypeId))).join('\n\n');

  return buildEmbedFrame({
    branding: appConfig.branding,
    color: appConfig.branding.accentColor,
    title: `🔎 ${title}`,
    description: joinBlocks(
      sectionBlock('Filter', quoteText(clipText(subtitle, 1024))),
      sectionBlock(`Treffer ${codeText(String(records.length))}`, clipText(resultBlock, 4096)),
    ),
    footerTag: 'Suchansicht',
  });
};

export const buildSearchSelect = (
  records: CaseRecord[],
  caseTypes: CaseTypeDefinition[],
  appConfig: AppConfig,
): ActionRowBuilder<StringSelectMenuBuilder> | undefined => {
  if (records.length === 0) {
    return undefined;
  }

  const caseTypeMap = new Map(caseTypes.map((caseType) => [caseType.id, caseType]));
  const menu = new StringSelectMenuBuilder()
    .setCustomId('akten|search-select')
    .setPlaceholder('🔍 Akte öffnen')
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      records.map((record) => {
        const caseType = caseTypeMap.get(record.caseTypeId);
        const optionLabel = `${caseType ? getCaseEmoji(caseType) : '📁'} ${record.id} • ${record.subject}`;

        return {
          label: clipText(optionLabel, 100),
          value: record.id,
          description: clipText(
            `🆔 ${generateTvId(record.subject, appConfig.terminology.suspectIdPrefix)} • ${caseType?.label ?? record.caseTypeId} • ${formatDateTime(record.createdAt)}`,
            100,
          ),
        };
      }),
    );

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
};
