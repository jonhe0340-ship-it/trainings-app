import { useEffect, useRef, useState } from 'preact/hooks';
import { STORE_LABELS, parseBackup } from '../../db/backup';
import type { ParsedBackup } from '../../db/backup';
import { createBackupFile, getSnapshots, importBackup, markBackupDone, restoreSnapshot, snapshotToFile } from '../../db/backupActions';
import { reportError, wasReported } from '../../db/errors';
import { ensurePersistence, getPersistState, subscribePersist } from '../../db/persist';
import type { PersistState } from '../../db/persist';
import { loadSettings } from '../../db/repo';
import type { StoreName } from '../../db/schema';
import type { Snapshot } from '../../db/snapshots';
import { daysSince } from '../../domain/backupReminder';
import { formatNumeric, formatTime, toDateKey } from '../../domain/dates';
import { useQuery } from '../../hooks/useQuery';
import { setThemePref } from '../../theme';
import { Banner, Button, Card, Loading, PageHeader, Section } from '../../ui/components';
import { canShareFiles, downloadFile, shareFile } from '../../ui/files';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';

function usePersistState(): PersistState {
  const [state, setState] = useState(getPersistState);
  useEffect(() => subscribePersist(setState), []);
  return state;
}

function agoText(days: number): string {
  if (days === 0) return 'heute';
  if (days === 1) return 'vor 1 Tag';
  return `vor ${days} Tagen`;
}

function formatMoment(ms: number): string {
  return `${formatNumeric(toDateKey(new Date(ms)))}, ${formatTime(ms)}`;
}

const PERSIST_TEXT: Record<PersistState, { tone: 'info' | 'warn'; title: string; text: string }> = {
  granted: {
    tone: 'info',
    title: 'Dauerhaft gespeichert',
    text: 'Safari löscht die Daten dieser App nicht automatisch.',
  },
  denied: {
    tone: 'warn',
    title: 'Dauerhafter Speicher nicht bestätigt',
    text: 'Safari hat den dauerhaften Speicher (noch) nicht zugesagt. Nutze die App über „Zum Home-Bildschirm“ und mach regelmäßig Backups.',
  },
  unsupported: {
    tone: 'warn',
    title: 'Dauerhafter Speicher nicht verfügbar',
    text: 'Dieser Browser kann keinen dauerhaften Speicher zusagen. Mach regelmäßig Backups.',
  },
  unknown: { tone: 'info', title: 'Speicher wird geprüft …', text: '' },
};

function Counts({ counts }: { counts: Partial<Record<StoreName, number>> }) {
  const rows = (Object.entries(counts) as Array<[StoreName, number]>).filter(([name, n]) => n > 0 && name !== 'settings');
  if (rows.length === 0) return <p class="hint">Keine Einträge.</p>;
  return (
    <ul class="count-list">
      {rows.map(([name, n]) => (
        <li key={name}>
          <span>{STORE_LABELS[name]}</span>
          <strong>{n}</strong>
        </li>
      ))}
    </ul>
  );
}

type Pending = { kind: 'import'; parsed: ParsedBackup } | { kind: 'restore'; snapshot: Snapshot };

