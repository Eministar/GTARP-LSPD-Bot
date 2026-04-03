import { type JSX, startTransition, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  buildFieldRows,
  describePanelMode,
  describePublishMode,
  EmptyState,
  fetchJson,
  findCaseType,
  formatDateTime,
  getErrorMessage,
  Icon,
  MetricCard,
  NAV_ITEMS,
} from './dashboard-helpers.js';
import type {
  BootstrapPayload,
  DashboardView,
  RecordDetailPayload,
  RecordPreview,
  SessionPayload,
  SettingsPayload,
  StatusTone,
  SubjectHistoryPayload,
  SubjectOverview,
} from './dashboard-types.js';

export const App = (): JSX.Element => {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [activeView, setActiveView] = useState<DashboardView>('overview');
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [records, setRecords] = useState<RecordPreview[]>([]);
  const [subjects, setSubjects] = useState<SubjectOverview[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<RecordDetailPayload | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<SubjectHistoryPayload | null>(null);
  const [settingsText, setSettingsText] = useState('');
  const [allowConfigEdit, setAllowConfigEdit] = useState(false);
  const [restartRequired, setRestartRequired] = useState(false);
  const [recordQuery, setRecordQuery] = useState('');
  const [recordCaseTypeId, setRecordCaseTypeId] = useState('');
  const [subjectQuery, setSubjectQuery] = useState('');
  const [status, setStatus] = useState<{ tone: StatusTone; text: string } | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false);
  const [isLoadingRecordDetail, setIsLoadingRecordDetail] = useState(false);
  const [isLoadingSubjectDetail, setIsLoadingSubjectDetail] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const deferredRecordQuery = useDeferredValue(recordQuery);
  const deferredSubjectQuery = useDeferredValue(subjectQuery);

  const dashboardTitle = bootstrap?.title ?? session?.title ?? 'LSPD AktenBoard';
  const dashboardSubtitle = bootstrap?.subtitle ?? 'Akten, TVs und Konfiguration in einer ruhigen Oberfläche.';
  const canViewRecords = session?.permissions?.canViewRecords ?? false;
  const canEditSettings = session?.permissions?.canEditSettings ?? false;
  const navigationItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if ((item.id === 'records' || item.id === 'subjects') && !canViewRecords) {
          return false;
        }

        if (item.id === 'settings' && !canEditSettings) {
          return false;
        }

        return true;
      }),
    [canEditSettings, canViewRecords],
  );
  const viewerName = session?.user?.globalName ?? session?.user?.username ?? 'Discord-Nutzer';

  const requestRefresh = (): void => {
    setRefreshKey((value) => value + 1);
  };

  const switchView = (view: DashboardView): void => {
    startTransition(() => {
      setActiveView(view);
    });
  };

  const openRecord = (recordId: string): void => {
    startTransition(() => {
      setActiveView('records');
      setSelectedRecordId(recordId);
    });
  };

  useEffect(() => {
    if ((activeView === 'records' || activeView === 'subjects') && !canViewRecords) {
      setActiveView('overview');
      return;
    }

    if (activeView === 'settings' && !canEditSettings) {
      setActiveView('overview');
    }
  }, [activeView, canEditSettings, canViewRecords]);

  useEffect(() => {
    let active = true;
    const currentUrl = new URL(window.location.href);
    const authError = currentUrl.searchParams.get('authError');
    const authSuccess = currentUrl.searchParams.get('authSuccess');

    if (authError || authSuccess) {
      setStatus({
        tone: authError ? 'error' : 'success',
        text: authError ?? 'Discord-Login erfolgreich abgeschlossen.',
      });
      currentUrl.searchParams.delete('authError');
      currentUrl.searchParams.delete('authSuccess');
      window.history.replaceState({}, document.title, currentUrl.toString());
    }

    const loadSession = async (): Promise<void> => {
      try {
        const payload = await fetchJson<SessionPayload>('/api/auth/session');

        if (!active) {
          return;
        }

        setSession(payload);
      } catch (error) {
        if (!active) {
          return;
        }

        setSession({
          authenticated: false,
          title: 'LSPD AktenBoard',
          loginUrl: '/api/auth/discord',
        });
        setStatus({ tone: 'error', text: getErrorMessage(error) });
      }
    };

    void loadSession();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session?.authenticated) {
      setBootstrap(null);
      setSettingsText('');
      setAllowConfigEdit(false);
      setRestartRequired(false);
      return;
    }

    let active = true;
    setIsBootstrapping(true);

    const loadBootstrapData = async (): Promise<void> => {
      try {
        const bootstrapPayload = await fetchJson<BootstrapPayload>('/api/bootstrap');

        if (!active) {
          return;
        }

        setBootstrap(bootstrapPayload);

        if (!canEditSettings) {
          setAllowConfigEdit(false);
          setRestartRequired(false);
          setSettingsText('');
          return;
        }

        const settingsPayload = await fetchJson<SettingsPayload>('/api/settings');

        if (!active) {
          return;
        }

        setAllowConfigEdit(settingsPayload.allowConfigEdit);
        setRestartRequired(settingsPayload.restartRequired);
        setSettingsText(`${JSON.stringify(settingsPayload.settings, null, 2)}\n`);
      } catch (error) {
        if (!active) {
          return;
        }

        setStatus({ tone: 'error', text: getErrorMessage(error) });
      } finally {
        if (active) {
          setIsBootstrapping(false);
        }
      }
    };

    void loadBootstrapData();

    return () => {
      active = false;
    };
  }, [canEditSettings, refreshKey, session?.authenticated]);

  useEffect(() => {
    if (!session?.authenticated || !canViewRecords) {
      setRecords([]);
      setSelectedRecord(null);
      setSelectedRecordId(null);
      return;
    }

    let active = true;
    setIsLoadingRecords(true);
    const params = new URLSearchParams();

    if (deferredRecordQuery.trim()) {
      params.set('query', deferredRecordQuery.trim());
    }

    if (recordCaseTypeId.trim()) {
      params.set('caseTypeId', recordCaseTypeId.trim());
    }

    const requestPath = params.size > 0 ? `/api/records?${params.toString()}` : '/api/records';

    const loadRecordsData = async (): Promise<void> => {
      try {
        const payload = await fetchJson<{ records: RecordPreview[] }>(requestPath);

        if (!active) {
          return;
        }

        setRecords(payload.records);
      } catch (error) {
        if (!active) {
          return;
        }

        setStatus({ tone: 'error', text: getErrorMessage(error) });
      } finally {
        if (active) {
          setIsLoadingRecords(false);
        }
      }
    };

    void loadRecordsData();

    return () => {
      active = false;
    };
  }, [canViewRecords, session?.authenticated, deferredRecordQuery, recordCaseTypeId, refreshKey]);

  useEffect(() => {
    if (!session?.authenticated || !canViewRecords) {
      setSubjects([]);
      setSelectedSubject(null);
      setSelectedSubjectId(null);
      return;
    }

    let active = true;
    setIsLoadingSubjects(true);
    const params = new URLSearchParams();

    if (deferredSubjectQuery.trim()) {
      params.set('query', deferredSubjectQuery.trim());
    }

    const requestPath = params.size > 0 ? `/api/subjects?${params.toString()}` : '/api/subjects';

    const loadSubjectsData = async (): Promise<void> => {
      try {
        const payload = await fetchJson<{ subjects: SubjectOverview[] }>(requestPath);

        if (!active) {
          return;
        }

        setSubjects(payload.subjects);
      } catch (error) {
        if (!active) {
          return;
        }

        setStatus({ tone: 'error', text: getErrorMessage(error) });
      } finally {
        if (active) {
          setIsLoadingSubjects(false);
        }
      }
    };

    void loadSubjectsData();

    return () => {
      active = false;
    };
  }, [canViewRecords, session?.authenticated, deferredSubjectQuery, refreshKey]);

  useEffect(() => {
    if (!records.length) {
      setSelectedRecordId(null);
      setSelectedRecord(null);
      return;
    }

    if (!selectedRecordId || !records.some((record) => record.id === selectedRecordId)) {
      setSelectedRecordId(records[0]?.id ?? null);
    }
  }, [records, selectedRecordId]);

  useEffect(() => {
    if (!session?.authenticated || !canViewRecords || !selectedRecordId) {
      setSelectedRecord(null);
      return;
    }

    let active = true;
    setIsLoadingRecordDetail(true);

    const loadRecordDetail = async (): Promise<void> => {
      try {
        const payload = await fetchJson<RecordDetailPayload>(`/api/records/${selectedRecordId}`);

        if (!active) {
          return;
        }

        setSelectedRecord(payload);
      } catch (error) {
        if (!active) {
          return;
        }

        setStatus({ tone: 'error', text: getErrorMessage(error) });
      } finally {
        if (active) {
          setIsLoadingRecordDetail(false);
        }
      }
    };

    void loadRecordDetail();

    return () => {
      active = false;
    };
  }, [canViewRecords, session?.authenticated, selectedRecordId, refreshKey]);

  useEffect(() => {
    if (!subjects.length) {
      setSelectedSubjectId(null);
      setSelectedSubject(null);
      return;
    }

    if (!selectedSubjectId || !subjects.some((subject) => subject.subjectId === selectedSubjectId)) {
      setSelectedSubjectId(subjects[0]?.subjectId ?? null);
    }
  }, [subjects, selectedSubjectId]);

  useEffect(() => {
    if (!session?.authenticated || !canViewRecords || !selectedSubjectId) {
      setSelectedSubject(null);
      return;
    }

    let active = true;
    setIsLoadingSubjectDetail(true);

    const loadSubjectDetail = async (): Promise<void> => {
      try {
        const payload = await fetchJson<SubjectHistoryPayload>(`/api/subjects/${selectedSubjectId}/history`);

        if (!active) {
          return;
        }

        setSelectedSubject(payload);
      } catch (error) {
        if (!active) {
          return;
        }

        setStatus({ tone: 'error', text: getErrorMessage(error) });
      } finally {
        if (active) {
          setIsLoadingSubjectDetail(false);
        }
      }
    };

    void loadSubjectDetail();

    return () => {
      active = false;
    };
  }, [canViewRecords, session?.authenticated, selectedSubjectId, refreshKey]);

  const handleLogout = async (): Promise<void> => {
    try {
      await fetchJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } catch {
      // Lokaler Reset bleibt trotzdem gewollt.
    }

    setSession({
      authenticated: false,
      title: session?.title ?? 'LSPD AktenBoard',
      loginUrl: session?.loginUrl ?? '/api/auth/discord',
    });
    setBootstrap(null);
    setRecords([]);
    setSubjects([]);
    setSelectedRecordId(null);
    setSelectedRecord(null);
    setSelectedSubjectId(null);
    setSelectedSubject(null);
    setSettingsText('');
    setStatus({ tone: 'neutral', text: 'Dashboard wurde gesperrt.' });
  };

  const handleSaveSettings = async (): Promise<void> => {
    setIsSavingSettings(true);
    setStatus(null);

    try {
      const parsedSettings = JSON.parse(settingsText) as Record<string, unknown>;
      const payload = await fetchJson<SettingsPayload>('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: parsedSettings }),
      });

      setAllowConfigEdit(payload.allowConfigEdit);
      setRestartRequired(payload.restartRequired);
      setSettingsText(`${JSON.stringify(payload.settings, null, 2)}\n`);
      requestRefresh();
      setStatus({
        tone: 'success',
        text: payload.restartRequired
          ? 'Konfiguration gespeichert. Ein Neustart von Bot und Dashboard wird empfohlen.'
          : 'Konfiguration gespeichert.',
      });
    } catch (error) {
      setStatus({ tone: 'error', text: getErrorMessage(error) });
    } finally {
      setIsSavingSettings(false);
    }
  };

  if (!session) {
    return (
      <div className="auth-shell">
        <div className="auth-card loading-card">
          <div className="brand-mark">
            <Icon name="overview" />
          </div>
          <span className="eyebrow">Dashboard lädt</span>
          <h1>Verbindung wird aufgebaut</h1>
          <p>Die Sitzung wird geprüft und die Oberfläche wird vorbereitet.</p>
        </div>
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="brand-mark">
            <Icon name="discord" />
          </div>
          <span className="eyebrow">LSPD Dashboard</span>
          <h1>{dashboardTitle}</h1>
          <p>{dashboardSubtitle}</p>

          <div className="hint-card">
            <strong>Discord OAuth</strong>
            <p>Die Anmeldung läuft über den Discord-Callback deiner Application. Danach werden deine Rollen auf der konfigurierten Guild geprüft.</p>
          </div>

          <div className="chip-row">
            <span className="soft-chip">`dashboard.auth.discord.accessRoleIds`</span>
            <span className="soft-chip">`recordAccessRoleIds`</span>
            <span className="soft-chip">`settingsAccessRoleIds`</span>
          </div>

          {status ? <div className={`status-banner ${status.tone}`}>{status.text}</div> : null}

          <a className="primary-button auth-link" href={session.loginUrl}>
            <span className="button-icon">
              <Icon name="discord" />
            </span>
            Mit Discord anmelden
          </a>

          <div className="hint-card">
            <strong>Hinweis</strong>
            <p>Der Redirect muss in deiner Discord Application exakt auf `dashboard.publicUrl` plus Callback-Pfad zeigen.</p>
          </div>
        </div>
      </div>
    );
  }

  const selectedRecordFields = selectedRecord ? buildFieldRows(selectedRecord) : [];

  const renderOverview = (): JSX.Element => (
    <div className="page-stack">
      <section className="hero-card">
        <div>
          <span className="eyebrow">Live-Status</span>
          <h3>{dashboardTitle}</h3>
          <p>Moderne Einsicht für Akten, TVs und Panel-Konfiguration mit direkter Verbindung zu deinem Discord-Bot.</p>
        </div>
        <div className="hero-meta">
          <span className="info-chip">React Dashboard</span>
          <span className="info-chip">Login geschützt</span>
          <span className="info-chip">`config.yml` angebunden</span>
        </div>
      </section>

      <section className="stats-grid">
        <MetricCard label="Akten gesamt" value={String(bootstrap?.stats.totalRecords ?? 0)} caption="Alle gespeicherten Einträge" />
        <MetricCard label="TVs gesamt" value={String(bootstrap?.stats.totalSubjects ?? 0)} caption="Eindeutige Personen im Bestand" />
        <MetricCard label="Panels" value={String(bootstrap?.panels.length ?? 0)} caption="Aktive Discord-Auswahlflächen" />
        <MetricCard label="Aktenarten" value={String(bootstrap?.caseTypes.length ?? 0)} caption="Konfigurierbare Formularvarianten" />
      </section>

      <div className="two-column-layout">
        <section className="surface-card">
          <div className="section-head">
            <div>
              <span className="eyebrow">Letzte Akten</span>
              <h3>Aktuelle Vorgänge</h3>
            </div>
          </div>
          {bootstrap?.latestRecords.length ? (
            <div className="list-stack">
              {bootstrap.latestRecords.map((record) => (
                <button key={record.id} className="list-item" type="button" onClick={() => openRecord(record.id)}>
                  <div className="list-item-main">
                    <strong>
                      {record.caseTypeEmoji} {record.subject}
                    </strong>
                    <span>{record.caseTypeLabel}</span>
                  </div>
                  <div className="list-item-meta">
                    <span className="code-chip">{record.id}</span>
                    <span>{formatDateTime(record.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState title="Noch keine Akten" text="Sobald Einträge gespeichert werden, erscheinen sie hier." />
          )}
        </section>

        <section className="surface-card">
          <div className="section-head">
            <div>
              <span className="eyebrow">Aktenarten</span>
              <h3>Verteilung im Bestand</h3>
            </div>
          </div>
          {bootstrap?.stats.caseTypeCounts.length ? (
            <div className="compact-stack">
              {bootstrap.stats.caseTypeCounts.map((entry) => (
                <div key={entry.caseTypeId} className="compact-row">
                  <div>
                    <strong>{entry.caseTypeLabel}</strong>
                    <span>{findCaseType(bootstrap, entry.caseTypeId)?.description ?? 'Aktenart aktiv'}</span>
                  </div>
                  <span className="count-badge">{entry.count}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Keine Verteilung verfügbar" text="Sobald Akten vorhanden sind, erscheint hier die Statistik." />
          )}
        </section>
      </div>

      <section className="surface-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">Panels</span>
            <h3>Discord-Auswahlflächen</h3>
          </div>
        </div>
        <div className="panel-grid">
          {bootstrap?.panels.map((panel) => (
            <article key={panel.id} className="panel-tile">
              <div className="panel-head">
                <strong>
                  {panel.emoji ?? '🧾'} {panel.label}
                </strong>
                <span className="code-chip">{panel.id}</span>
              </div>
              <p>{panel.description}</p>
              <div className="chip-row">
                <span className="info-chip">{describePanelMode(panel.mode)}</span>
                <span className="info-chip">{describePublishMode(panel.publishMode)}</span>
              </div>
              <div className="chip-row">
                {panel.caseTypeIds.map((caseTypeId) => {
                  const caseType = findCaseType(bootstrap, caseTypeId);

                  return (
                    <span key={caseTypeId} className="soft-chip">
                      {caseType?.emoji ?? '📁'} {caseType?.label ?? caseTypeId}
                    </span>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );

  const renderRecords = (): JSX.Element => (
    <div className="workspace-layout">
      <section className="surface-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">Filter</span>
            <h3>Akten durchsuchen</h3>
          </div>
        </div>
        <div className="filter-grid">
          <label className="field-label">
            <span>Suche</span>
            <input
              value={recordQuery}
              onChange={(event) => setRecordQuery(event.target.value)}
              placeholder="Name, Aktenzeichen, Tatbestand ..."
            />
          </label>
          <label className="field-label">
            <span>Aktenart</span>
            <select value={recordCaseTypeId} onChange={(event) => setRecordCaseTypeId(event.target.value)}>
              <option value="">Alle Aktenarten</option>
              {bootstrap?.caseTypes.map((caseType) => (
                <option key={caseType.id} value={caseType.id}>
                  {caseType.emoji ?? '📁'} {caseType.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="list-stack">
          {isLoadingRecords ? (
            <EmptyState title="Akten werden geladen" text="Die Ergebnisliste wird gerade aktualisiert." />
          ) : records.length ? (
            records.map((record) => (
              <button
                key={record.id}
                className={`record-row ${selectedRecordId === record.id ? 'active' : ''}`}
                type="button"
                onClick={() => setSelectedRecordId(record.id)}
              >
                <div className="record-row-main">
                  <strong>
                    {record.caseTypeEmoji} {record.subject}
                  </strong>
                  <span>{record.caseTypeLabel}</span>
                </div>
                <div className="record-row-meta">
                  <span className="code-chip">{record.id}</span>
                  <small>{formatDateTime(record.createdAt)}</small>
                </div>
              </button>
            ))
          ) : (
            <EmptyState title="Keine Treffer" text="Passe die Suche oder die Aktenart an, um Ergebnisse zu sehen." />
          )}
        </div>
      </section>

      <section className="surface-card detail-surface">
        {isLoadingRecordDetail ? (
          <EmptyState title="Akte wird geladen" text="Die Detailansicht wird aufgebaut." />
        ) : selectedRecord ? (
          <>
            <div className="detail-hero">
              <div>
                <span className="eyebrow">{selectedRecord.caseType?.label ?? selectedRecord.record.caseTypeId}</span>
                <h3>{selectedRecord.record.subject}</h3>
                <p>{selectedRecord.caseType?.description ?? 'Gespeicherte Akte mit vollständigen Feldwerten.'}</p>
              </div>
              <div className="chip-row">
                <span className="code-chip">{selectedRecord.record.id}</span>
                <span className="soft-chip">
                  {bootstrap?.terminology.suspectLabel ?? 'TV'}: {selectedRecord.record.subject}
                </span>
              </div>
            </div>

            <div className="detail-grid">
              <article className="info-card">
                <span className="info-label">{bootstrap?.terminology.creatorLabel ?? 'Bearbeiter'}</span>
                <strong>{selectedRecord.record.createdBy.displayName}</strong>
                <small>{selectedRecord.record.createdBy.tag}</small>
              </article>
              <article className="info-card">
                <span className="info-label">{bootstrap?.terminology.recordIdLabel ?? 'Aktenzeichen'}</span>
                <strong>{selectedRecord.record.id}</strong>
                <small>{formatDateTime(selectedRecord.record.createdAt)}</small>
              </article>
              <article className="info-card">
                <span className="info-label">{bootstrap?.terminology.caseTypeLabel ?? 'Aktenart'}</span>
                <strong>{selectedRecord.caseType?.label ?? selectedRecord.record.caseTypeId}</strong>
                <small>{selectedRecord.caseType?.emoji ?? '📁'} Formularvariante</small>
              </article>
              <article className="info-card">
                <span className="info-label">{bootstrap?.terminology.historyCountLabel ?? 'Vorakten'}</span>
                <strong>{selectedRecord.history.length}</strong>
                <small>Frühere Einträge zu dieser Person</small>
              </article>
            </div>

            <div className="field-grid">
              {selectedRecordFields.map((field) => (
                <article key={field.label} className="field-card">
                  <span className="field-title">{field.label}</span>
                  <p>{field.value || '/'}</p>
                </article>
              ))}
            </div>

            <section className="history-block">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Vorakten</span>
                  <h4>Frühere Einträge</h4>
                </div>
              </div>
              {selectedRecord.history.length ? (
                <div className="compact-stack">
                  {selectedRecord.history.map((entry) => (
                    <button key={entry.id} className="compact-row action-row" type="button" onClick={() => openRecord(entry.id)}>
                      <div>
                        <strong>
                          {entry.caseTypeEmoji} {entry.caseTypeLabel}
                        </strong>
                        <span>{formatDateTime(entry.createdAt)}</span>
                      </div>
                      <span className="code-chip">{entry.id}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState title="Keine Vorakten" text="Für diese Person liegen bisher keine älteren Einträge vor." />
              )}
            </section>
          </>
        ) : (
          <EmptyState title="Keine Akte ausgewählt" text="Wähle links einen Eintrag aus, um die Details zu sehen." />
        )}
      </section>
    </div>
  );

  const renderSubjects = (): JSX.Element => (
    <div className="workspace-layout">
      <section className="surface-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">TV-Suche</span>
            <h3>Personenbestand</h3>
          </div>
        </div>
        <label className="field-label">
          <span>Name oder TV-ID</span>
          <input
            value={subjectQuery}
            onChange={(event) => setSubjectQuery(event.target.value)}
            placeholder="Zum Beispiel Diego Salieri oder TV-..."
          />
        </label>

        <div className="list-stack">
          {isLoadingSubjects ? (
            <EmptyState title="TVs werden geladen" text="Die Historienliste wird aktualisiert." />
          ) : subjects.length ? (
            subjects.map((subject) => (
              <button
                key={subject.subjectId}
                className={`record-row ${selectedSubjectId === subject.subjectId ? 'active' : ''}`}
                type="button"
                onClick={() => setSelectedSubjectId(subject.subjectId)}
              >
                <div className="record-row-main">
                  <strong>{subject.subject}</strong>
                  <span>{subject.subjectId}</span>
                </div>
                <div className="record-row-meta">
                  <span className="count-badge">{subject.recordCount}</span>
                  <small>{formatDateTime(subject.lastRecordAt)}</small>
                </div>
              </button>
            ))
          ) : (
            <EmptyState title="Keine Personen gefunden" text="Passe die Suche an, um eine Historie zu öffnen." />
          )}
        </div>
      </section>

      <section className="surface-card detail-surface">
        {isLoadingSubjectDetail ? (
          <EmptyState title="Historie wird geladen" text="Die Vorakten dieser Person werden zusammengestellt." />
        ) : selectedSubject ? (
          <>
            <div className="detail-hero">
              <div>
                <span className="eyebrow">TV-Historie</span>
                <h3>{selectedSubject.subject}</h3>
                <p>Alle gespeicherten Vorgänge zu dieser Person mit direktem Sprung in die jeweilige Akte.</p>
              </div>
              <div className="chip-row">
                <span className="code-chip">{selectedSubject.subjectId}</span>
                <span className="soft-chip">{selectedSubject.history.length} Akten</span>
              </div>
            </div>

            <div className="timeline-list">
              {selectedSubject.history.map((entry) => (
                <button key={entry.id} className="timeline-item" type="button" onClick={() => openRecord(entry.id)}>
                  <div className="timeline-marker" />
                  <div className="timeline-body">
                    <div className="timeline-head">
                      <strong>
                        {entry.caseTypeEmoji} {entry.caseTypeLabel}
                      </strong>
                      <span className="code-chip">{entry.id}</span>
                    </div>
                    <span>{formatDateTime(entry.createdAt)}</span>
                    <small>{entry.createdBy.displayName}</small>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <EmptyState title="Kein TV ausgewählt" text="Wähle links eine Person aus, um die Historie zu öffnen." />
        )}
      </section>
    </div>
  );

  const renderSettings = (): JSX.Element => (
    <div className="page-stack">
      <section className="surface-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">Konfigurationshilfe</span>
            <h3>Wichtige Bereiche</h3>
          </div>
        </div>
        <div className="panel-grid">
          <article className="panel-tile">
            <strong>`branding`</strong>
            <p>Steuert Namen, Footer und Farben der Discord-Ausgabe.</p>
          </article>
          <article className="panel-tile">
            <strong>`dashboard`</strong>
            <p>Login, Ports und sichtbare Titel der Web-Oberfläche.</p>
          </article>
          <article className="panel-tile">
            <strong>`panels`</strong>
            <p>Legt Dropdowns, Buttons und Veröffentlichungsmodus im Discord fest.</p>
          </article>
          <article className="panel-tile">
            <strong>`caseTypes`</strong>
            <p>Definiert Formularfelder, Beschriftungen und Aktenarten.</p>
          </article>
          <article className="panel-tile">
            <strong>`permissions`</strong>
            <p>Regelt, welche Rollen Akten, Historien und Systemfunktionen sehen dürfen.</p>
          </article>
          <article className="panel-tile">
            <strong>`storage`</strong>
            <p>Schaltet zwischen JSON und MySQL um und hält die Speicherziele zentral.</p>
          </article>
        </div>
      </section>

      <section className="surface-card editor-surface">
        <div className="section-head">
          <div>
            <span className="eyebrow">Editor</span>
            <h3>`config.yml` direkt bearbeiten</h3>
          </div>
          <div className="chip-row">
            <span className="info-chip">{allowConfigEdit ? 'Schreibzugriff aktiv' : 'Nur Lesemodus'}</span>
            {restartRequired ? <span className="info-chip warning">Neustart empfohlen</span> : null}
          </div>
        </div>

        <p className="editor-note">
          Änderungen werden als strukturierte Daten entgegengenommen und wieder in die YAML-Konfiguration geschrieben.
          Für tiefere Änderungen an Panels, Rollen oder Aktenarten kannst du hier den kompletten Snapshot anpassen.
        </p>

        <textarea
          className="config-editor"
          value={settingsText}
          onChange={(event) => setSettingsText(event.target.value)}
          readOnly={!allowConfigEdit}
          spellCheck={false}
        />

        <div className="editor-actions">
          <button className="ghost-button" type="button" onClick={requestRefresh}>
            <span className="button-icon">
              <Icon name="refresh" />
            </span>
            Neu laden
          </button>
          <button className="primary-button" type="button" onClick={handleSaveSettings} disabled={!allowConfigEdit || isSavingSettings}>
            {isSavingSettings ? 'Speichert ...' : 'Konfiguration speichern'}
          </button>
        </div>
      </section>
    </div>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-card">
          <div className="brand-mark">
            <Icon name="overview" />
          </div>
          <div>
            <span className="eyebrow">AktenBoard</span>
            <h1>{dashboardTitle}</h1>
            <p>{dashboardSubtitle}</p>
          </div>
        </div>

        <nav className="nav-list" aria-label="Dashboard-Navigation">
          {navigationItems.map((item) => (
            <button
              key={item.id}
              className={`nav-button ${activeView === item.id ? 'active' : ''}`}
              type="button"
              onClick={() => switchView(item.id)}
            >
              <span className="nav-icon">
                <Icon name={item.icon} />
              </span>
              <span className="nav-copy">
                <strong>{item.label}</strong>
                <small>{item.caption}</small>
              </span>
            </button>
          ))}
        </nav>

        <div className="sidebar-summary">
          <MetricCard label="Akten" value={String(bootstrap?.stats.totalRecords ?? 0)} caption="Gesamte gespeicherte Vorgänge" />
          <MetricCard label="TVs" value={String(bootstrap?.stats.totalSubjects ?? 0)} caption="Eindeutige Personen im Bestand" />
        </div>

        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="user-chip-label">Angemeldet als</span>
            <strong>{viewerName}</strong>
            <small>
              {session.user?.roleIds.length ?? 0} Rollen • {canViewRecords ? 'Aktenzugriff aktiv' : 'nur Übersicht'}
            </small>
          </div>
          <div className="footer-actions">
            <button className="ghost-button" type="button" onClick={requestRefresh}>
              <span className="button-icon">
                <Icon name="refresh" />
              </span>
              Aktualisieren
            </button>
            <button className="ghost-button" type="button" onClick={handleLogout}>
              <span className="button-icon">
                <Icon name="logout" />
              </span>
              Sperren
            </button>
          </div>
          <span className="sidebar-version">Version {bootstrap?.version ?? '1.0.0'}</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="eyebrow">
              {activeView === 'overview'
                ? 'Kontrollzentrum'
                : activeView === 'records'
                  ? 'Akteneinsicht'
                  : activeView === 'subjects'
                    ? 'TV-Historien'
                    : 'Konfiguration'}
            </span>
            <h2>
              {activeView === 'overview'
                ? 'Alles Relevante auf einen Blick'
                : activeView === 'records'
                  ? 'Akte öffnen und Verlauf prüfen'
                  : activeView === 'subjects'
                    ? 'Personen und Vorakten durchsuchen'
                    : 'YAML-Konfiguration direkt pflegen'}
            </h2>
            <p>
              {activeView === 'overview'
                ? 'Schlichte Übersicht über Aktenbestand, Panels und letzte Einträge.'
                : activeView === 'records'
                  ? 'Linke Seite für die Liste, rechte Seite für den kompletten Vorgang.'
                  : activeView === 'subjects'
                    ? 'Jeder TV mit eigener Historie und schneller Rückverfolgung.'
                    : 'Änderungen landen wieder in der `config.yml` und bleiben zentral steuerbar.'}
            </p>
          </div>

          <div className="topbar-actions">
            {restartRequired ? <span className="info-chip warning">Neustart empfohlen</span> : <span className="info-chip">Live angebunden</span>}
            {isBootstrapping ? <span className="info-chip">Lädt ...</span> : null}
          </div>
        </header>

        {status ? <div className={`status-banner ${status.tone}`}>{status.text}</div> : null}
        {activeView === 'overview' ? renderOverview() : null}
        {activeView === 'records' ? renderRecords() : null}
        {activeView === 'subjects' ? renderSubjects() : null}
        {activeView === 'settings' ? renderSettings() : null}
      </main>
    </div>
  );
};
