import { isAllowedLink, MUSIC_SERVICES, type MusicService } from '@year-dial/core';
import { useEffect, useState } from 'react';
import {
  approvalProblems,
  currentYear,
  saveProblems,
  SERVICE_LABELS,
  type SongInput,
  type SongStatus,
} from '../shared/rules';
import type { YearEvidence } from '../server/musicbrainz';
import { api, ApiError, type CategorySummary, type SongRecord } from './api';

export type EditorStart =
  | { kind: 'existing'; id: string }
  | { kind: 'recording'; mbid: string; categories: string[] }
  | { kind: 'manual'; categories: string[] };

interface Props {
  start: EditorStart;
  categories: CategorySummary[];
  onSaved: (message: string, wasNew: boolean, categories: string[]) => void;
  onOpenSong: (id: string) => void;
  onCancel: () => void;
}

interface Form {
  title: string;
  artist: string;
  year: string;
  yearVerified: boolean;
  yearEvidence: unknown;
  mbid: string | null;
  notes: string;
  links: SongInput['links'];
  categories: string[];
}

const EMPTY: Form = {
  title: '',
  artist: '',
  year: '',
  yearVerified: false,
  yearEvidence: null,
  mbid: null,
  notes: '',
  links: {},
  categories: [],
};

function toInput(form: Form): SongInput {
  const year = form.year.trim();
  return {
    title: form.title,
    artist: form.artist,
    // Not a number gives NaN, which saveProblems reports, so it is never sent.
    year: year === '' ? null : Number(year),
    yearVerified: form.yearVerified,
    yearEvidence: form.yearEvidence,
    mbid: form.mbid,
    notes: form.notes,
    links: form.links,
    categories: form.categories,
  };
}

function fromRecord(song: SongRecord): Form {
  return {
    title: song.title,
    artist: song.artist,
    year: song.year === null ? '' : String(song.year),
    yearVerified: song.yearVerified,
    yearEvidence: song.yearEvidence,
    mbid: song.mbid,
    notes: song.notes,
    links: song.links,
    categories: song.categories,
  };
}

function isEvidenceList(value: unknown): value is YearEvidence[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'object' && item !== null && 'releaseTitle' in item)
  );
}

