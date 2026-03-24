import 'dotenv/config';
import { startApplication } from './start-application.js';

void startApplication().catch((error) => {
  console.error('Start fehlgeschlagen:', error);
  process.exitCode = 1;
});
