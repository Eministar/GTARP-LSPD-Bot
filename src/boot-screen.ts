import type { AppConfig, RuntimeSecrets, StorageHealth } from './types.js';

const line = (label: string, value: string): string => `  ${label.padEnd(18, ' ')} ${value}`;

export const renderBootScreen = (input: {
  appConfig: AppConfig;
  runtimeSecrets: RuntimeSecrets;
  version: string;
  storageHealth: StorageHealth;
}): string => {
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
    line('Panels', String(input.appConfig.panels.length)),
    line('Aktenarten', String(input.appConfig.caseTypes.length)),
    '==============================================================',
  ].join('\n');
};
