export type PanelMode = 'buttons' | 'select';
export type PublishMode = 'same_channel' | 'log_channel' | 'both';
export type FieldInputStyle = 'short' | 'paragraph';
export type StorageDriver = 'json' | 'mysql';
export type BotActivityType = 'playing' | 'watching' | 'listening' | 'competing';
export type BotStatus = 'online' | 'idle' | 'dnd';
export type PermissionAction =
  | 'create_case'
  | 'view_history'
  | 'manage_panels'
  | 'manage_roles'
  | 'view_system_info';

export interface AkteFieldDefinition {
  id: string;
  label: string;
  placeholder: string;
  required: boolean;
  style: FieldInputStyle;
  summary?: boolean;
}

export interface CaseTypeDefinition {
  id: string;
  emoji?: string;
  label: string;
  description: string;
  accentColor: number;
  subjectFieldId: string;
  successNote: string;
  fields: AkteFieldDefinition[];
}

export interface PanelDefinition {
  id: string;
  emoji?: string;
  label: string;
  description: string;
  embedTitle: string;
  embedDescription: string;
  mode: PanelMode;
  caseTypeIds: string[];
  accentColor: number;
  publishMode: PublishMode;
}

export interface BrandingDefinition {
  name: string;
  footerText: string;
  accentColor: number;
  successColor: number;
  warningColor: number;
}

export interface BotPresenceConfig {
  activityType: BotActivityType;
  activityText: string;
  status: BotStatus;
}

export interface DashboardAppearanceConfig {
  title: string;
  subtitle: string;
}

export interface DashboardAuthConfig {
  sessionSecret: string;
  discord: {
    redirectPath: string;
    scopes: string[];
    accessRoleIds: string[];
    recordAccessRoleIds: string[];
    settingsAccessRoleIds: string[];
  };
}

export interface DashboardConfig {
  enabled: boolean;
  host: string;
  port: number;
  devPort: number;
  publicUrl: string;
  appUrl: string;
  allowConfigEdit: boolean;
  appearance: DashboardAppearanceConfig;
  auth: DashboardAuthConfig;
}

export interface MySqlStorageConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
}

export interface StorageConfig {
  driver: StorageDriver;
  jsonFile: string;
  mysql?: MySqlStorageConfig;
}

export interface LoggingConfig {
  caseLogChannelId?: string;
  auditLogChannelId?: string;
  permissionLogChannelId?: string;
  systemLogChannelId?: string;
}

export interface PermissionConfig {
  createCaseRoleIds: string[];
  viewHistoryRoleIds: string[];
  managePanelRoleIds: string[];
  manageRoleRoleIds: string[];
  systemInfoRoleIds: string[];
  adminRoleIds: string[];
}

export interface RolePresetDefinition {
  id: string;
  emoji?: string;
  label: string;
  description: string;
  roleIds: string[];
}

export interface BehaviorConfig {
  modalPageSize: number;
  searchResultLimit: number;
}

export interface ActorInfo {
  id: string;
  tag: string;
  displayName: string;
}

export interface CaseRecord {
  id: string;
  caseTypeId: string;
  panelId?: string;
  subject: string;
  createdAt: string;
  createdBy: ActorInfo;
  values: Record<string, string>;
  searchText: string;
}

export interface WizardSession {
  id: string;
  userId: string;
  caseTypeId: string;
  panelId?: string;
  pageCount: number;
  values: Record<string, string>;
  createdAt: number;
}

export interface DatabaseState {
  version: number;
  lastCounter: number;
  records: CaseRecord[];
}

export interface RuntimeSecrets {
  token: string;
  clientId: string;
  clientSecret: string;
  guildId: string;
  configFile: string;
}

export interface TerminologyConfig {
  suspectIdPrefix: string;
  suspectLabel: string;
  creatorLabel: string;
  recordIdLabel: string;
  historyCountLabel: string;
  officerLabel: string;
  caseTypeLabel: string;
}

export interface AppConfig {
  branding: BrandingDefinition;
  terminology: TerminologyConfig;
  bot: BotPresenceConfig;
  dashboard: DashboardConfig;
  storage: StorageConfig;
  logging: LoggingConfig;
  permissions: PermissionConfig;
  rolePresets: RolePresetDefinition[];
  behavior: BehaviorConfig;
  defaultPublishMode: PublishMode;
  caseTypes: CaseTypeDefinition[];
  panels: PanelDefinition[];
}

export interface OverviewStats {
  totalRecords: number;
  countsByCaseType: Array<{
    caseTypeId: string;
    count: number;
  }>;
  latestRecord?: CaseRecord;
}

export interface StorageHealth {
  driver: StorageDriver;
  ok: boolean;
  detail: string;
}
