import type { JSX } from 'react';
import type {
  ApiMessage,
  BootstrapPayload,
  PanelDefinition,
  RecordDetailPayload,
  CaseTypeDefinition,
} from './dashboard-types.js';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Übersicht', caption: 'Status, Panels und letzte Akten', icon: 'overview' },
  { id: 'records', label: 'Akten', caption: 'Alle Einträge mit Detailansicht', icon: 'records' },
  { id: 'subjects', label: 'TVs', caption: 'Personen, Historien und Vorakten', icon: 'subjects' },
  { id: 'settings', label: 'Konfiguration', caption: 'Direkt auf `config.yml` schreiben', icon: 'settings' },
] as const;

const dateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unbekannter Fehler';

export const formatDateTime = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateTimeFormatter.format(date);
};

export const describePanelMode = (mode: PanelDefinition['mode']): string =>
  mode === 'buttons' ? 'Buttons' : 'Dropdown';

export const describePublishMode = (mode: PanelDefinition['publishMode']): string => {
  if (mode === 'both') {
    return 'Kanal + Log';
  }

  if (mode === 'log_channel') {
    return 'Nur Logkanal';
  }

  return 'Aktueller Kanal';
};

export const buildFieldRows = (detail: RecordDetailPayload): Array<{ label: string; value: string }> => {
  if (detail.caseType?.fields.length) {
    return detail.caseType.fields.map((field) => ({
      label: field.label,
      value: detail.record.values[field.id] ?? '/',
    }));
  }

  return Object.entries(detail.record.values).map(([key, value]) => ({
    label: key.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase()),
    value,
  }));
};

export const findCaseType = (
  bootstrap: BootstrapPayload | null,
  caseTypeId: string,
): CaseTypeDefinition | undefined => bootstrap?.caseTypes.find((caseType) => caseType.id === caseTypeId);

export const fetchJson = async <Payload,>(input: RequestInfo | URL, init?: RequestInit): Promise<Payload> => {
  const response = await fetch(input, {
    credentials: 'include',
    ...init,
  });

  if (!response.ok) {
    const payload = await response
      .json()
      .catch(() => ({ message: `HTTP ${response.status}` } satisfies ApiMessage));

    throw new Error(payload.message ?? `HTTP ${response.status}`);
  }

  return response.json() as Promise<Payload>;
};

export const Icon = (input: {
  name: 'overview' | 'records' | 'subjects' | 'settings' | 'refresh' | 'logout' | 'lock' | 'discord';
}): JSX.Element => {
  const commonProps = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (input.name) {
    case 'overview':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="4.5" width="7" height="7" rx="2.5" {...commonProps} />
          <rect x="13.5" y="4.5" width="7" height="5" rx="2.5" {...commonProps} />
          <rect x="13.5" y="12.5" width="7" height="7" rx="2.5" {...commonProps} />
          <rect x="3.5" y="14.5" width="7" height="5" rx="2.5" {...commonProps} />
        </svg>
      );
    case 'records':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 4.5h7l4 4v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" {...commonProps} />
          <path d="M14 4.5v4h4" {...commonProps} />
          <path d="M8.5 12h7" {...commonProps} />
          <path d="M8.5 16h7" {...commonProps} />
        </svg>
      );
    case 'subjects':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" {...commonProps} />
          <path d="M5 20a7 7 0 0 1 14 0" {...commonProps} />
          <path d="M18.5 8.5h2" {...commonProps} />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 8.25a3.75 3.75 0 1 0 0 7.5a3.75 3.75 0 0 0 0-7.5Zm8 3.75-.88-.51a7.83 7.83 0 0 0-.35-1.39l.63-.8a1 1 0 0 0-.08-1.33l-1.3-1.3a1 1 0 0 0-1.33-.08l-.8.63c-.45-.16-.91-.28-1.39-.35L14 3.99a1 1 0 0 0-.99-.74h-2.02a1 1 0 0 0-.99.74l-.19.99c-.48.07-.94.19-1.39.35l-.8-.63a1 1 0 0 0-1.33.08l-1.3 1.3a1 1 0 0 0-.08 1.33l.63.8c-.16.45-.28.91-.35 1.39l-.99.19a1 1 0 0 0-.74.99v2.02a1 1 0 0 0 .74.99l.99.19c.07.48.19.94.35 1.39l-.63.8a1 1 0 0 0 .08 1.33l1.3 1.3a1 1 0 0 0 1.33.08l.8-.63c.45.16.91.28 1.39.35l.19.99a1 1 0 0 0 .99.74h2.02a1 1 0 0 0 .99-.74l.19-.99c.48-.07.94-.19 1.39-.35l.8.63a1 1 0 0 0 1.33-.08l1.3-1.3a1 1 0 0 0 .08-1.33l-.63-.8c.16-.45.28-.91.35-1.39l.99-.19a1 1 0 0 0 .74-.99v-2.02a1 1 0 0 0-.74-.99Z"
            {...commonProps}
          />
        </svg>
      );
    case 'refresh':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 6v5h-5" {...commonProps} />
          <path d="M4 18v-5h5" {...commonProps} />
          <path d="M6.5 9a7 7 0 0 1 11.86-1.82L20 11" {...commonProps} />
          <path d="M17.5 15A7 7 0 0 1 5.64 16.82L4 13" {...commonProps} />
        </svg>
      );
    case 'logout':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 17.5H6.5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2H10" {...commonProps} />
          <path d="M13 16.5 18 12l-5-4.5" {...commonProps} />
          <path d="M18 12H9" {...commonProps} />
        </svg>
      );
    case 'lock':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="10.5" width="14" height="10" rx="3" {...commonProps} />
          <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" {...commonProps} />
        </svg>
      );
    case 'discord':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M8 8.5c1.3-.9 2.6-1.3 4-1.3s2.7.4 4 1.3M8.7 15.5c.9.7 2.1 1 3.3 1s2.4-.3 3.3-1M6 18l1.1-8.1c1.2-.9 3-1.9 4.9-1.9s3.7 1 4.9 1.9L18 18l-2.4-1.8M9.5 12.2h.01M14.5 12.2h.01"
            {...commonProps}
          />
        </svg>
      );
  }
};

export const MetricCard = (input: {
  label: string;
  value: string;
  caption: string;
}): JSX.Element => (
  <article className="metric-card">
    <span className="metric-label">{input.label}</span>
    <strong className="metric-value">{input.value}</strong>
    <span className="metric-caption">{input.caption}</span>
  </article>
);

export const EmptyState = (input: {
  title: string;
  text: string;
}): JSX.Element => (
  <div className="empty-state">
    <span className="empty-eyebrow">Leer</span>
    <strong>{input.title}</strong>
    <p>{input.text}</p>
  </div>
);
