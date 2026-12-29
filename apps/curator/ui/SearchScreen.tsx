import { useState, type FormEvent } from 'react';
import { api, type RecordingSummary } from './api';

interface Props {
  /** Null while unknown, false when MB_CONTACT_URL is not set. */
  enabled: boolean | null;
  onPick: (mbid: string) => void;
  onManual: () => void;
}

export function SearchScreen({ enabled, onPick, onManual }: Props) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<RecordingSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setResults(await api.search(q));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="search-heading">
      <h2 id="search-heading">Add song</h2>

      {enabled === false && (
        <p className="notice">
          MusicBrainz search is off. Copy <code>apps/curator/.env.example</code> to{' '}
          <code>.env</code>, fill in <code>MB_CONTACT_URL</code> and restart. You can still add a
          song by hand.
        </p>
      )}

      <form className="search" onSubmit={search} role="search">
        <label htmlFor="mb-query">Search MusicBrainz (title and artist)</label>
        <div className="row">
          <input
            id="mb-query"
            type="search"
            value={q}
            autoFocus
            disabled={enabled === false}
            placeholder="never gonna give you up rick astley"
            onChange={(e) => setQ(e.target.value)}
          />
          <button type="submit" disabled={busy || enabled === false || !q.trim()}>
            {busy ? 'Searching…' : 'Search'}
          </button>
          <button type="button" className="secondary" onClick={onManual}>
            Add by hand
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {results && results.length === 0 && <p>No recordings found. Try other words.</p>}
      {results && results.length > 0 && (
        <ol className="results" aria-label="Search results">
          {results.map((r) => (
            <li key={r.mbid}>
              <button
                type="button"
                className="result"
                onClick={() => onPick(r.mbid)}
                aria-label={`Use ${r.title} by ${r.artist}`}
              >
                <strong>{r.title}</strong>
                {r.disambiguation && <span className="muted"> ({r.disambiguation})</span>}
                <span>{r.artist}</span>
                <span className="muted">First released: {r.firstReleaseDate ?? 'unknown'}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
