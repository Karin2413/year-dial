import { useCallback, useEffect, useState } from 'react';
import { api, type CategorySummary } from './api';
import { PublishScreen } from './PublishScreen';
import { SearchScreen } from './SearchScreen';
import { SongEditor, type EditorStart } from './SongEditor';
import { SongList } from './SongList';

type Tab = 'songs' | 'search' | 'publish';
type View = { kind: Tab } | { kind: 'edit'; start: EditorStart };

const TABS: Array<{ kind: Tab; label: string }> = [
  { kind: 'songs', label: 'Songs' },
  { kind: 'search', label: 'Add song' },
  { kind: 'publish', label: 'Publish' },
];

export function App() {
  const [view, setView] = useState<View>({ kind: 'songs' });
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [musicBrainz, setMusicBrainz] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // New songs start in the categories used last, which speeds up adding a batch.
  const [lastCategories, setLastCategories] = useState<string[]>([]);

  const refreshCategories = useCallback(() => {
    api
      .categories()
      .then((list) => {
        setCategories(list);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    refreshCategories();
    api
      .status()
      .then((status) => setMusicBrainz(status.musicBrainz))
      .catch(() => setMusicBrainz(false));
  }, [refreshCategories]);

  function go(next: View) {
    setNotice(null);
    setView(next);
  }

  function saved(message: string, wasNew: boolean, songCategories: string[]) {
    refreshCategories();
    setLastCategories(songCategories);
    // After adding a song, go straight back to search for the next one.
    setView({ kind: wasNew && musicBrainz ? 'search' : 'songs' });
    setNotice(message);
  }

  const openSong = (id: string) => go({ kind: 'edit', start: { kind: 'existing', id } });

  return (
    <>
      <header className="top">
        <h1>Year Dial curator</h1>
        <nav aria-label="Screens">
          {TABS.map((tab) => (
            <button
              key={tab.kind}
              type="button"
              className="tab"
              aria-current={view.kind === tab.kind ? 'page' : undefined}
              onClick={() => go({ kind: tab.kind })}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {view.kind === 'songs' && <SongList categories={categories} onOpen={openSong} />}
        {view.kind === 'search' && (
          <SearchScreen
            enabled={musicBrainz}
            onPick={(mbid) =>
              go({ kind: 'edit', start: { kind: 'recording', mbid, categories: lastCategories } })
            }
            onManual={() =>
              go({ kind: 'edit', start: { kind: 'manual', categories: lastCategories } })
            }
          />
        )}
        {view.kind === 'publish' && <PublishScreen onPublished={refreshCategories} />}
        {view.kind === 'edit' && (
          <SongEditor
            key={JSON.stringify(view.start)}
            start={view.start}
            categories={categories}
            onSaved={saved}
            onOpenSong={openSong}
            onCancel={() => go({ kind: 'songs' })}
          />
        )}
      </main>
    </>
  );
}
