import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { resolve } from 'node:path';
import express, { type Request, type Response } from 'express';
import { parseDocument } from 'yaml';
import { loadAppConfig } from '../config-loader.js';
import { generateTvId, normalizeText } from '../text.js';
import type {
  AppConfig,
  BotPresenceConfig,
  BrandingDefinition,
  CaseRecord,
  CaseTypeDefinition,
  DashboardConfig,
  LoggingConfig,
  PanelDefinition,
  PermissionConfig,
  PublishMode,
  RolePresetDefinition,
  RuntimeSecrets,
  StorageConfig,
  TerminologyConfig,
} from '../types.js';
import type { AktenService } from '../akten/akten-service.js';
import type { AktenStore } from '../storage/store.js';

const COOKIE_NAME = 'aktenhelper_dashboard_session';
const STATE_COOKIE_NAME = 'aktenhelper_dashboard_state';
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24;
const STATE_LIFETIME_SECONDS = 60 * 10;

type DashboardSessionPermissions = {
  canViewRecords: boolean;
  canEditSettings: boolean;
};

type DashboardSessionUser = {
  id: string;
  username: string;
  globalName?: string;
  avatarUrl?: string;
  roleIds: string[];
};

type DashboardSession = {
  user: DashboardSessionUser;
  permissions: DashboardSessionPermissions;
  exp: number;
};

type DashboardOauthState = {
  nonce: string;
  exp: number;
};

type DiscordUserProfile = {
  id: string;
  username: string;
  avatar: string | null;
  global_name: string | null;
};

type DiscordGuildMember = {
  roles: string[];
};

type DashboardConfigSnapshot = {
  branding: BrandingDefinition;
  terminology: TerminologyConfig;
  bot: BotPresenceConfig;
  dashboard: DashboardConfig;
  storage: StorageConfig;
  logging: LoggingConfig;
  permissions: PermissionConfig;
  rolePresets: RolePresetDefinition[];
  behavior: AppConfig['behavior'];
  defaultPublishMode: PublishMode;
  panels: PanelDefinition[];
  caseTypes: CaseTypeDefinition[];
};

type DashboardServerInput = {
  appConfig: AppConfig;
  aktenService: AktenService;
  configFile: string;
  runtimeSecrets: RuntimeSecrets;
  version: string;
  store: AktenStore;
};

const parseCookies = (cookieHeader: string | undefined): Record<string, string> => {
  if (!cookieHeader) {
    return {};
  }

  return Object.fromEntries(
    cookieHeader
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part.includes('='))
      .map((part) => {
        const [key, ...rest] = part.split('=');
        return [key ?? '', decodeURIComponent(rest.join('='))];
      }),
  );
};

const createCookieHeader = (name: string, value: string, maxAgeSeconds?: number): string =>
  [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    ...(maxAgeSeconds !== undefined ? [`Max-Age=${maxAgeSeconds}`] : []),
  ].join('; ');

const pickRecordPreview = (record: CaseRecord, suspectIdPrefix: string, caseType?: CaseTypeDefinition) => ({
  id: record.id,
  subject: record.subject,
  subjectId: generateTvId(record.subject, suspectIdPrefix),
  caseTypeId: record.caseTypeId,
  caseTypeLabel: caseType?.label ?? record.caseTypeId,
  caseTypeEmoji: caseType?.emoji ?? '📁',
  createdAt: record.createdAt,
  createdBy: record.createdBy,
});

export class DashboardServer {
  private appConfig: AppConfig;
  private server?: Server;

  public constructor(private readonly input: DashboardServerInput) {
    this.appConfig = input.appConfig;
  }

