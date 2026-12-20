import { loadSettings, saveSetting } from '../../db/repo';
import type { ThemePref } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { setThemePref } from '../../theme';
import { Card, Loading, PageHeader, Section, Segmented } from '../../ui/components';

const OPTIONS = [
  { value: 'system', label: 'System', icon: 'device' },
  { value: 'light', label: 'Hell', icon: 'sun' },
  { value: 'dark', label: 'Dunkel', icon: 'moon' },
] as const;

export function Darstellung() {
  const { data: settings } = useQuery('settings', loadSettings);
  if (!settings) return <Loading />;

  const change = async (value: ThemePref) => {
    setThemePref(value);
    try {
      await saveSetting('theme', value, 'Darstellung');
    } catch {
      // Fehler wird oben angezeigt.
    }
  };

  return (
    <main class="screen">
      <PageHeader title="Darstellung" back={{ path: 'mehr', label: 'Mehr' }} />
      <Section title="Farbschema" footer="„System“ folgt der Einstellung deines iPhones. Im dunklen Modus ist der Hintergrund reines Schwarz.">
        <Card class="pad">
          <Segmented<ThemePref> label="Farbschema" value={settings.theme} options={OPTIONS} onChange={change} />
        </Card>
      </Section>
    </main>
  );
}