export function SongEditor({ start, categories, onSaved, onOpenSong, onCancel }: Props) {
  const [form, setForm] = useState<Form | null>(start.kind === 'manual' ? EMPTY : null);
  const [song, setSong] = useState<SongRecord | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let current = true;
    if (start.kind === 'manual') {
      setForm({ ...EMPTY, categories: start.categories });
      return;
    }
    const load =
      start.kind === 'existing'
        ? api.song(start.id).then((record) => {
            if (!current) return;
            setSong(record);
            setForm(fromRecord(record));
          })
        : api.recording(start.mbid).then((detail) => {
            if (!current) return;
            const links: SongInput['links'] = {};
            for (const service of MUSIC_SERVICES) {
              const url = detail.links[service];
              if (url) links[service] = { url, source: 'musicbrainz' };
            }
            setExistingId(detail.existingSongId);
            setSuggestion(
              detail.suggestion.source === 'official-release'
                ? 'Suggested from the earliest official release.'
                : detail.suggestion.source === 'first-release-date'
                  ? 'No dated official release: suggested from MusicBrainz’s first release date. Check it carefully.'
                  : 'MusicBrainz has no release date. Find the year yourself.',
            );
            setForm({
              title: detail.summary.title,
              artist: detail.summary.artist,
              year: detail.suggestion.year === null ? '' : String(detail.suggestion.year),
              yearVerified: false,
              yearEvidence: detail.suggestion.evidence,
              mbid: detail.summary.mbid,
              notes: '',
              links,
              categories: start.categories,
            });
          });
    load.catch(
      (e: unknown) => current && setError(e instanceof ApiError ? e : new ApiError(String(e), [])),
    );
    return () => {
      current = false;
    };
  }, [start]);

  if (!form) {
    return error ? (
      <p role="alert" className="error">
        {error.message}
      </p>
    ) : (
      <p role="status">Loading…</p>
    );
  }

  const input = toInput(form);
  const blocking = saveProblems(input);
  const missing = approvalProblems(input);
  const status: SongStatus | null = song?.status ?? null;
  const isNew = song === null;

  function update(patch: Partial<Form>) {
    setForm((previous) => (previous ? { ...previous, ...patch } : previous));
  }

  function setLink(service: MusicService, url: string) {
    if (!form) return;
    const links = { ...form.links };
    if (url === '') delete links[service];
    else links[service] = { url, source: 'manual' };
    update({ links });
  }

  function toggleCategory(id: string, on: boolean) {
    if (!form) return;
    update({
      categories: on ? [...form.categories, id] : form.categories.filter((c) => c !== id),
    });
  }

  async function act(next: SongStatus | 'save') {
    setBusy(true);
    setError(null);
    try {
      let record = isNew ? await api.createSong(input) : await api.updateSong(song.id, input);
      if (next !== 'save' && next !== record.status) record = await api.setStatus(record.id, next);
      const verb = next === 'approved' ? 'Approved' : next === 'retired' ? 'Retired' : 'Saved';
      onSaved(`${verb} “${record.title}”.`, isNew, record.categories);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(String(e), []));
      setBusy(false);
    }
  }

  const evidence = isEvidenceList(form.yearEvidence) ? form.yearEvidence : [];

  return (
    <section aria-labelledby="editor-heading" className="editor">
      <h2 id="editor-heading">
        {isNew ? 'New song' : `Edit song`}
        {status && <span className={`badge ${status}`}>{status}</span>}
      </h2>

      {existingId && (
        <p className="notice">
          This recording is already in the library.{' '}
          <button type="button" className="link" onClick={() => onOpenSong(existingId)}>
            Open the saved song
          </button>
        </p>
      )}

      <form onSubmit={(e) => e.preventDefault()}>
        <div className="grid">
          <label>
            Title
            <input value={form.title} onChange={(e) => update({ title: e.target.value })} />
          </label>
          <label>
            Artist
            <input value={form.artist} onChange={(e) => update({ artist: e.target.value })} />
          </label>
        </div>

        <fieldset>
          <legend>Release year</legend>
          <div className="row">
            <label>
              Year
              <input
                className="year"
                inputMode="numeric"
                value={form.year}
                placeholder={`1900–${currentYear()}`}
                // A changed year has to be checked again.
                onChange={(e) => update({ year: e.target.value, yearVerified: false })}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={form.yearVerified}
                disabled={form.year.trim() === ''}
                onChange={(e) => update({ yearVerified: e.target.checked })}
              />
              Year verified (I checked this is the original release year)
            </label>
          </div>
          {suggestion && <p className="muted">{suggestion}</p>}
          {evidence.length > 0 && (
            <table className="evidence">
              <caption>Releases on MusicBrainz</caption>
              <thead>
                <tr>
                  <th scope="col">Release</th>
                  <th scope="col">Date</th>
                  <th scope="col">Country</th>
                  <th scope="col">Status</th>
                  <th scope="col">Used</th>
                </tr>
              </thead>
              <tbody>
                {evidence.map((release, index) => (
                  <tr key={index} className={release.counted ? 'counted' : undefined}>
                    <td>{release.releaseTitle}</td>
                    <td>{release.date ?? '—'}</td>
                    <td>{release.country ?? '—'}</td>
                    <td>{release.status ?? '—'}</td>
                    <td>{release.counted ? 'Yes, earliest official' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </fieldset>

        <fieldset>
          <legend>Links (at least one)</legend>
          {MUSIC_SERVICES.map((service) => {
            const link = form.links[service];
            const url = link?.url.trim() ?? '';
            const valid = url !== '' && isAllowedLink(service, url);
            const id = `link-${service}`;
            return (
              <div key={service} className="link-row">
                <label htmlFor={id}>{SERVICE_LABELS[service]}</label>
                <input
                  id={id}
                  value={link?.url ?? ''}
                  placeholder="Paste a link"
                  aria-describedby={`${id}-check`}
                  aria-invalid={url !== '' && !valid}
                  onChange={(e) => setLink(service, e.target.value)}
                />
                <span id={`${id}-check`} className={valid ? 'ok' : url ? 'bad' : 'muted'}>
                  {url === ''
                    ? 'Empty'
                    : valid
                      ? `✓ Allowed${link?.source === 'musicbrainz' ? ' (from MusicBrainz)' : ''}`
                      : `✗ Not an allowed ${SERVICE_LABELS[service]} link`}
                </span>
                {valid ? (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    Open to check
                    <span className="visually-hidden"> the {SERVICE_LABELS[service]} link</span>
                  </a>
                ) : (
                  <span />
                )}
              </div>
            );
          })}
        </fieldset>

        <fieldset>
          <legend>Categories</legend>
          <div className="row wrap">
            {categories.map((category) => (
              <label key={category.id} className="check">
                <input
                  type="checkbox"
                  checked={form.categories.includes(category.id)}
                  onChange={(e) => toggleCategory(category.id, e.target.checked)}
                />
                {category.title}
              </label>
            ))}
          </div>
          {form.categories.length === 0 && (
            <p className="muted">Without a category the song is not published.</p>
          )}
        </fieldset>

        <label>
          Notes (only for you)
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </label>

        {missing.length > 0 && (
          <div className="problems" aria-live="polite">
            <p>{status === 'approved' ? 'To keep it approved:' : 'Before approving:'}</p>
            <ul>
              {missing.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        )}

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

        <div className="actions">
          {status === 'approved' ? (
            <>
              <button
                type="button"
                disabled={busy || missing.length > 0}
                onClick={() => act('save')}
              >
                Save changes
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy || blocking.length > 0}
                onClick={() => act('draft')}
              >
                Move back to draft
              </button>
            </>
          ) : status === 'retired' ? (
            <button
              type="button"
              disabled={busy || blocking.length > 0}
              onClick={() => act('draft')}
            >
              Restore as draft
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy || missing.length > 0}
                onClick={() => act('approved')}
              >
                {isNew ? 'Save and approve' : 'Approve'}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy || blocking.length > 0}
                onClick={() => act('save')}
              >
                Save draft
              </button>
            </>
          )}
          {status !== null && status !== 'retired' && (
            <button
              type="button"
              className="secondary"
              disabled={busy || blocking.length > 0}
              onClick={() => act('retired')}
            >
              Retire
            </button>
          )}
          <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