  public async start(): Promise<void> {
    if (!this.appConfig.dashboard.enabled || this.server) {
      return;
    }

    const app = express();

    app.use(express.json({ limit: '2mb' }));

    app.get('/api/auth/session', (request, response) => {
      const session = this.readSession(request);

      response.json({
        authenticated: Boolean(session),
        title: this.appConfig.dashboard.appearance.title,
        loginUrl: '/api/auth/discord',
        ...(session
          ? {
              user: session.user,
              permissions: session.permissions,
            }
          : {}),
      });
    });

    app.get('/api/auth/discord', (_request, response) => {
      const state = this.createSignedToken<DashboardOauthState>({
        nonce: randomUUID(),
        exp: Date.now() + STATE_LIFETIME_SECONDS * 1000,
      });

      response.setHeader('Set-Cookie', createCookieHeader(STATE_COOKIE_NAME, state, STATE_LIFETIME_SECONDS));
      response.redirect(this.buildDiscordAuthorizeUrl(state));
    });

    app.get('/api/auth/discord/callback', async (request, response) => {
      const code = typeof request.query.code === 'string' ? request.query.code : '';
      const state = typeof request.query.state === 'string' ? request.query.state : '';
      const stateCookie = parseCookies(request.headers.cookie)[STATE_COOKIE_NAME];

      if (!code || !state || !stateCookie || state !== stateCookie || !this.verifySignedToken<DashboardOauthState>(state)) {
        response.setHeader('Set-Cookie', createCookieHeader(STATE_COOKIE_NAME, '', 0));
        response.redirect(this.buildAppRedirect({ authError: 'Ungültiger Discord-Callback.' }));
        return;
      }

      try {
        const accessToken = await this.exchangeDiscordCode(code);
        const discordUser = await this.fetchDiscordUser(accessToken);
        const guildMember = await this.fetchGuildMember(discordUser.id);
        const permissions = this.buildPermissions(guildMember.roles);

        if (!permissions.canAccessDashboard) {
          response.setHeader('Set-Cookie', [
            createCookieHeader(STATE_COOKIE_NAME, '', 0),
            createCookieHeader(COOKIE_NAME, '', 0),
          ]);
          response.redirect(this.buildAppRedirect({ authError: 'Deine Discord-Rollen erlauben keinen Dashboard-Zugriff.' }));
          return;
        }

        const sessionToken = this.createSessionToken({
          user: {
            id: discordUser.id,
            username: discordUser.username,
            ...(discordUser.global_name ? { globalName: discordUser.global_name } : {}),
            ...(discordUser.avatar ? { avatarUrl: this.buildAvatarUrl(discordUser.id, discordUser.avatar) } : {}),
            roleIds: guildMember.roles,
          },
          permissions: {
            canViewRecords: permissions.canViewRecords,
            canEditSettings: permissions.canEditSettings,
          },
          exp: Date.now() + SESSION_LIFETIME_SECONDS * 1000,
        });

        response.setHeader('Set-Cookie', [
          createCookieHeader(STATE_COOKIE_NAME, '', 0),
          createCookieHeader(COOKIE_NAME, sessionToken, SESSION_LIFETIME_SECONDS),
        ]);
        response.redirect(this.buildAppRedirect({ authSuccess: 'discord' }));
      } catch (error) {
        response.setHeader('Set-Cookie', [
          createCookieHeader(STATE_COOKIE_NAME, '', 0),
          createCookieHeader(COOKIE_NAME, '', 0),
        ]);
        response.redirect(
          this.buildAppRedirect({
            authError: error instanceof Error ? error.message : 'Discord-Login fehlgeschlagen.',
          }),
        );
      }
    });

    app.post('/api/auth/logout', (_request, response) => {
      response.setHeader('Set-Cookie', [
        createCookieHeader(STATE_COOKIE_NAME, '', 0),
        createCookieHeader(COOKIE_NAME, '', 0),
      ]);
      response.json({ ok: true });
    });

    app.use('/api', (request, response, next) => {
      const session = this.readSession(request);

      if (!session) {
        response.status(401).json({
          message: 'Nicht angemeldet.',
        });
        return;
      }

      response.locals.dashboardSession = session;
      next();
    });

    app.get('/api/bootstrap', async (_request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;
      response.json(await this.buildBootstrapPayload(session.permissions.canViewRecords));
    });

    app.get('/api/records', async (request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;

      if (!session.permissions.canViewRecords) {
        response.status(403).json({
          message: 'Deine Rollen erlauben keine Akteneinsicht.',
        });
        return;
      }

      const query = typeof request.query.query === 'string' ? request.query.query.trim() : '';
      const caseTypeId = typeof request.query.caseTypeId === 'string' ? request.query.caseTypeId.trim() : '';
      const subject = typeof request.query.subject === 'string' ? request.query.subject.trim() : '';
      const limit = Math.min(Math.max(Number(request.query.limit ?? 100), 1), 250);
      const caseTypeMap = new Map(this.appConfig.caseTypes.map((caseType) => [caseType.id, caseType]));
      const normalizedQuery = query ? normalizeText(query) : '';
      const normalizedSubject = subject ? normalizeText(subject) : '';

      const records = (await this.input.store.listRecords())
        .filter((record) => (caseTypeId ? record.caseTypeId === caseTypeId : true))
        .filter((record) => (normalizedSubject ? normalizeText(record.subject).includes(normalizedSubject) : true))
        .filter((record) => (normalizedQuery ? record.searchText.includes(normalizedQuery) : true))
        .slice(0, limit)
        .map((record) =>
          pickRecordPreview(record, this.appConfig.terminology.suspectIdPrefix, caseTypeMap.get(record.caseTypeId)),
        );

      response.json({
        records,
      });
    });

    app.get('/api/records/:recordId', async (request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;

      if (!session.permissions.canViewRecords) {
        response.status(403).json({
          message: 'Deine Rollen erlauben keine Akteneinsicht.',
        });
        return;
      }

      const record = await this.input.aktenService.getRecord(request.params.recordId);

      if (!record) {
        response.status(404).json({
          message: 'Akte nicht gefunden.',
        });
        return;
      }

      const history = await this.input.aktenService.getHistoryBySubject(record.subject, record.id);
      const caseType = this.appConfig.caseTypes.find((entry) => entry.id === record.caseTypeId);

      response.json({
        record,
        caseType,
        history: history.map((entry) =>
          pickRecordPreview(
            entry,
            this.appConfig.terminology.suspectIdPrefix,
            this.appConfig.caseTypes.find((caseTypeEntry) => caseTypeEntry.id === entry.caseTypeId),
          ),
        ),
      });
    });

    app.get('/api/subjects', async (request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;

      if (!session.permissions.canViewRecords) {
        response.status(403).json({
          message: 'Deine Rollen erlauben keine TV-Historien.',
        });
        return;
      }

      const query = typeof request.query.query === 'string' ? request.query.query.trim() : '';
      const normalizedQuery = query ? normalizeText(query) : '';
      const items = this.buildSubjectOverview(await this.input.store.listRecords())
        .filter((entry) => !normalizedQuery || normalizeText(`${entry.subject} ${entry.subjectId}`).includes(normalizedQuery))
        .slice(0, 250);

      response.json({
        subjects: items,
      });
    });

    app.get('/api/subjects/:subjectId/history', async (request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;

      if (!session.permissions.canViewRecords) {
        response.status(403).json({
          message: 'Deine Rollen erlauben keine TV-Historien.',
        });
        return;
      }

      const subject = this.resolveSubjectById(request.params.subjectId, await this.input.store.listRecords());

      if (!subject) {
        response.status(404).json({
          message: 'TV-Historie nicht gefunden.',
        });
        return;
      }

      const history = await this.input.aktenService.getHistoryBySubject(subject);

      response.json({
        subject,
        subjectId: generateTvId(subject, this.appConfig.terminology.suspectIdPrefix),
        history: history.map((entry) =>
          pickRecordPreview(
            entry,
            this.appConfig.terminology.suspectIdPrefix,
            this.appConfig.caseTypes.find((caseType) => caseType.id === entry.caseTypeId),
          ),
        ),
      });
    });

    app.get('/api/settings', (_request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;

      if (!session.permissions.canEditSettings) {
        response.status(403).json({
          message: 'Deine Rollen erlauben keine Konfigurationseinsicht.',
        });
        return;
      }

      response.json({
        allowConfigEdit: this.appConfig.dashboard.allowConfigEdit && session.permissions.canEditSettings,
        restartRequired: false,
        settings: this.buildConfigSnapshot(),
      });
    });

    app.put('/api/settings', (request, response) => {
      const session = response.locals.dashboardSession as DashboardSession;

      if (!session.permissions.canEditSettings || !this.appConfig.dashboard.allowConfigEdit) {
        response.status(403).json({
          message: 'Konfigurationsänderungen sind deaktiviert.',
        });
        return;
      }

      const payload = request.body?.settings as DashboardConfigSnapshot | undefined;

      if (!payload || typeof payload !== 'object') {
        response.status(400).json({
          message: 'Ungültige Einstellungsdaten.',
        });
        return;
      }

      this.writeConfigSnapshot(payload);
      this.appConfig = loadAppConfig(this.input.configFile);

      response.json({
        ok: true,
        restartRequired: true,
        settings: this.buildConfigSnapshot(),
      });
    });

    this.configureFrontend(app);

    this.server = await new Promise<Server>((resolveServer) => {
      const server = app.listen(this.appConfig.dashboard.port, this.appConfig.dashboard.host, () => {
        resolveServer(server);
      });
    });
  }

