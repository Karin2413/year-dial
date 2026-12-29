import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { REPO_ROOT } from './config';
import { HEADERS_FILE } from './publish';

it('keeps the committed library-site/_headers identical to what publish writes', () => {
  expect(readFileSync(join(REPO_ROOT, 'library-site', '_headers'), 'utf8')).toBe(HEADERS_FILE);
});