export function Daten() {
  const { data: settings } = useQuery('settings', loadSettings);
  const persist = usePersistState();
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const shareSupported = canShareFiles();
  // Safari erlaubt das Teilen nur unmittelbar nach dem Tippen. Deshalb liegt die Backup-Datei
  // schon bereit (und wird nach jeder Datenänderung neu erstellt).
  const prepared = useQuery('backupFile', () => createBackupFile());

  const reloadSnapshots = () =>
    getSnapshots().then(setSnapshots, () => setSnapshots([]));

  useEffect(() => {
    void reloadSnapshots();
  }, []);

  if (!settings) return <Loading />;

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (err) {
      // Datenbankfehler sind bereits gemeldet; alles andere hier melden.
      if (!wasReported(err)) reportError('Aktion fehlgeschlagen.', err);
    } finally {
      setBusy(false);
    }
  };

  const shareBackup = () =>
    run(async () => {
      const file = prepared.data?.file;
      if (!file) return;
      const result = await shareFile(file); // ohne vorheriges await, sonst verweigert Safari
      if (result === 'cancelled') return;
      if (result === 'unsupported') downloadFile(file);
      await markBackupDone();
      setMessage(result === 'shared' ? 'Backup erstellt und geteilt.' : 'Backup heruntergeladen.');
    });

  const downloadBackup = () =>
    run(async () => {
      const { file } = await createBackupFile();
      downloadFile(file);
      await markBackupDone();
      setMessage('Backup heruntergeladen.');
    });

  const onFileChosen = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setImportError(null);
    setMessage(null);
    try {
      const result = parseBackup(await file.text());
      if (result.ok) setPending({ kind: 'import', parsed: result.value });
      else setImportError(result.error);
    } catch (err) {
      setImportError('Die Datei konnte nicht gelesen werden.');
      reportError('Datei konnte nicht gelesen werden.', err);
    }
  };

  const confirmPending = () =>
    run(async () => {
      if (!pending) return;
      if (pending.kind === 'import') await importBackup(pending.parsed);
      else await restoreSnapshot(pending.snapshot);
      setPending(null);
      const s = await loadSettings();
      setThemePref(s.theme);
      setMessage(
        pending.kind === 'import'
          ? 'Backup eingespielt. Der vorherige Stand liegt als Sicherheitskopie bereit.'
          : 'Sicherheitskopie wiederhergestellt. Der vorherige Stand liegt ebenfalls als Sicherheitskopie bereit.',
      );
      await reloadSnapshots();
    });

  const exportSnapshot = (s: Snapshot) =>
    run(async () => {
      const file = snapshotToFile(s);
      const result = await shareFile(file);
      if (result === 'unsupported') downloadFile(file);
    });

  const p = PERSIST_TEXT[persist];
  const now = Date.now();

  return (
    <main class="screen">
      <PageHeader title="Daten & Backup" back={{ path: 'mehr', label: 'Mehr' }} />

      {message && (
        <Banner tone="info" icon="check" title={message} />
      )}

      <Section title="Speicher">
        <Banner tone={p.tone} icon="shield" title={p.title} action={persist === 'denied' ? <Button onClick={() => void ensurePersistence()}>Erneut anfragen</Button> : undefined}>
          {p.text}
        </Banner>
      </Section>

      <Section
        title="Backup"
        footer="Das Backup ist eine JSON-Datei mit allen Daten. Sichere sie z. B. über „In Dateien sichern“ in iCloud Drive."
      >
        <Card class="pad stack">
          <p class="backup-status" data-testid="last-backup">
            {settings.lastBackupAt === null
              ? 'Noch kein Backup erstellt.'
              : `Letztes Backup: ${formatMoment(settings.lastBackupAt)} (${agoText(daysSince(settings.lastBackupAt, now))})`}
          </p>
          {shareSupported && (
            <Button variant="primary" icon="share" block disabled={busy || !prepared.data || prepared.loading} onClick={shareBackup}>
              Backup teilen / sichern
            </Button>
          )}
          <Button variant={shareSupported ? 'secondary' : 'primary'} icon="download" block disabled={busy} onClick={downloadBackup}>
            Backup exportieren
          </Button>
        </Card>
      </Section>

      <Section title="Wiederherstellen" footer="Vor dem Einspielen wird der aktuelle Stand automatisch als Sicherheitskopie abgelegt.">
        <Card class="pad stack">
          <Button icon="upload" block disabled={busy} onClick={() => fileInput.current?.click()}>
            Backup importieren …
          </Button>
          <input ref={fileInput} type="file" accept="application/json,.json" class="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={onFileChosen} data-testid="import-input" />
          {importError && (
            <Banner tone="danger" title="Import nicht möglich">
              {importError}
            </Banner>
          )}
        </Card>
      </Section>

      <Section title="Automatische Sicherheitskopien" footer="Entstehen vor jedem Datenbank-Update, Import und jeder Wiederherstellung. Die letzten 5 bleiben erhalten.">
        <Card class="snapshot-list">
          {snapshots === null && <Loading />}
          {snapshots?.length === 0 && <p class="hint pad">Noch keine Sicherheitskopien.</p>}
          {snapshots?.map((s) => (
            <div class="snapshot-row" key={s.id}>
              <div class="snapshot-info">
                <Icon name="history" size={20} />
                <div>
                  <strong>{s.reason}</strong>
                  <span>
                    {formatMoment(s.createdAt)} · {s.backup.counts.entries ?? 0} Einträge
                  </span>
                </div>
              </div>
              <div class="snapshot-actions">
                <Button icon={shareSupported ? 'share' : 'download'} disabled={busy} onClick={() => exportSnapshot(s)}>
                  {shareSupported ? 'Teilen' : 'Laden'}
                </Button>
                <Button disabled={busy} onClick={() => setPending({ kind: 'restore', snapshot: s })}>
                  Wiederherstellen
                </Button>
              </div>
            </div>
          ))}
        </Card>
      </Section>

      {pending && (
        <Sheet title={pending.kind === 'import' ? 'Backup einspielen?' : 'Sicherheitskopie wiederherstellen?'} onClose={() => setPending(null)}>
          <p>
            {pending.kind === 'import'
              ? `Backup vom ${formatMoment(Date.parse(pending.parsed.exportedAt))}.`
              : `${pending.snapshot.reason} vom ${formatMoment(pending.snapshot.createdAt)}.`}
          </p>
          <Counts counts={pending.kind === 'import' ? pending.parsed.counts : pending.snapshot.backup.counts} />
          <Banner tone="warn" title="Ersetzt alle aktuellen Daten">
            Dein jetziger Stand wird vorher automatisch als Sicherheitskopie gespeichert.
          </Banner>
          <div class="sheet-actions">
            <Button variant="primary" block disabled={busy} onClick={confirmPending}>
              {pending.kind === 'import' ? 'Jetzt einspielen' : 'Jetzt wiederherstellen'}
            </Button>
            <Button block disabled={busy} onClick={() => setPending(null)}>
              Abbrechen
            </Button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
