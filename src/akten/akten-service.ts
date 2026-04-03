import { buildSearchText, generateTvId, normalizeText } from '../text.js';
import type {
  ActorInfo,
  AkteFieldDefinition,
  CaseRecord,
  CaseTypeDefinition,
  OverviewStats,
  PanelDefinition,
} from '../types.js';
import type { AktenStore } from '../storage/store.js';

const chunk = <Item>(items: Item[], size: number): Item[][] => {
  const result: Item[][] = [];

  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }

  return result;
};

const sanitizeValue = (value: string | undefined): string => {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : '/';
};

export class AktenService {
  private readonly caseTypeMap: Map<string, CaseTypeDefinition>;
  private readonly panelMap: Map<string, PanelDefinition>;

  public constructor(
    private readonly store: AktenStore,
    caseTypes: CaseTypeDefinition[],
    panels: PanelDefinition[],
    private readonly modalPageSize: number,
    private readonly defaultSearchLimit: number,
    private readonly suspectIdPrefix: string,
  ) {
    this.caseTypeMap = new Map(caseTypes.map((caseType) => [caseType.id, caseType]));
    this.panelMap = new Map(panels.map((panel) => [panel.id, panel]));
  }

  public listCaseTypes(): CaseTypeDefinition[] {
    return [...this.caseTypeMap.values()];
  }

  public listPanels(): PanelDefinition[] {
    return [...this.panelMap.values()];
  }

  public requireCaseType(caseTypeId: string): CaseTypeDefinition {
    const caseType = this.caseTypeMap.get(caseTypeId);

    if (!caseType) {
      throw new Error(`Unbekannte Aktenart: ${caseTypeId}`);
    }

    return caseType;
  }

  public requirePanel(panelId: string): PanelDefinition {
    const panel = this.panelMap.get(panelId);

    if (!panel) {
      throw new Error(`Unbekanntes Panel: ${panelId}`);
    }

    return panel;
  }

  public getPanel(panelId: string): PanelDefinition | undefined {
    return this.panelMap.get(panelId);
  }

  public getCaseTypesForPanel(panelId: string): CaseTypeDefinition[] {
    const panel = this.requirePanel(panelId);
    return panel.caseTypeIds.map((caseTypeId) => this.requireCaseType(caseTypeId));
  }

  public getFieldPages(caseTypeId: string): AkteFieldDefinition[][] {
    const caseType = this.requireCaseType(caseTypeId);
    return chunk(caseType.fields, this.modalPageSize);
  }

  public async listRecent(
    limit = this.defaultSearchLimit,
    filters?: {
      caseTypeId?: string;
      subject?: string;
    },
  ): Promise<CaseRecord[]> {
    const normalizedSubject = filters?.subject ? normalizeText(filters.subject) : undefined;

    return (await this.store.listRecords())
      .filter((record) => !filters?.caseTypeId || record.caseTypeId === filters.caseTypeId)
      .filter((record) => !normalizedSubject || normalizeText(record.subject).includes(normalizedSubject))
      .slice(0, limit);
  }

  public async search(query: string, limit = this.defaultSearchLimit): Promise<CaseRecord[]> {
    const normalizedQuery = normalizeText(query);

    if (!normalizedQuery) {
      return this.listRecent(limit);
    }

    return (await this.store.listRecords())
      .filter((record) => record.searchText.includes(normalizedQuery))
      .slice(0, limit);
  }

  public async getRecord(recordId: string): Promise<CaseRecord | undefined> {
    return this.store.getRecord(recordId);
  }

  public async getHistoryBySubject(subject: string, excludeRecordId?: string): Promise<CaseRecord[]> {
    const normalizedSubject = normalizeText(subject);

    return (await this.store.listRecords())
      .filter((record) => normalizeText(record.subject) === normalizedSubject)
      .filter((record) => !excludeRecordId || record.id !== excludeRecordId);
  }

  public async getOverview(): Promise<OverviewStats> {
    const records = await this.store.listRecords();
    const counts = new Map<string, number>();

    for (const record of records) {
      counts.set(record.caseTypeId, (counts.get(record.caseTypeId) ?? 0) + 1);
    }

    return {
      totalRecords: records.length,
      countsByCaseType: [...counts.entries()].map(([caseTypeId, count]) => ({
        caseTypeId,
        count,
      })),
      ...(records[0] ? { latestRecord: records[0] } : {}),
    };
  }

  public async createRecord(input: {
    caseTypeId: string;
    panelId?: string;
    values: Record<string, string>;
    actor: ActorInfo;
  }): Promise<{
    record: CaseRecord;
    historyCount: number;
    caseType: CaseTypeDefinition;
  }> {
    const caseType = this.requireCaseType(input.caseTypeId);
    const cleanedValues = Object.fromEntries(
      caseType.fields.map((definition) => [definition.id, sanitizeValue(input.values[definition.id])]),
    );
    const subject = cleanedValues[caseType.subjectFieldId] ?? 'Unbekannt';

    const record = await this.store.insert({
      caseTypeId: caseType.id,
      ...(input.panelId ? { panelId: input.panelId } : {}),
      subject,
      createdAt: new Date().toISOString(),
      createdBy: input.actor,
      values: cleanedValues,
      searchText: buildSearchText(
        caseType.label,
        subject,
        generateTvId(subject, this.suspectIdPrefix),
        input.actor.displayName,
        input.actor.tag,
        ...Object.values(cleanedValues),
      ),
    });

    return {
      record,
      historyCount: (await this.getHistoryBySubject(subject, record.id)).length,
      caseType,
    };
  }
}