  private createSessionToken(session: DashboardSession): string {
    return this.createSignedToken(session);
  }

  private createSignedToken<Value extends { exp: number }>(value: Value): string {
    const body = Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    const signature = createHmac('sha256', this.appConfig.dashboard.auth.sessionSecret).update(body).digest('base64url');

    return `${body}.${signature}`;
  }

  private verifySignedToken<Value extends { exp: number }>(token: string): Value | undefined {
    const [body, signature] = token.split('.');

    if (!body || !signature) {
      return undefined;
    }

    const expectedSignature = createHmac('sha256', this.appConfig.dashboard.auth.sessionSecret)
      .update(body)
      .digest('base64url');
    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (signatureBuffer.length !== expectedBuffer.length || !timingSafeEqual(signatureBuffer, expectedBuffer)) {
      return undefined;
    }

    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Value;

    return typeof payload.exp === 'number' && payload.exp > Date.now() ? payload : undefined;
  }

  private readSession(request: Request): DashboardSession | undefined {
    const token = parseCookies(request.headers.cookie)[COOKIE_NAME];

    if (!token) {
      return undefined;
    }

    const session = this.verifySignedToken<DashboardSession>(token);

    if (!session) {
      return undefined;
    }

    const permissions = this.buildPermissions(session.user.roleIds);

    if (!permissions.canAccessDashboard) {
      return undefined;
    }

    return {
      ...session,
      permissions: {
        canViewRecords: permissions.canViewRecords,
        canEditSettings: permissions.canEditSettings,
      },
    };
  }

