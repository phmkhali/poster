import { useEffect, useRef, useState } from 'react';
import { MAX_SNIPPET, cutMusic, setMusic, type Music } from '../core/model';
import { addSong, edit, endSlide, slide as slideEdit } from '../core/store';
import { playMusic, searchSongs, toggleMusic, usePlayer, type Song } from '../media/music';
import { Icons } from './icons';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const IDEAS = ['cozy lofi', 'acoustic', 'jazz piano', 'summer', 'indie pop'];
const LENGTHS = [15, 30, 60];

/** Remembered while the page is open, so "Change" brings you back to the same list. */
let last: { words: string; songs: Song[] } = { words: '', songs: [] };

export function MusicSearch({ onClose, onPicked }: { onClose: () => void; onPicked: () => void }) {
  const [words, setWords] = useState(last.words);
  const [songs, setSongs] = useState(last.songs);
  const [status, setStatus] = useState<'idle' | 'busy' | 'none' | 'failed' | 'opening'>('idle');
  const dialog = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Search once the typing pauses.
  useEffect(() => {
    const query = words.trim();
    if (query === last.words) return;
    if (query.length < 2) { setSongs([]); setStatus('idle'); last = { words: query, songs: [] }; return; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setStatus('busy');
      searchSongs(query, controller.signal).then((found) => {
        last = { words: query, songs: found };
        setSongs(found);
        setStatus(found.length > 0 ? 'idle' : 'none');
      }, () => { if (!controller.signal.aborted) setStatus('failed'); });
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [words]);

  const choose = (song: Song) => {
    const music: Music = { ...song, start: 0, length: Math.min(30, song.duration) };
    // Start it here, inside the tap, because iOS refuses sound that starts later.
    playMusic(music);
    edit((p) => setMusic(p, music));
    onPicked();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus('opening');
    const music = await addSong(file);
    setStatus('idle');
    if (!music) return;
    edit((p) => setMusic(p, music));
    onPicked();
  };

  return (
    <div className="overlay music" role="dialog" aria-modal="true" aria-label="Music" ref={dialog} tabIndex={-1}>
      <header className="bar">
        <button type="button" className="icon" aria-label="Close music" onClick={onClose}><Icons.close /></button>
        <h2>Music</h2>
      </header>
      <div className="music-body">
        <label className="search"><Icons.search />
          <input type="search" placeholder="Search songs or artists" aria-label="Search songs or artists" value={words} enterKeyHint="search" autoComplete="off" autoCorrect="off"
            onChange={(event) => setWords(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        </label>
        {words.trim().length < 2 && (
          <div className="ideas">{IDEAS.map((idea) => <button key={idea} type="button" className="pill" onClick={() => setWords(idea)}>{idea}</button>)}</div>
        )}
        <p role="status" className={status === 'failed' ? 'error' : undefined}>
          {{ idle: '', busy: 'Looking for songs…', none: 'No songs found. Try other words, or use your own file.', failed: 'The song search can’t be reached. Check your connection, or use your own file.', opening: 'Opening your song…' }[status]}
        </p>
        <ul className="songs">
          {songs.map((song) => (
            <li key={song.trackId}>
              <button type="button" onClick={() => choose(song)}>
                <span className="cover">{song.artwork ? <img src={song.artwork} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} /> : null}<Icons.music /></span>
                <span><b>{song.title}</b><small>{song.artist}</small></span>
                <small>{clock(song.duration)}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <footer className="music-foot">
        <button type="button" className="quiet" disabled={status === 'opening'} onClick={() => picker.current!.click()}>Use my own song file</button>
        <p className="hint">Songs are by independent artists on <a href="https://audius.co" target="_blank" rel="noreferrer">Audius</a>, which receives your search words. Its <a href="https://audius.co/legal/privacy-policy" target="_blank" rel="noreferrer">privacy policy</a> and <a href="https://audius.co/legal/api-terms" target="_blank" rel="noreferrer">terms</a> apply.</p>
        <input ref={picker} type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" hidden data-testid="song-picker" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void onFile(file); }} />
      </footer>
    </div>
  );
}

export function MusicPanel({ music, onChange, onRemove }: { music: Music; onChange: () => void; onRemove: () => void }) {
  const player = usePlayer();
  const room = music.duration - music.length;
  const cut = (patch: { start?: number; length?: number }) => (p: Parameters<typeof setMusic>[0]) => (p.music ? setMusic(p, cutMusic(p.music, patch)) : p);
  const lengths = LENGTHS.filter((length) => length < music.duration);
  const longest = Math.min(MAX_SNIPPET, music.duration);
  return (
    <>
      <div className="song">
        <span className="cover">{music.artwork ? <img src={music.artwork} alt="" onError={(event) => { event.currentTarget.hidden = true; }} /> : null}<Icons.music /></span>
        <span className="song-text">{music.link ? <a href={music.link} target="_blank" rel="noreferrer"><b>{music.title}</b></a> : <b>{music.title}</b>}<small>{music.artist}</small></span>
        <button type="button" className="pill" onClick={onChange}>Change</button>
        <button type="button" className="icon" aria-label="Remove music" onClick={() => { edit((p) => setMusic(p, null)); onRemove(); }}><Icons.trash /></button>
      </div>
      <div className="snippet" style={{ '--part': `${Math.max(9, music.length / music.duration * 100)}%` } as React.CSSProperties}>
        <svg viewBox="0 0 160 20" preserveAspectRatio="none" aria-hidden="true">
          {music.peaks
            ? music.peaks.map((peak, i) => <rect key={i} x={i + 0.15} width="0.7" y={10 - peak * 9} height={Math.max(0.8, peak * 18)} />)
            : <rect x="0" y="9" width="160" height="2" />}
        </svg>
        <input type="range" aria-label="Where the snippet starts" min={0} max={Math.max(room, 0.01)} step={0.5} value={music.start} disabled={room < 0.5}
          aria-valuetext={`From ${clock(music.start)} to ${clock(music.start + music.length)}`}
          onChange={(event) => slideEdit(cut({ start: Number(event.target.value) }))}
          onPointerUp={endSlide} onPointerCancel={endSlide} onKeyUp={endSlide} onBlur={endSlide} />
      </div>
      <div className="song-row">
        <span>{clock(music.start)} to {clock(music.start + music.length)}</span>
        <span className="lengths" role="group" aria-label="Snippet length">
          {[...new Set([...lengths, longest])].filter((l) => l <= longest).map((length) => (
            <button key={length} type="button" aria-pressed={Math.abs(music.length - length) < 0.05} onClick={() => edit(cut({ length }))}>{Math.round(length)} s</button>
          ))}
        </span>
      </div>
      {player.failed ? <p className="error hint" role="alert">This song doesn’t play right now. Pick another one.</p>
        : player.blocked ? <button type="button" className="quiet" onClick={toggleMusic}>Play the snippet</button>
          : <p className="hint">Drag the window to pick the part you like. The music isn’t in the exported files, so add the song in Instagram when you post.</p>}
    </>
  );
}
