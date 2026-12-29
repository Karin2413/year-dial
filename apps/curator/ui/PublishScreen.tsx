import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type PublishPreview, type PublishResult } from './api';

interface Props {
  onPublished: () => void;
}

function Changes({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <details>
      <summary>
        {label}: {items.length}
      </summary>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </details>
  );
}

export function PublishScreen({ onPublished }: Props) {
  const [preview, setPreview] = useState<PublishPreview | null>(null);
  const [result, setResult] = useState<PublishResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .publishPreview()
      .then((next) => {
        setPreview(next);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof ApiError ? e : new ApiError(String(e), [])));
  }, []);

  useEffect(load, [load]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.publish());
      onPublished();
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(String(e), []));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="publish-heading">
      <h2 id="publish-heading">Publish</h2>
      <p className="muted">
        Writes the approved songs to <code>library-site/v1/</code> and the app’s seed library in{' '}
        <code>apps/mobile/assets/library/</code>. Nothing goes online until you commit and push.
      </p>

      {error && (
        <div role="alert" className="error">
          <p>{error.message}</p>
          {error.problems.length > 0 && error.problems[0] !== error.message && (
            <ul>
              {error.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {result && (
        <div role="status" className="notice">
          <p>
            Published library version <strong>{result.libraryVersion}</strong> (
            {result.files.length} files written).
          </p>
          <p>
            Next: commit and push <code>library-site</code>, <code>apps/mobile/assets/library</code>{' '}
            and <code>apps/curator/data/curator.db</code>.
          </p>
        </div>
      )}

      {preview && (
        <>
          {preview.problems.length > 0 && (
            <div className="problems">
              <p>Fix these first:</p>
              <ul>
                {preview.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.categories.length > 0 && (
            <table>
              <caption className="visually-hidden">Changes per category</caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Songs</th>
                  <th scope="col">Version</th>
                  <th scope="col">Changes</th>
                </tr>
              </thead>
              <tbody>
                {preview.categories.map((c) => {
                  const same = c.version === c.oldVersion;
                  return (
                    <tr key={c.id}>
                      <td>{c.title}</td>
                      <td>{c.songCount}</td>
                      <td>
                        {same ? `v${c.version}, unchanged` : `v${c.oldVersion} → v${c.version}`}
                      </td>
                      <td>
                        {same && 'None'}
                        <Changes label="Added" items={c.added} />
                        <Changes label="Removed" items={c.removed} />
                        <Changes label="Changed" items={c.changed} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {preview.empty.length > 0 && (
            <p className="muted">
              Not published yet (no approved songs): {preview.empty.join(', ')}.
            </p>
          )}
          {preview.uncategorized > 0 && (
            <p className="muted">
              {preview.uncategorized} approved song{preview.uncategorized === 1 ? ' is' : 's are'}{' '}
              in no category and won’t be published.
            </p>
          )}

          <div className="actions">
            <button
              type="button"
              disabled={busy || !preview.hasChanges || preview.problems.length > 0}
              onClick={run}
            >
              {busy ? 'Publishing…' : `Publish as ${preview.libraryVersion}`}
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={load}>
              Refresh
            </button>
          </div>
          {!preview.hasChanges && preview.problems.length === 0 && (
            <p>Nothing changed since the last publish.</p>
          )}
        </>
      )}
    </section>
  );
}
