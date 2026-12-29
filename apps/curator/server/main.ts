import { buildApp } from './app';
import { API_PORT, loadConfig, UI_PORT } from './config';
import { openDb } from './db';
import { createMusicBrainzClient } from './musicbrainz';

const config = loadConfig();
const db = openDb(config.dbPath);
const musicBrainz = config.contactUrl
  ? createMusicBrainzClient({ db, contactUrl: config.contactUrl })
  : null;
const app = buildApp({ db, musicBrainz, targets: config.targets });

await app.listen({ host: '127.0.0.1', port: API_PORT });
process.stdout.write(
  `Curator API ready on http://127.0.0.1:${API_PORT}. Open http://127.0.0.1:${UI_PORT}\n`,
);
if (!musicBrainz) {
  process.stdout.write(
    'MusicBrainz search is off: set MB_CONTACT_URL in apps/curator/.env (see .env.example).\n',
  );
}
