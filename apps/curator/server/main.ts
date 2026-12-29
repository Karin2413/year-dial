import { buildApp } from './app';
import { API_PORT, loadConfig, UI_PORT } from './config';
import { openDb } from './db';

const config = loadConfig();
const db = openDb(config.dbPath);
const app = buildApp({ db });

await app.listen({ host: '127.0.0.1', port: API_PORT });
process.stdout.write(
  `Curator API ready on http://127.0.0.1:${API_PORT}. Open http://127.0.0.1:${UI_PORT}\n`,
);
