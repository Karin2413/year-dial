import Fastify, { type FastifyInstance } from 'fastify';
import { API_PORT, UI_PORT } from './config';
import { all, type Db } from './db';

export interface AppDeps {
  db: Db;
}

const LOCAL_HOSTS = ['127.0.0.1', 'localhost'].flatMap((host) =>
  [API_PORT, UI_PORT].map((port) => `${host}:${port}`),
);
const LOCAL_ORIGINS = LOCAL_HOSTS.map((host) => `http://${host}`);

/** Thrown for bad input. Answered with status 400 and the list of problems. */
export class BadRequestError extends Error {
  constructor(
    message: string,
    readonly problems: string[] = [message],
  ) {
    super(message);
  }
}

export class NotFoundError extends Error {}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { db } = deps;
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
    const status = (error as { statusCode?: number }).statusCode;
    if (status !== undefined && status >= 400 && status < 500) {
      return reply.code(status).send({ error: (error as Error).message });
    }
    console.error(error);
    return reply.code(500).send({ error: 'Something went wrong. See the terminal for details.' });
  });

  app.get('/api/categories', async () =>
    all(db, 'SELECT id, title, description, version FROM categories ORDER BY sort_order'),
  );

  return app;
}
