import { useLayoutEffect, useState } from 'react';
import { applyTextures } from '../art/textures';
import { formatOf, type FormatId, type Project } from '../core/model';
import { createProject, notify, openProject, removeProject, renameProject, useStore } from '../core/store';
import { toggleTheme, useTheme } from '../core/theme';
import { Cabin, Lights, Mug, Plant, ShelfCat } from './Art';
import { Editor } from './Editor';
import { Icons } from './icons';
import { NameField } from './NameField';
import { FormatPicker } from './Panels';
import { SlideView } from './SlideView';

export function App() {
  const { ready, project, notice } = useStore();
  const theme = useTheme();
  useLayoutEffect(() => applyTextures(theme), [theme]);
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
  const theme = useTheme();
  const [format, setFormat] = useState<FormatId>(() => formatOf(localStorage.getItem(LAST_FORMAT) as FormatId).id);
  return (
    <main className="home">
      <h1 className="sr-only">POSTer</h1>
      <div className="room">
        <Cabin />
        <button type="button" className="icon theme-toggle" aria-label={theme === 'day' ? 'Switch to night' : 'Switch to day'} onClick={toggleTheme}>
          {theme === 'day' ? <Icons.moon /> : <Icons.sun />}
        </button>
      </div>
      <div className="home-body">
        <section className="card" aria-labelledby="new-title">
          <h2 id="new-title">New carousel</h2>
          <FormatPicker value={format} onPick={(id) => { setFormat(id); localStorage.setItem(LAST_FORMAT, id); }} />
          <button type="button" className="main glow" onClick={() => createProject(format)}>Start</button>
        </section>
        <section className="shelves" aria-labelledby="saved-title">
          <h2 id="saved-title">Your shelf</h2>
          <Lights />
          {projects.length > 0 ? (
            <ul className="projects">{projects.map((p) => <Framed key={p.id} project={p} />)}</ul>
          ) : (
            <div className="bare">
              <div className="bare-shelf"><Plant kind="bush" /><Mug /><ShelfCat awake={false} /></div>
              <p>Nothing on the shelf yet</p>
            </div>
          )}
          <p className="hint">Carousels are saved only in this browser. Clearing its website data deletes them.</p>
        </section>
      </div>
    </main>
  );
}

/** A carousel as a framed picture on the shelf. */
function Framed({ project }: { project: Project }) {
  const [deleting, setDeleting] = useState(false);
  const size = formatOf(project.format);
  const scale = Math.min(112 / size.height, 132 / size.width);
  const edited = new Date(project.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <li>
      <div className="stand">
        <button type="button" className="framed" aria-label={`Open ${project.name}`} onClick={() => openProject(project.id)}>
          <SlideView slide={project.slides[0]!} size={size} scale={scale} small />
        </button>
      </div>
      <div className="label">
        <NameField name={project.name} onRename={(name) => renameProject(project.id, name)} />
        {deleting ? (
          <p className="confirm">Delete for good?
            <span>
              <button type="button" className="danger" onClick={() => void removeProject(project.id)}>Delete</button>
              <button type="button" onClick={() => setDeleting(false)}>Keep</button>
            </span>
          </p>
        ) : (
          <p className="facts">
            <span>{project.format}, {project.slides.length} {project.slides.length === 1 ? 'slide' : 'slides'}<br />{edited}</span>
            <button type="button" className="icon" aria-label={`Delete ${project.name}`} onClick={() => setDeleting(true)}><Icons.trash /></button>
          </p>
        )}
      </div>
    </li>
  );
}
