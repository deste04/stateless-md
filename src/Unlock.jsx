import {useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {TextInput} from '@astryxdesign/core/TextInput';
import {unlock} from './codec.js';

export function Unlock({locked, onUnlock, onExpired}) {
  const [password, setPassword] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!password || isLoading) return;
    setIsLoading(true);
    try {
      onUnlock(await unlock(locked, password), password);
    } catch (error) {
      if (error.reason === 'expired') return onExpired();
      setIsWrong(true);
      setIsLoading(false);
    }
  }

  return (
    <form className="unlock" onSubmit={submit}>
      <div>
        <h1 className="unlock-title">Serve la password</h1>
        <p className="hint">Chiedila a chi ti ha mandato il link.</p>
      </div>
      <TextInput
        type="password"
        label="Password"
        isLabelHidden
        placeholder="Password"
        autoComplete="off"
        hasAutoFocus
        width="100%"
        value={password}
        onChange={value => {
          setPassword(value);
          setIsWrong(false);
        }}
        status={isWrong ? {type: 'error', message: 'Password sbagliata, oppure il link è stato modificato'} : undefined}
      />
      <Button type="submit" variant="primary" label="Apri la nota" isLoading={isLoading} isDisabled={!password} />
    </form>
  );
}
