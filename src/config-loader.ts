import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import type {
  AkteFieldDefinition,
  AppConfig,
  CaseTypeDefinition,
  PanelDefinition,
  RuntimeSecrets,
} from './types.js';

const getRequiredEnv = (name: string): string => {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Fehlende Umgebungsvariable: ${name}. Trage sie in deiner .env ein oder setze sie im System.`);
  }

  return value;
};

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const asString = (value: unknown, fallback = ''): string => {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  return fallback;
};

const asBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

const asNumber = (value: unknown, fallback: number): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
};

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .map((entry) => asString(entry).trim())
        .filter((entry) => entry.length > 0)
    : [];

const parseColor = (value: unknown, fallback: number): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  const text = asString(value).trim();

  if (!text) {
    return fallback;
  }

  const normalized = text.startsWith('#') ? text.slice(1) : text.startsWith('0x') ? text.slice(2) : text;
  const parsed = Number.parseInt(normalized, 16);

  return Number.isNaN(parsed) ? fallback : parsed;
};

const normalizeField = (value: unknown): AkteFieldDefinition => {
  const raw = asObject(value);
  const style = asString(raw.style, 'short') === 'paragraph' ? 'paragraph' : 'short';

  return {
    id: asString(raw.id),
    label: asString(raw.label),
    placeholder: asString(raw.placeholder),
    required: asBoolean(raw.required, true),
    style,
    ...(raw.summary !== undefined ? { summary: asBoolean(raw.summary, false) } : {}),
  };
};

const normalizeCaseType = (value: unknown): CaseTypeDefinition => {
  const raw = asObject(value);

  return {
    id: asString(raw.id),
    ...(asString(raw.emoji).trim() ? { emoji: asString(raw.emoji).trim() } : {}),
    label: asString(raw.label),
    description: asString(raw.description),
    accentColor: parseColor(raw.accentColor, 0x0f4c81),
    subjectFieldId: asString(raw.subjectFieldId),
    successNote: asString(raw.successNote),
    fields: Array.isArray(raw.fields) ? raw.fields.map(normalizeField) : [],
  };
};

const normalizePanel = (value: unknown): PanelDefinition => {
  const raw = asObject(value);
  const mode = asString(raw.mode, 'select') === 'buttons' ? 'buttons' : 'select';
  const publishModeRaw = asString(raw.publishMode, 'same_channel');
  const publishMode =
    publishModeRaw === 'both' || publishModeRaw === 'log_channel' ? publishModeRaw : 'same_channel';

  return {
    id: asString(raw.id),
    ...(asString(raw.emoji).trim() ? { emoji: asString(raw.emoji).trim() } : {}),
    label: asString(raw.label),
    description: asString(raw.description),
    embedTitle: asString(raw.embedTitle),
    embedDescription: asString(raw.embedDescription),
    mode,
    caseTypeIds: asStringArray(raw.caseTypeIds),
    accentColor: parseColor(raw.accentColor, 0x0f4c81),
    publishMode,
  };
};

export const getRuntimeConfigFile = (): string => process.env.CONFIG_FILE?.trim() || './config/config.yml';

export const loadRuntimeSecrets = (input?: {
  requireDashboardClientSecret?: boolean;
}): RuntimeSecrets => ({
  token: getRequiredEnv('DISCORD_TOKEN'),
  clientId: getRequiredEnv('DISCORD_CLIENT_ID'),
  clientSecret:
    input?.requireDashboardClientSecret === false
      ? process.env.DISCORD_CLIENT_SECRET?.trim() || ''
      : getRequiredEnv('DISCORD_CLIENT_SECRET'),
  guildId: getRequiredEnv('DISCORD_GUILD_ID'),
  configFile: getRuntimeConfigFile(),
});

export const loadAppConfig = (configFile: string): AppConfig => {
  const resolvedConfigFile = resolve(process.cwd(), configFile);

  if (!existsSync(resolvedConfigFile)) {
    throw new Error(`Konfigurationsdatei nicht gefunden: ${resolvedConfigFile}`);
  }

  const raw = asObject(parse(readFileSync(resolvedConfigFile, 'utf8')));
  const branding = asObject(raw.branding);
  const bot = asObject(raw.bot);
  const terminology = asObject(raw.terminology);
  const dashboard = asObject(raw.dashboard);
  const storage = asObject(raw.storage);
  const logging = asObject(raw.logging);
  const permissions = asObject(raw.permissions);
  const behavior = asObject(raw.behavior);
  const defaults = asObject(raw.defaults);

  return {
    branding: {
      name: asString(branding.name, 'LSPD AktenHelper'),
      footerText: asString(branding.footerText, 'LSPD AktenHelper • Discord Aktenbot'),
      accentColor: parseColor(branding.accentColor, 0x0f4c81),
      successColor: parseColor(branding.successColor, 0x15803d),
      warningColor: parseColor(branding.warningColor, 0xf59e0b),
    },
    terminology: {
      suspectIdPrefix: asString(terminology.suspectIdPrefix, 'TV'),
      suspectLabel: asString(terminology.suspectLabel, 'Tatverdächtige(r)'),
      creatorLabel: asString(terminology.creatorLabel, 'Ausführender Beamter'),
      recordIdLabel: asString(terminology.recordIdLabel, 'Aktenzeichen'),
      historyCountLabel: asString(terminology.historyCountLabel, 'Vorakten'),
      officerLabel: asString(terminology.officerLabel, 'Beamter'),
      caseTypeLabel: asString(terminology.caseTypeLabel, 'Aktenart'),
    },
    bot: {
      activityType: (() => {
        const activityType = asString(bot.activityType, 'watching');
        return activityType === 'playing' ||
          activityType === 'listening' ||
          activityType === 'competing' ||
          activityType === 'watching'
          ? activityType
          : 'watching';
      })(),
      activityText: asString(bot.activityText, 'LSPD Akten und Einsatzberichte'),
      status: (() => {
        const status = asString(bot.status, 'online');
        return status === 'idle' || status === 'dnd' || status === 'online' ? status : 'online';
      })(),
    },
    dashboard: {
      enabled: asBoolean(dashboard.enabled, true),
      host: asString(dashboard.host, '127.0.0.1'),
      port: asNumber(dashboard.port, 3210),
      devPort: asNumber(dashboard.devPort, 5173),
      publicUrl: asString(dashboard.publicUrl, `http://${asString(dashboard.host, '127.0.0.1')}:${asNumber(dashboard.port, 3210)}`),
      appUrl: asString(dashboard.appUrl, `http://${asString(dashboard.host, '127.0.0.1')}:${asNumber(dashboard.devPort, 5173)}`),
      allowConfigEdit: asBoolean(dashboard.allowConfigEdit, true),
      appearance: {
        title: asString(asObject(dashboard.appearance).title, 'AktenHelper Dashboard'),
        subtitle: asString(asObject(dashboard.appearance).subtitle, 'Moderne Einsicht für Akten, TVs und Konfiguration'),
      },
      auth: {
        sessionSecret: asString(asObject(dashboard.auth).sessionSecret, 'change-this-session-secret'),
        discord: {
          redirectPath: asString(asObject(asObject(dashboard.auth).discord).redirectPath, '/api/auth/discord/callback'),
          scopes: (() => {
            const scopes = asStringArray(asObject(asObject(dashboard.auth).discord).scopes);
            return scopes.length > 0 ? scopes : ['identify'];
          })(),
          accessRoleIds: asStringArray(asObject(asObject(dashboard.auth).discord).accessRoleIds),
          recordAccessRoleIds: asStringArray(asObject(asObject(dashboard.auth).discord).recordAccessRoleIds),
          settingsAccessRoleIds: asStringArray(asObject(asObject(dashboard.auth).discord).settingsAccessRoleIds),
        },
      },
    },
    storage: {
      driver: asString(storage.driver, 'json') === 'mysql' ? 'mysql' : 'json',
      jsonFile: asString(storage.jsonFile, './data/akten.json'),
      ...(storage.mysql
        ? {
            mysql: {
              host: asString(asObject(storage.mysql).host, '127.0.0.1'),
              port: asNumber(asObject(storage.mysql).port, 3306),
              user: asString(asObject(storage.mysql).user, 'root'),
              password: asString(asObject(storage.mysql).password),
              database: asString(asObject(storage.mysql).database, 'aktenhelper'),
              connectionLimit: asNumber(asObject(storage.mysql).connectionLimit, 10),
            },
          }
        : {}),
    },
    logging: {
      ...(asString(logging.caseLogChannelId).trim()
        ? { caseLogChannelId: asString(logging.caseLogChannelId).trim() }
        : {}),
      ...(asString(logging.auditLogChannelId).trim()
        ? { auditLogChannelId: asString(logging.auditLogChannelId).trim() }
        : {}),
      ...(asString(logging.permissionLogChannelId).trim()
        ? { permissionLogChannelId: asString(logging.permissionLogChannelId).trim() }
        : {}),
      ...(asString(logging.systemLogChannelId).trim()
        ? { systemLogChannelId: asString(logging.systemLogChannelId).trim() }
        : {}),
    },
    permissions: {
      createCaseRoleIds: asStringArray(permissions.createCaseRoleIds),
      viewHistoryRoleIds: asStringArray(permissions.viewHistoryRoleIds),
      managePanelRoleIds: asStringArray(permissions.managePanelRoleIds),
      manageRoleRoleIds: asStringArray(permissions.manageRoleRoleIds),
      systemInfoRoleIds: asStringArray(permissions.systemInfoRoleIds),
      adminRoleIds: asStringArray(permissions.adminRoleIds),
    },
    rolePresets: Array.isArray(raw.rolePresets)
      ? raw.rolePresets.map((entry) => {
          const preset = asObject(entry);

          return {
            id: asString(preset.id),
            ...(asString(preset.emoji).trim() ? { emoji: asString(preset.emoji).trim() } : {}),
            label: asString(preset.label),
            description: asString(preset.description),
            roleIds: asStringArray(preset.roleIds),
          };
        })
      : [],
    behavior: {
      modalPageSize: asNumber(behavior.modalPageSize, 5),
      searchResultLimit: asNumber(behavior.searchResultLimit, 10),
    },
    defaultPublishMode: (() => {
      const publishMode = asString(defaults.publishMode, 'same_channel');
      return publishMode === 'both' || publishMode === 'log_channel' ? publishMode : 'same_channel';
    })(),
    caseTypes: Array.isArray(raw.caseTypes) ? raw.caseTypes.map(normalizeCaseType) : [],
    panels: Array.isArray(raw.panels) ? raw.panels.map(normalizePanel) : [],
  };
};

export const readPackageVersion = (): string => {
  const packageFile = resolve(process.cwd(), './package.json');
  const raw = JSON.parse(readFileSync(packageFile, 'utf8')) as { version?: string };

  return raw.version ?? '0.0.0';
};
