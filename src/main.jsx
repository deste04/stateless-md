import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {TextMorph} from 'torph/react';
import {Check, Eye, Link2, Lock, LockOpen, NotebookPen, Pencil} from 'lucide-react';
import {AppShell} from '@astryxdesign/core/AppShell';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {EmptyState} from '@astryxdesign/core/EmptyState';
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
import {VisuallyHidden} from '@astryxdesign/core/VisuallyHidden';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {decode, encode} from './codec.js';
import {callServer} from './server.js';
import {Settings} from './Settings.jsx';
import {Unlock} from './Unlock.jsx';
import './style.css';

const LONG_LINK = 2000;
const COPIED_TIME = 2000;
const SAVE_DELAY = 400; // Safari blocca più di 100 replaceState ogni 30 secondi

const PROBLEMS = {
  broken: {
    title: "Qui non c'è nessuna nota",
    description: "Il link non è valido, forse è stato tagliato. Fattelo rimandare intero da chi te l'ha mandato.",
  },
  expired: {
    title: 'Questa nota è scaduta',
    description: "Chiedi un nuovo link a chi te l'ha mandata.",
  },
  offline: {
    title: 'Non riesco ad aprire la nota',
    description: 'Il link è a posto, ma il server non risponde. Controlla la connessione e riprova.',
  },
};

const linkFor = hash => location.href.split('#')[0] + (hash && `#${hash}`);

// I link interni alla nota (#titolo) cambierebbero l'hash, cioè la nota stessa.
function onLinkClick(href) {
  if (!href.startsWith('#')) return;
  document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView();
  return false;
}

// Data, ora e fuso sono quelli del browser di chi guarda.
const formatExpiry = expires =>
  new Date(expires).toLocaleString('it', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

const LINK_ERRORS = {
  expired: 'La scadenza è già passata, scegline una nuova.',
  large: 'La nota è troppo lunga per stare in un link.',
  offline: 'Il server non risponde. Le ultime modifiche non sono nel link.',
};

function App() {
  const [text, setText] = useState('');
  const [link, setLink] = useState(location.href);
  const [mode, setMode] = useState('write');
  const [expires, setExpires] = useState();
  const [password, setPassword] = useState('');
  const [locked, setLocked] = useState(null); // nota che aspetta la password
  const [problem, setProblem] = useState(null); // 'broken' | 'expired' | 'offline'
  const [linkError, setLinkError] = useState(null); // una chiave di LINK_ERRORS
  const [isSaving, setIsSaving] = useState(false); // il link è ancora quello vecchio
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const version = useRef(0); // scarta i risultati asincroni superati
  const [isCopied, setIsCopied] = useState(false);
  const saveTimer = useRef();
  const copiedTimer = useRef();
  const toast = useToast();
  const isNarrow = useMediaQuery('(max-width: 720px)');

  useEffect(() => {
    async function open() {
      const current = ++version.current;
      clearTimeout(saveTimer.current);
      let note = {text: ''};
      let failure = null;
      try {
        note = await decode(location.hash.slice(1), callServer);
      } catch (error) {
        failure = error.reason ?? 'broken';
      }
      if (current !== version.current) return;
      setText(note.text ?? '');
      setPassword('');
      setLocked(note.locked ?? null);
      setIsSaving(false);
      setExpires(note.expires);
      setLink(location.href);
      setProblem(failure);
      setLinkError(null);
      setIsSettingsOpen(false);
      setMode(note.text ? 'preview' : 'write');
      setIsReady(true);
    }
    open();
    addEventListener('hashchange', open);
    return () => removeEventListener('hashchange', open);
  }, []);

  function edit(change) {
    const current = ++version.current;
    const note = {text, expires, password, ...change};
    setText(note.text);
    setExpires(note.expires);
    setPassword(note.password);
    setLinkError(null);
    setIsSaving(true);
    setIsCopied(false);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const next = linkFor(await encode(note.text, callServer, note));
        if (current !== version.current) return;
        setLink(next);
        setIsSaving(false);
        history.replaceState(null, '', next);
      } catch (error) {
        if (current === version.current) setLinkError(error.reason in LINK_ERRORS ? error.reason : 'offline');
      }
    }, SAVE_DELAY);
  }

  function showUnlocked(value, usedPassword) {
    setText(value);
    setPassword(usedPassword);
    setLocked(null);
    setMode('preview');
  }

  const protection = [expires && `Scade il ${formatExpiry(expires)}`, password && 'protetta da password']
    .filter(Boolean)
    .join(', ')
    .replace(/^p/, 'P');

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setIsCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setIsCopied(false), COPIED_TIME);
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
        !problem && (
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
          centerContent={!problem && !locked && (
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
          )}
          endContent={!problem && !locked && (
            <div className="nav-actions">
              <Button
                label={protection ? 'Protetta' : 'Proteggi'}
                variant={protection ? 'secondary' : 'ghost'}
                className={protection ? 'is-protected' : undefined}
                isIconOnly={isNarrow}
                icon={protection ? <Lock size={16} aria-hidden /> : <LockOpen size={16} aria-hidden />}
                onClick={() => setIsSettingsOpen(true)}>
                <TextMorph>{protection ? 'Protetta' : 'Proteggi'}</TextMorph>
              </Button>
              <Button
                variant="primary"
                label="Copia link"
                isIconOnly={isNarrow}
                icon={isCopied ? <Check className="pop" size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
                isDisabled={!text || isSaving}
                onClick={copy}>
                <TextMorph>{isCopied ? 'Copiato' : 'Copia link'}</TextMorph>
              </Button>
              <VisuallyHidden role="status">{isCopied && 'Link copiato'}</VisuallyHidden>
            </div>
          )}
        />
      }>
      {isReady && problem && (
        <div className="not-found">
          <EmptyState
            headingLevel={1}
            icon={problem !== 'offline' && <span className="not-found-code">404</span>}
            title={PROBLEMS[problem].title}
            description={PROBLEMS[problem].description}
            actions={
              problem === 'offline' ? (
                <Button variant="primary" label="Riprova" onClick={() => location.reload()} />
              ) : (
                <Button variant="primary" label="Scrivi una nuova nota" onClick={() => (location.hash = '')} />
              )
            }
          />
        </div>
      )}
      {isReady && locked && <Unlock key={link} locked={locked} onUnlock={showUnlocked} />}
      {isReady && !problem && !locked && (
        <div className="page">
          {linkError && (
            <Banner
              status="error"
              title="Il link non è aggiornato"
              description={LINK_ERRORS[linkError]}
              endContent={
                linkError === 'offline' ? (
                  <Button label="Riprova" onClick={() => edit({})} />
                ) : (
                  linkError === 'expired' && <Button label="Cambia" onClick={() => setIsSettingsOpen(true)} />
                )
              }
            />
          )}
          {protection && mode === 'write' && <p className="hint">{protection}</p>}
          {mode === 'write' ? (
            <TextArea
              label="Nota in Markdown"
              isLabelHidden
              placeholder="Inizia a scrivere"
              value={text}
              onChange={value => edit({text: value})}
              hasAutoFocus
              width="100%"
              controlClassName="editor"
            />
          ) : (
            <>
              <Markdown onLinkClick={onLinkClick}>{text || 'La nota è vuota'}</Markdown>
              {protection && <p className="hint note-footer">{protection}</p>}
            </>
          )}
        </div>
      )}
      <Settings
        isOpen={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        expires={expires}
        password={password}
        onChange={edit}
      />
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
