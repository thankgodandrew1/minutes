import { FiGlobe, FiMonitor } from 'react-icons/fi';
import { isLanguage, LANGUAGE_IDS, LANGUAGES, type Language } from '@/lib/minutes/i18n';
import { LOCAL_PREFS, useLocalPref } from './localPrefs';

/** Choices about how Minutes looks on this device. Each switch applies at once and can be flipped back. */
export default function DisplayPanel() {
  const [foresight, setForesight] = useLocalPref(LOCAL_PREFS.foresightTools, true);
  const [dataSaver, setDataSaver] = useLocalPref(LOCAL_PREFS.dataSaver, false);
  const [savedLanguage, setLanguage] = useLocalPref<Language>(LOCAL_PREFS.language, 'en');
  const language = isLanguage(savedLanguage) ? savedLanguage : 'en';
  const switches = [
    {
      name: 'data-saver',
      title: 'Data saver',
      help: 'Photos and videos wait until you open them, and videos load only when you press play. Useful on mobile data or a slow connection.',
      checked: dataSaver,
      change: setDataSaver,
    },
    {
      name: 'foresight',
      title: 'Show look-ahead tools on records',
      help: 'Future Witness and Time Bridge appear folded at the bottom of each record. Turn this off if you do not use them; the Foresight pages keep everything already saved.',
      checked: foresight,
      change: setForesight,
    },
  ];
  return (
    <section className="mn-panel mn-profile-section mn-alerts-panel" aria-labelledby="display-heading">
      <div className="mn-panel-heading">
        <h2 id="display-heading">
          <FiMonitor /> Display
        </h2>
      </div>
      <label className="mn-switch-row mn-language-row">
        <span>
          <strong>
            <FiGlobe aria-hidden="true" /> Language for menus
          </strong>
          <small>Menus and page titles. Records and everything people write stay as written.</small>
        </span>
        <select value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
          {LANGUAGE_IDS.map((id) => (
            <option key={id} value={id} lang={LANGUAGES[id].html}>
              {LANGUAGES[id].label}
            </option>
          ))}
        </select>
      </label>
      {switches.map(({ name, title, help, checked, change }) => (
        <label className="mn-switch-row" key={name}>
          <span>
            <strong>{title}</strong>
            <small>{help}</small>
          </span>
          <span className="mn-switch">
            <input type="checkbox" role="switch" checked={checked} onChange={(event) => change(event.target.checked)} />
            <i aria-hidden="true" />
          </span>
        </label>
      ))}
      <p className="mn-alerts-note">Saved on this device only.</p>
    </section>
  );
}
