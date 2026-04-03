export type DashboardView = 'overview' | 'records' | 'subjects' | 'settings';
export type StatusTone = 'neutral' | 'success' | 'error';

export type SessionPayload = {
  authenticated: boolean;
  title: string;
  loginUrl: string;
  user?: {
    id: string;
    username: string;
    globalName?: string;
    avatarUrl?: string;
    roleIds: string[];
  };
  permissions?: {
    canViewRecords: boolean;
    canEditSettings: boolean;
  };
};

export type ActorInfo = {
  id: string;
  tag: string;
  displayName: string;
};

export type TerminologyConfig = {
  suspectIdPrefix: string;
  suspectLabel: string;
  creatorLabel: string;
  recordIdLabel: string;
  historyCountLabel: string;
  officerLabel: string;
  caseTypeLabel: string;
};

export type CaseFieldDefinition = {
  id: string;
  label: string;
};

export type CaseTypeDefinition = {
  id: string;
  emoji?: string;
  label: string;
  description: string;
  fields: CaseFieldDefinition[];
};

export type PanelDefinition = {
  id: string;
  emoji?: string;
  label: string;
  description: string;
  mode: 'buttons' | 'select';
  caseTypeIds: string[];
  publishMode: 'same_channel' | 'log_channel' | 'both';
};

export type RecordPreview = {
  id: string;
  subject: string;
  subjectId: string;
  caseTypeId: string;
  caseTypeLabel: string;
  caseTypeEmoji: string;
  createdAt: string;
  createdBy: ActorInfo;
};

export type CaseRecord = {
  id: string;
  subject: string;
  createdAt: string;
  createdBy: ActorInfo;
  caseTypeId: string;
  values: Record<string, string>;
};

export type RecordDetailPayload = {
  record: CaseRecord;
  caseType?: CaseTypeDefinition;
  history: RecordPreview[];
};

export type SubjectOverview = {
  subject: string;
  subjectId: string;
  recordCount: number;
  lastRecordAt: string;
  caseTypeIds: string[];
};

export type SubjectHistoryPayload = {
  subject: string;
  subjectId: string;
  history: RecordPreview[];
};

export type BootstrapPayload = {
  title: string;
  subtitle: string;
  version: string;
  terminology: TerminologyConfig;
  stats: {
    totalRecords: number;
    totalSubjects: number;
    caseTypeCounts: Array<{
      caseTypeId: string;
      caseTypeLabel: string;
      count: number;
    }>;
  };
  caseTypes: CaseTypeDefinition[];
  panels: PanelDefinition[];
  latestRecords: RecordPreview[];
};

export type SettingsPayload = {
  allowConfigEdit: boolean;
  restartRequired: boolean;
  settings: Record<string, unknown>;
};

export type ApiMessage = {
  message?: string;
};
