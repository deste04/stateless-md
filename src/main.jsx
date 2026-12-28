import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Eye, Link2, NotebookPen, Pencil} from 'lucide-react';
import {AppShell} from '@astryxdesign/core/AppShell';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {LayerProvider} from '@astryxdesign/core/Layer';
import itIT from '@astryxdesign/core/locales/it-IT.generated.js';
import {Markdown} from '@astryxdesign/core/Markdown';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {TextArea} from '@astryxdesign/core/TextArea';
import {Theme} from '@astryxdesign/core/theme';
import {useToast} from '@astryxdesign/core/Toast';
import {TopNav, TopNavHeading} from '@astryxdesign/core/TopNav';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {decode, encode} from './codec.js';
import './style.css';

const LONG_LINK = 2000;

const linkFor = hash => location.href.split('#')[0] + (hash && `#${hash}`);

// I link interni alla nota (#titolo) cambierebbero l'hash, cioè la nota stessa.
function onLinkClick(href) {
  if (!href.startsWith('#')) return;
  document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView();
  return false;
}

function App() {
  const [text, setText] = useState('');
  const [link, setLink] = useState(location.href);
  const [mode, setMode] = useState('write');
  const [isBroken, setIsBroken] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const version = useRef(0); // scarta i risultati asincroni superati
  const urlTimer = useRef();
  const toast = useToast();
  const isNarrow = useMediaQuery('(max-width: 480px)');

  useEffect(() => {
    async function open() {
      const current = ++version.current;
      clearTimeout(urlTimer.current);
      let note = '';
      let broken = false;
      try {
        note = await decode(location.hash.slice(1));
      } catch {
        broken = true;
      }
      if (current !== version.current) return;
      setText(note);
      setLink(location.href);
      setIsBroken(broken);
      setMode(note ? 'preview' : 'write');
      setIsReady(true);
    }
    open();
    addEventListener('hashchange', open);
    return () => removeEventListener('hashchange', open);
  }, []);

  async function edit(value) {
    const current = ++version.current;
    setText(value);
    setIsBroken(false);
    const next = linkFor(await encode(value));
    if (current !== version.current) return;
    setLink(next);
    // Safari blocca più di 100 replaceState ogni 30 secondi
    clearTimeout(urlTimer.current);
    urlTimer.current = setTimeout(() => history.replaceState(null, '', next), 400);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast({body: 'Link copiato'});
    } catch {
      toast({type: 'error', body: 'Copia non riuscita, usa il link nella barra degli indirizzi'});
    }
  }

  return (
    <AppShell
      variant="surface"
      height="fill"
      contentPadding={4}
      mobileNav={false}
      banner={
        link.length > LONG_LINK &&
        !isBroken && (
          <Banner
            status="warning"
            container="section"
            title={`Il link è lungo ${link.length.toLocaleString('it')} caratteri`}
            description="Alcune chat potrebbero tagliarlo. Provalo prima di condividerlo."
          />
        )
      }
      topNav={
        <TopNav
          label="Barra principale"
          heading={<TopNavHeading logo={<NotebookPen size={22} aria-hidden />} logoLabel="stateless-md" />}
          centerContent={
            <SegmentedControl label="Vista" value={mode} onChange={setMode}>
              <SegmentedControlItem
                value="write"
                label="Scrivi"
                isLabelHidden={isNarrow}
                icon={<Pencil size={16} aria-hidden />}
              />
              <SegmentedControlItem
                value="preview"
                label="Anteprima"
                isLabelHidden={isNarrow}
                icon={<Eye size={16} aria-hidden />}
              />
            </SegmentedControl>
          }
          endContent={
            <Button
              variant="primary"
              label="Copia link"
              isIconOnly={isNarrow}
              icon={<Link2 size={16} aria-hidden />}
              isDisabled={!text}
              onClick={copy}
            />
          }
        />
      }>
      {isReady && (
        <div className="page">
          {isBroken && (
            <Banner
              status="error"
              title="Questo link non è valido"
              description="Forse è stato tagliato. Fattelo rimandare, oppure scrivi una nuova nota."
            />
          )}
          {mode === 'write' ? (
            <TextArea
              label="Nota in Markdown"
              isLabelHidden
              placeholder="Inizia a scrivere"
              value={text}
              onChange={edit}
              hasAutoFocus
              width="100%"
              controlClassName="editor"
            />
          ) : (
            <Markdown onLinkClick={onLinkClick}>{text || 'La nota è vuota'}</Markdown>
          )}
        </div>
      )}
    </AppShell>
  );
}

createRoot(document.getElementById('root')).render(
  <Theme theme={neutralTheme}>
    <InternationalizationProvider locale="it-IT" messages={{'it-IT': itIT}}>
      <LayerProvider>
        <App />
      </LayerProvider>
    </InternationalizationProvider>
  </Theme>,
);
