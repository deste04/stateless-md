import {Button} from '@astryxdesign/core/Button';
import {DateTimeInput} from '@astryxdesign/core/DateTimeInput';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Layout, LayoutContent, LayoutFooter} from '@astryxdesign/core/Layout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {defaultToEndOfDay, toLocal} from './codec.js';

export function Settings({isOpen, onOpenChange, expires, password, onChange}) {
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
              <DateTimeInput
                label="Scadenza"
                description="Dopo questo momento il link non si apre più"
                timeLabel="Ora di scadenza"
                placeholder="Nessuna"
                timePlaceholder="Ora"
                value={expires}
                onChange={date => onChange({expires: defaultToEndOfDay(date, expires)})}
                min={toLocal(new Date())}
                weekStartsOn="mon"
                hasClear
                width="100%"
              />
              <TextInput
                type="password"
                label="Password"
                description="Mandala separata dal link. Se la perdi, la nota non si recupera"
                placeholder="Nessuna"
                autoComplete="new-password"
                value={password}
                onChange={value => onChange({password: value})}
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