  private buildDiscordAuthorizeUrl(state: string): string {
    const query = new URLSearchParams({
      client_id: this.input.runtimeSecrets.clientId,
      response_type: 'code',
      redirect_uri: `${this.appConfig.dashboard.publicUrl}${this.appConfig.dashboard.auth.discord.redirectPath}`,
      scope: this.appConfig.dashboard.auth.discord.scopes.join(' '),
      state,
    });

    return `https://discord.com/oauth2/authorize?${query.toString()}`;
  }

  private buildAppRedirect(params: Record<string, string>): string {
    const url = new URL(this.appConfig.dashboard.appUrl);

    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    return url.toString();
  }

  private async exchangeDiscordCode(code: string): Promise<string> {
    const body = new URLSearchParams({
      client_id: this.input.runtimeSecrets.clientId,
      client_secret: this.input.runtimeSecrets.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${this.appConfig.dashboard.publicUrl}${this.appConfig.dashboard.auth.discord.redirectPath}`,
    });

    const response = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!response.ok) {
      throw new Error('Discord konnte den Login-Code nicht bestätigen.');
    }

    const payload = await response.json() as {
      access_token?: string;
    };

    if (!payload.access_token) {
      throw new Error('Discord hat kein Zugriffstoken zurückgegeben.');
    }

    return payload.access_token;
  }

  private async fetchDiscordUser(accessToken: string): Promise<DiscordUserProfile> {
    const response = await fetch('https://discord.com/api/v10/users/@me', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error('Discord-Benutzerdaten konnten nicht geladen werden.');
    }

    return response.json() as Promise<DiscordUserProfile>;
  }

  private async fetchGuildMember(userId: string): Promise<DiscordGuildMember> {
    const response = await fetch(
      `https://discord.com/api/v10/guilds/${this.input.runtimeSecrets.guildId}/members/${userId}`,
      {
        headers: {
          Authorization: `Bot ${this.input.runtimeSecrets.token}`,
        },
      },
    );

    if (response.status === 404) {
      throw new Error('Der Discord-Account ist nicht auf dem konfigurierten Server.');
    }

    if (!response.ok) {
      throw new Error('Die Discord-Rollen konnten nicht aus der Guild geladen werden.');
    }

    return response.json() as Promise<DiscordGuildMember>;
  }

  private buildAvatarUrl(userId: string, avatarHash: string): string {
    return `https://cdn.discordapp.com/avatars/${userId}/${avatarHash}.png?size=256`;
  }

  private buildPermissions(roleIds: string[]): DashboardSessionPermissions & { canAccessDashboard: boolean } {
    const isAdmin = this.hasRequiredRole(roleIds, this.appConfig.permissions.adminRoleIds, false);
    const canAccessDashboard = isAdmin || this.hasRequiredRole(roleIds, this.appConfig.dashboard.auth.discord.accessRoleIds, true);
    const canViewRecords = canAccessDashboard &&
      (isAdmin || this.hasRequiredRole(roleIds, this.appConfig.dashboard.auth.discord.recordAccessRoleIds, true));
    const allowOpenSettingsFallback =
      this.appConfig.permissions.adminRoleIds.length === 0 &&
      this.appConfig.dashboard.auth.discord.settingsAccessRoleIds.length === 0;
    const canEditSettings = this.appConfig.dashboard.allowConfigEdit &&
      canAccessDashboard &&
      (isAdmin || this.hasRequiredRole(roleIds, this.appConfig.dashboard.auth.discord.settingsAccessRoleIds, allowOpenSettingsFallback));

    return {
      canAccessDashboard,
      canViewRecords,
      canEditSettings,
    };
  }

  private hasRequiredRole(roleIds: string[], requiredRoleIds: string[], allowWhenEmpty: boolean): boolean {
    if (requiredRoleIds.length === 0) {
      return allowWhenEmpty;
    }

    return requiredRoleIds.some((roleId) => roleIds.includes(roleId));
  }

  private async buildBootstrapPayload(includeSensitiveData: boolean): Promise<{
    title: string;
    subtitle: string;
    version: string;
    terminology: TerminologyConfig;
    stats: {
      totalRecords: number;
      totalSubjects: number;
      caseTypeCounts: Array<{ caseTypeId: string; caseTypeLabel: string; count: number }>;
    };
    caseTypes: CaseTypeDefinition[];
    panels: PanelDefinition[];
    latestRecords: ReturnType<typeof pickRecordPreview>[];
  }> {
    const overview = includeSensitiveData ? await this.input.aktenService.getOverview() : undefined;
    const caseTypeMap = new Map(this.appConfig.caseTypes.map((caseType) => [caseType.id, caseType]));
    const latestRecords = includeSensitiveData
      ? (await this.input.store.listRecords())
          .slice(0, 12)
          .map((record) =>
            pickRecordPreview(record, this.appConfig.terminology.suspectIdPrefix, caseTypeMap.get(record.caseTypeId)),
          )
      : [];

    return {
      title: this.appConfig.dashboard.appearance.title,
      subtitle: this.appConfig.dashboard.appearance.subtitle,
      version: this.input.version,
      terminology: this.appConfig.terminology,
      stats: {
        totalRecords: includeSensitiveData ? (overview?.totalRecords ?? 0) : 0,
        totalSubjects: includeSensitiveData ? this.buildSubjectOverview(await this.input.store.listRecords()).length : 0,
        caseTypeCounts: includeSensitiveData
          ? (overview?.countsByCaseType ?? []).map(({ caseTypeId, count }) => ({
              caseTypeId,
              caseTypeLabel: caseTypeMap.get(caseTypeId)?.label ?? caseTypeId,
              count,
            }))
          : [],
      },
      caseTypes: this.appConfig.caseTypes,
      panels: this.appConfig.panels,
      latestRecords,
    };
  }

  private buildSubjectOverview(records: CaseRecord[]): Array<{
    subject: string;
    subjectId: string;
    recordCount: number;
    lastRecordAt: string;
    caseTypeIds: string[];
  }> {
    const bucket = new Map<string, {
      subject: string;
      recordCount: number;
      lastRecordAt: string;
      caseTypeIds: Set<string>;
    }>();

    for (const record of records) {
      const key = normalizeText(record.subject);
      const existing = bucket.get(key);

      if (existing) {
        existing.recordCount += 1;
        existing.lastRecordAt = existing.lastRecordAt > record.createdAt ? existing.lastRecordAt : record.createdAt;
        existing.caseTypeIds.add(record.caseTypeId);
        continue;
      }

      bucket.set(key, {
        subject: record.subject,
        recordCount: 1,
        lastRecordAt: record.createdAt,
        caseTypeIds: new Set([record.caseTypeId]),
      });
    }

    return [...bucket.values()]
      .map((entry) => ({
        subject: entry.subject,
        subjectId: generateTvId(entry.subject, this.appConfig.terminology.suspectIdPrefix),
        recordCount: entry.recordCount,
        lastRecordAt: entry.lastRecordAt,
        caseTypeIds: [...entry.caseTypeIds],
      }))
      .sort((left, right) => right.lastRecordAt.localeCompare(left.lastRecordAt));
  }

  private resolveSubjectById(subjectId: string, records: CaseRecord[]): string | undefined {
    return records.find(
      (record) => generateTvId(record.subject, this.appConfig.terminology.suspectIdPrefix) === subjectId,
    )?.subject;
  }

  private buildConfigSnapshot(): DashboardConfigSnapshot {
    return {
      branding: this.appConfig.branding,
      terminology: this.appConfig.terminology,
      bot: this.appConfig.bot,
      dashboard: this.appConfig.dashboard,
      storage: this.appConfig.storage,
      logging: this.appConfig.logging,
      permissions: this.appConfig.permissions,
      rolePresets: this.appConfig.rolePresets,
      behavior: this.appConfig.behavior,
      defaultPublishMode: this.appConfig.defaultPublishMode,
      panels: this.appConfig.panels,
      caseTypes: this.appConfig.caseTypes,
    };
  }

  private writeConfigSnapshot(snapshot: DashboardConfigSnapshot): void {
    const configPath = resolve(process.cwd(), this.input.configFile);
    const document = parseDocument(readFileSync(configPath, 'utf8'));

    document.set('branding', snapshot.branding);
    document.set('terminology', snapshot.terminology);
    document.set('bot', snapshot.bot);
    document.set('dashboard', snapshot.dashboard);
    document.set('storage', snapshot.storage);
    document.set('logging', snapshot.logging);
    document.set('permissions', snapshot.permissions);
    document.set('rolePresets', snapshot.rolePresets);
    document.set('behavior', snapshot.behavior);
    document.set('defaults', {
      publishMode: snapshot.defaultPublishMode,
    });
    document.set('panels', snapshot.panels);
    document.set('caseTypes', snapshot.caseTypes);

    writeFileSync(configPath, document.toString(), 'utf8');
  }

  private configureFrontend(app: express.Express): void {
    const distPath = resolve(process.cwd(), 'src/dashboard/dist');
    const indexPath = resolve(distPath, 'index.html');

    if (existsSync(indexPath)) {
      app.use(express.static(distPath));
      app.get(/^(?!\/api).*/, (_request, response) => {
        response.sendFile(indexPath);
      });
      return;
    }

    app.get('/', (_request: Request, response: Response) => {
      response.type('html').send(`
        <!doctype html>
        <html lang="de">
          <head>
            <meta charset="utf-8" />
            <title>${this.appConfig.dashboard.appearance.title}</title>
            <style>
              body {
                margin: 0;
                font-family: "SF Pro Display", "Segoe UI Variable Display", "Manrope", sans-serif;
                background: #f5f7fb;
                color: #101828;
                display: grid;
                place-items: center;
                min-height: 100vh;
              }
              .card {
                width: min(680px, calc(100vw - 48px));
                background: white;
                border: 1px solid #e6e8ef;
                border-radius: 28px;
                padding: 32px;
                box-shadow: 0 20px 60px rgba(15, 23, 42, 0.10);
              }
              .eyebrow {
                font-size: 13px;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                color: #667085;
              }
              h1 {
                margin: 12px 0 10px;
                font-size: 34px;
              }
              p {
                color: #475467;
                line-height: 1.6;
              }
              code {
                background: #eef2ff;
                padding: 2px 8px;
                border-radius: 999px;
              }
              a {
                color: #0f4c81;
              }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="eyebrow">Dashboard bereit</div>
              <h1>${this.appConfig.dashboard.appearance.title}</h1>
              <p>${this.appConfig.dashboard.appearance.subtitle}</p>
              <p>Die React-Entwicklung läuft über den Vite-Server auf <code>http://${this.appConfig.dashboard.host}:${this.appConfig.dashboard.devPort}</code>.</p>
              <p>Die API läuft auf <code>http://${this.appConfig.dashboard.host}:${this.appConfig.dashboard.port}/api</code>.</p>
            </div>
          </body>
        </html>
      `);
    });
  }
}
