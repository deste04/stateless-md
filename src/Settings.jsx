import {useState} from 'react';
import {TextMorph} from 'torph/react';
import {Check, Copy, Eye, EyeOff, KeyRound} from 'lucide-react';
import {Button} from '@astryxdesign/core/Button';
import {DateTimeInput} from '@astryxdesign/core/DateTimeInput';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Layout, LayoutContent, LayoutFooter} from '@astryxdesign/core/Layout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useToast} from '@astryxdesign/core/Toast';
import {VisuallyHidden} from '@astryxdesign/core/VisuallyHidden';
import {defaultToEndOfDay, generatePassword, toLocal} from './codec.js';

export function Settings({isOpen, onOpenChange, expires, password, onChange}) {
  const [isVisible, setIsVisible] = useState(false);
  const [copied, setCopied] = useState(''); // l'ultima password copiata
  const isCopied = Boolean(password) && copied === password;
  const passwordAction = !password ? 'Genera password' : isCopied ? 'Copiata' : 'Copia password';
  const toast = useToast();

  function generate() {
    onChange({password: generatePassword()});
    setIsVisible(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(password);
    } catch {
      setIsVisible(true);
      toast({type: 'error', body: 'Copia non riuscita, seleziona la password e copiala a mano'});
    }
  }

  return (
    <Dialog
      className="settings-dialog"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width="min(28rem, calc(100vw - 2rem))"
      maxHeight="calc(100dvh - 1rem)">
      <Layout
        header={<DialogHeader title="Proteggi la nota" onOpenChange={onOpenChange} />}
        content={
          <LayoutContent>
            <div className="settings">
              <div className="settings-step">
                <TextInput
                  type={isVisible ? 'text' : 'password'}
                  label="1. Password"
                  description={
                    password
                      ? 'Mandala separata dal link. Se la perdi, la nota non si recupera'
                      : 'Senza password chiunque abbia il link legge la nota'
                  }
                  placeholder="Scrivila o generala"
                  autoComplete="new-password"
                  hasSpellCheck={false}
                  value={password}
                  onChange={value => {
                    onChange({password: value});
                    if (!value) setIsVisible(false);
                  }}
                  hasClear
                  width="100%"
                />
                <div className="settings-buttons">
                  {/* Stesso pulsante: dopo aver generato, il focus resta su Copia. */}
                  <Button
                    label={passwordAction}
                    icon={
                      !password ? (
                        <KeyRound size={16} aria-hidden />
                      ) : isCopied ? (
                        <Check size={16} aria-hidden />
                      ) : (
                        <Copy size={16} aria-hidden />
                      )
                    }
                    onClick={password ? copy : generate}>
                    <TextMorph>{passwordAction}</TextMorph>
                  </Button>
                  {password && (
                    <Button
                      variant="ghost"
                      label={isVisible ? 'Nascondi' : 'Mostra'}
                      icon={isVisible ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                      onClick={() => setIsVisible(!isVisible)}>
                      <TextMorph>{isVisible ? 'Nascondi' : 'Mostra'}</TextMorph>
                    </Button>
                  )}
                  <VisuallyHidden role="status">{isCopied && 'Password copiata'}</VisuallyHidden>
                </div>
              </div>
              <DateTimeInput
                label="2. Scadenza"
                description={
                  password
                    ? 'Facoltativa. Dopo questo momento il link non si apre più'
                    : 'Prima imposta la password: senza, la data si potrebbe cambiare dal link'
                }
                timeLabel="Ora di scadenza"
                placeholder="Nessuna"
                timePlaceholder="Ora"
                isDisabled={!password}
                value={expires}
                onChange={date => onChange({expires: defaultToEndOfDay(date, expires)})}
                min={toLocal(new Date())}
                weekStartsOn="mon"
                hasClear
                width="100%"
              />
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <div className="settings-actions">
              <Button variant="primary" label="Fatto" onClick={() => onOpenChange(false)} />
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
