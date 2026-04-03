import type { AppConfig, RuntimeSecrets, StorageHealth } from './types.js';

const line = (label: string, value: string): string => `  ${label.padEnd(18, ' ')} ${value}`;

export const renderBootScreen = (input: {
  appConfig: AppConfig;
  runtimeSecrets: RuntimeSecrets;
  version: string;
  storageHealth: StorageHealth;
}): string => {
  const dashboardApiUrl = input.appConfig.dashboard.publicUrl;
  const dashboardAppUrl = input.appConfig.dashboard.appUrl;

  return [
    '==============================================================',
    '   _    _    _             _             _   _      _         ',
    '  / \\  | | _| |_ ___ _ __ | |__   ___   | | | | ___| |_ __   ',
    " / _ \\ | |/ / __/ _ \\ '_ \\| '_ \\ / _ \\  | |_| |/ _ \\ | '_ \\  ",
    '/ ___ \\|   <| ||  __/ | | | | | |  __/  |  _  |  __/ | |_) | ',
    '/_/   \\_\\_|\\_\\\\__\\___|_| |_|_| |_|\\___|  |_| |_|\\___|_| .__/  ',
    '                                                      |_|      ',
    '==============================================================',
    line('Version', input.version),
    line('Konfiguration', input.runtimeSecrets.configFile),
    line('Speicher', `${input.storageHealth.driver} • ${input.storageHealth.detail}`),
    line('Dashboard API', input.appConfig.dashboard.enabled ? dashboardApiUrl : 'deaktiviert'),
    line('Dashboard App', input.appConfig.dashboard.enabled ? dashboardAppUrl : 'deaktiviert'),
    line('Panels', String(input.appConfig.panels.length)),
    line('Aktenarten', String(input.appConfig.caseTypes.length)),
    '==============================================================',
  ].join('\n');
};
