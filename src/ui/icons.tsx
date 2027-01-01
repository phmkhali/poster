import type { ReactNode } from 'react';

const icon = (paths: ReactNode) => () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
);

export const Icons = {
  back: icon(<path d="M15 5l-7 7 7 7" />),
  undo: icon(<><path d="M8 5L4 9l4 4" /><path d="M4 9h10a5.5 5.5 0 010 11h-3" /></>),
  redo: icon(<><path d="M16 5l4 4-4 4" /><path d="M20 9H10a5.5 5.5 0 000 11h3" /></>),
  layout: icon(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M4 12h16M12 12v8" /></>),
  style: icon(<><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></>),
  add: icon(<path d="M12 5v14M5 12h14" />),
  slides: icon(<><rect x="7" y="4" width="10" height="16" rx="2.5" /><path d="M3.5 7v10M20.5 7v10" /></>),
  play: icon(<path d="M8 5.5v13l10.5-6.5z" />),
  replace: icon(<><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M4 16l4.5-4 3.5 3 3-2.5 5 4" /><circle cx="15.5" cy="9.5" r="1.3" /></>),
  rotate: icon(<><path d="M19 12a7 7 0 11-2.2-5.1" /><path d="M19 3.5V8h-4.5" /></>),
  flip: icon(<><path d="M12 4v16" strokeDasharray="2.5 3" /><path d="M8.5 7.5v9L3.5 17zM15.5 7.5v9l5 .5z" /></>),
  trash: icon(<><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7" /></>),
  check: icon(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  left: icon(<path d="M19 12H5M11 6l-6 6 6 6" />),
  right: icon(<path d="M5 12h14M13 6l6 6-6 6" />),
  copy: icon(<><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 5.5a1 1 0 00-1-1h-8a2 2 0 00-2 2v8a1 1 0 001 1" /></>),
  close: icon(<path d="M6 6l12 12M18 6L6 18" />),
  sound: icon(<><path d="M4 10v4h3.5L12 18V6L7.5 10z" /><path d="M15.5 9.5a4 4 0 010 5M18 7a7.5 7.5 0 010 10" /></>),
  mute: icon(<><path d="M4 10v4h3.5L12 18V6L7.5 10z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></>),
  moon: icon(<path d="M19.5 14.5A8 8 0 019.5 4.500a8 8 0 1010 10z" />),
  sun: icon(<><circle cx="12" cy="12" r="3.8" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400" /></>),
  music: icon(<><path d="M9 17.500V6l10-2v11.500" /><circle cx="6.500" cy="17.500" r="2.500" /><circle cx="16.500" cy="15.500" r="2.500" /></>),
  musicOff: icon(<><path d="M9 17.500V10M9 6l10-2v11.500M4 4l16 16" /><circle cx="6.500" cy="17.500" r="2.500" /></>),
  pencil: icon(<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3" />),
  search: icon(<><circle cx="11" cy="11" r="6" /><path d="M15.500 15.500L20 20" /></>),
  film: () => <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3.5 2v8l6.5-4z" fill="currentColor" /></svg>,
  grip: icon(<path d="M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5" />),
};
