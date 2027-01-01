import { useRef, useState } from 'react';
import { Icons } from './icons';

/** A name that turns into a text field when you click it. */
export function NameField({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const open = useRef(false);
  const finish = (next: string | null) => {
    // Closing the field also makes it lose focus, which must not count as a second answer.
    if (!open.current) return;
    open.current = false;
    if (next !== null) onRename(next);
    setEditing(false);
  };
  if (!editing) {
    return (
      <button type="button" className="name" aria-label={`Rename ${name}`} onClick={() => { open.current = true; setEditing(true); }}>
        <b>{name}</b><Icons.pencil />
      </button>
    );
  }
  return (
    <input className="name-input" aria-label="Carousel name" defaultValue={name} maxLength={60} autoFocus enterKeyHint="done" autoComplete="off"
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(event.currentTarget.value);
        if (event.key === 'Escape') finish(null);
      }}
      onBlur={(event) => finish(event.target.value)} />
  );
}
