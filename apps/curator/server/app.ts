import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { API_PORT, UI_PORT } from './config';
import { type Db } from './db';
import { BadRequestError, ConflictError, NotFoundError } from './errors';
import {
  extractLinks,
  MusicBrainzError,
  suggestYear,
  summarize,
  type MusicBrainzClient,
} from './musicbrainz';
import { previewPublish, publish, type PublishTargets } from './publish';
import {
  categorySummaries,
  createSong,
  getSong,
  listSongs,
  parseSongInput,
  setStatus,
  songIdForMbid,
  updateSong,
} from './songs';

export interface AppDeps {
  db: Db;
  /** Null when MB_CONTACT_URL is not set: search is then switched off. */
  musicBrainz: MusicBrainzClient | null;
  /** Where publish writes the library. */
  targets: PublishTargets;
}

const LOCAL_HOSTS = ['127.0.0.1', 'localhost'].flatMap((host) =>
  [API_PORT, UI_PORT].map((port) => `${host}:${port}`),
);
const LOCAL_ORIGINS = LOCAL_HOSTS.map((host) => `http://${host}`);

const listQuerySchema = z.object({
  category: z.string().optional(),
  status: z.enum(['draft', 'approved', 'retired']).optional(),
  q: z.string().optional(),
});
const statusBodySchema = z.object({ status: z.enum(['draft', 'approved', 'retired']) });

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestError('The request is not in the expected format.');
  return result.data;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { db, musicBrainz, targets } = deps;
  const app = Fastify();

  // The server only listens on 127.0.0.1, but a web page in the same browser could still call
  // it. Refuse other host names (DNS rebinding) and writes from other sites.
  app.addHook('onRequest', async (request, reply) => {
    if (!LOCAL_HOSTS.includes(request.headers.host ?? '')) {
      return reply.code(403).send({ error: 'Unknown host' });
    }
    const origin = request.headers.origin;
    if (!['GET', 'HEAD'].includes(request.method) && origin && !LOCAL_ORIGINS.includes(origin)) {
      return reply.code(403).send({ error: 'Requests from other sites are not allowed' });
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof BadRequestError) {
      return reply.code(400).send({ error: error.message, problems: error.problems });
    }
    if (error instanceof NotFoundError) return reply.code(404).send({ error: error.message });
    if (error instanceof ConflictError) return reply.code(409).send({ error: error.message });
    if (error instanceof MusicBrainzError) {
      return reply.code(502).send({ error: error.message });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status !== undefined && status >= 400 && status < 500) {
      return reply.code(status).send({ error: (error as Error).message });
    }
    console.error(error);
    return reply.code(500).send({ error: 'Something went wrong. See the terminal for details.' });
  });

  function requireMusicBrainz(): MusicBrainzClient {
    if (!musicBrainz) {
      throw new BadRequestError(
        'MusicBrainz search is off. Set MB_CONTACT_URL in apps/curator/.env and restart.',
      );
    }
    return musicBrainz;
  }

  app.get('/api/status', async () => ({ musicBrainz: musicBrainz !== null }));

  app.get('/api/categories', async () => categorySummaries(db));

  app.get('/api/mb/search', async (request) => {
    const { q } = parse(z.object({ q: z.string() }), request.query);
    return requireMusicBrainz().searchRecordings(q);
  });

  app.get('/api/mb/recording/:mbid', async (request) => {
    const { mbid } = parse(z.object({ mbid: z.string() }), request.params);
    const recording = await requireMusicBrainz().getRecording(mbid);
    return {
      summary: summarize(recording),
      suggestion: suggestYear(recording),
      links: extractLinks(recording),
      existingSongId: songIdForMbid(db, recording.id),
    };
  });

  app.get('/api/songs', async (request) => listSongs(db, parse(listQuerySchema, request.query)));

  app.get('/api/songs/:id', async (request) => {
    const { id } = parse(z.object({ id: z.string() }), request.params);
    return getSong(db, id);
  });

  app.post('/api/songs', async (request, reply) => {
    const song = createSong(db, parseSongInput(request.body));
    return reply.code(201).send(song);
  });

  app.put('/api/songs/:id', async (request) => {
    const { id } = parse(z.object({ id: z.string() }), request.params);
    return updateSong(db, id, parseSongInput(request.body));
  });

  app.post('/api/songs/:id/status', async (request) => {
    const { id } = parse(z.object({ id: z.string() }), request.params);
    const { status } = parse(statusBodySchema, request.body);
    return setStatus(db, id, status);
  });

  app.get('/api/publish/preview', async () => previewPublish(db, targets));

  app.post('/api/publish', async () => publish(db, targets));

  return app;
}
