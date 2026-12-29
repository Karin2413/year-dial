import { useEffect, useState } from 'react';
import { CATEGORY_TARGET, type SongStatus } from '../shared/rules';
import { api, type CategorySummary, type SongListItem } from './api';

interface Props {
  categories: CategorySummary[];
  onOpen: (id: string) => void;
}

const STATUS_LABELS: Record<SongStatus, string> = {
  draft: 'Draft',
  approved: 'Approved',
  retired: 'Retired',
};

export function SongList({ categories, onOpen }: Props) {
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<SongStatus | ''>('');
  const [q, setQ] = useState('');
  const [songs, setSongs] = useState<SongListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api
      .songs({ category, status, q })
      .then((list) => current && (setSongs(list), setError(null)))
      .catch((e: Error) => current && setError(e.message));
    return () => {
      current = false;
    };
  }, [category, status, q]);

  const titles = new Map(categories.map((c) => [c.id, c.title]));

  return (
    <section aria-labelledby="songs-heading">
      <h2 id="songs-heading">Songs</h2>

      <ul className="counts" aria-label="Approved songs per category">
        {categories.map((c) => (
          <li key={c.id}>
            <strong>{c.title}</strong>
            <span>
              {c.approved} / {CATEGORY_TARGET} approved
              {c.drafts > 0 && `, ${c.drafts} draft${c.drafts === 1 ? '' : 's'}`}
            </span>
            <progress max={CATEGORY_TARGET} value={Math.min(c.approved, CATEGORY_TARGET)} />
          </li>
        ))}
      </ul>

      <div className="filters">
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value as SongStatus | '')}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Find
          <input
            type="search"
            value={q}
            placeholder="Title or artist"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {songs && songs.length === 0 && <p>No songs match. Add one with “Add song”.</p>}
      {songs && songs.length > 0 && (
        <table>
          <caption className="visually-hidden">{songs.length} songs</caption>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Artist</th>
              <th scope="col">Year</th>
              <th scope="col">Links</th>
              <th scope="col">Categories</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {songs.map((song) => (
              <tr key={song.id}>
                <td>
                  <button type="button" className="link" onClick={() => onOpen(song.id)}>
                    {song.title}
                  </button>
                </td>
                <td>{song.artist}</td>
                <td>
                  {song.year ?? '—'}
                  {song.year !== null && !song.yearVerified && ' (not verified)'}
                </td>
                <td>{song.linkCount}</td>
                <td>{song.categories.map((id) => titles.get(id) ?? id).join(', ')}</td>
                <td>
                  <span className={`badge ${song.status}`}>{STATUS_LABELS[song.status]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
