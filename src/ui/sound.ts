/*
 * Signalton für das Ende der Pause, erzeugt mit Web Audio (keine Audiodatei, kein Netz).
 * Safari erlaubt Ton nur nach einer Berührung: `unlockAudio` wird deshalb bei jedem Abhaken
 * eines Satzes aufgerufen. Ein Vibrieren gibt es nicht, weil Safari navigator.vibrate nicht kennt.
 */

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    // iOS: mit anderer Musik (z. B. Spotify) mischen. „playback“ würde sie stoppen; dafür schweigt der Ton bei Lautlos.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
  } catch {
    // ältere iOS-Versionen kennen das nicht
  }
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Im Handler einer Berührung aufrufen: schaltet den Ton für später frei. */
export function unlockAudio(): void {
  const c = getContext();
  if (!c) return;
  try {
    if (c.state !== 'running') void c.resume().catch(() => undefined);
    // Ein unhörbar kurzer, stummer Ton weckt die Audioausgabe von iOS endgültig auf.
    const buffer = c.createBuffer(1, 1, 22_050);
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.connect(c.destination);
    source.start(0);
  } catch {
    // Ohne Ton geht es auch: Die Anzeige zeigt das Ende der Pause deutlich.
  }
}

/** Drei kurze, helle Töne. Fehler werden verschluckt – der Ton ist nur eine Ergänzung zur Anzeige. */
export function playRestDone(): void {
  const c = getContext();
  if (!c) return;
  try {
    if (c.state !== 'running') void c.resume().catch(() => undefined);
    const start = c.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      const t = start + i * 0.22;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 2 ? 1175 : 880;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  } catch {
    // siehe oben
  }
}
