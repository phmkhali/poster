import { useState } from 'react';
import { formatOf, type FormatId } from '../core/model';
import { createProject, notify, openProject, removeProject, useStore } from '../core/store';
import { Editor } from './Editor';
import { Icons } from './icons';
import { FormatPicker } from './Panels';
import { SlideView } from './SlideView';

export function App() {
  const { ready, project, notice } = useStore();
  if (!ready) return null;
  return (
    <>
      {project ? <Editor key={project.id} /> : <Home />}
      {notice && (
        <div className="notice" role="alert">
          <p>{notice}</p>
          <button type="button" className="icon" aria-label="Close message" onClick={() => notify(null)}><Icons.close /></button>
        </div>
      )}
    </>
  );
}

const LAST_FORMAT = 'poster-format';

function Home() {
  const { projects } = useStore();
  const [format, setFormat] = useState<FormatId>(() => formatOf(localStorage.getItem(LAST_FORMAT) as FormatId).id);
  const [deleting, setDeleting] = useState<string | null>(null);
  return (
    <main className="home">
      <h1>POSTer</h1>
      <section aria-labelledby="new-title">
        <h2 id="new-title">New carousel</h2>
        <FormatPicker value={format} onPick={(id) => { setFormat(id); localStorage.setItem(LAST_FORMAT, id); }} />
        <button type="button" className="main" onClick={() => createProject(format)}>Start</button>
      </section>
      {projects.length > 0 && (
        <section aria-labelledby="saved-title">
          <h2 id="saved-title">Your carousels</h2>
          <ul className="projects">
            {projects.map((p) => {
              const size = formatOf(p.format);
              return (
                <li key={p.id}>
                  <button type="button" className="project" onClick={() => openProject(p.id)}>
                    <span className="project-strip">
                      {p.slides.slice(0, 5).map((slide) => <SlideView key={slide.id} slide={slide} size={size} scale={112 / size.height} small />)}
                    </span>
                    <span><b>{p.name}</b> {p.slides.length} {p.slides.length === 1 ? 'slide' : 'slides'}, {p.format}</span>
                  </button>
                  {deleting === p.id ? (
                    <span className="confirm">Delete for good?
                      <button type="button" className="danger" onClick={() => { setDeleting(null); void removeProject(p.id); }}>Delete</button>
                      <button type="button" onClick={() => setDeleting(null)}>Keep</button>
                    </span>
                  ) : (
                    <button type="button" className="icon" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p.id)}><Icons.trash /></button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="hint">Carousels are saved only in this browser. Clearing its website data deletes them.</p>
        </section>
      )}
    </main>
  );
}
