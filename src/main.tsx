import { render } from 'preact';
import { App } from './app';
import { reportError, wasReported } from './db/errors';
import { initPwa } from './pwa';
import { initTheme } from './theme';
import './styles/tokens.css';
import './styles/base.css';
import './styles/charts.css';
import './styles/analyse.css';
import './styles/runs.css';
import './styles/calendar.css';
import './styles/review.css';
import './styles/badges.css';
import './styles/modus.css';
import './styles/goals.css';
import './styles/daynote.css';
import './styles/befinden.css';
import './styles/sickday.css';
import './styles/heatmap.css';
import './styles/todaycheck.css';
import './styles/look.css';

// Unerwartete Fehler nie verschlucken, sondern anzeigen (bereits gemeldete nicht doppelt).
window.addEventListener('error', (e) => {
  if (!wasReported(e.error)) reportError('Unerwarteter Fehler', e.error ?? e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  if (!wasReported(e.reason)) reportError('Unerwarteter Fehler', e.reason);
});

initTheme();
initPwa();
render(<App />, document.getElementById('app')!);
