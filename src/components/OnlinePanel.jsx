import { useState } from 'react';
import { useGame } from '../game/store.js';

export default function OnlinePanel() {
  const net = useGame((s) => s.net);
  const isHost = useGame((s) => s.myColor === 'w');
  const { host, join, leave } = useGame.getState();
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState('');

  const copy = async (label, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      window.prompt('Copy this:', text);
    }
  };

  if (net.phase === 'idle') {
    return (
      <div className="online">
        <button className="primary" onClick={host}>Host a game</button>
        <span className="or">or join your friend</span>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            join(code);
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            placeholder="Room number"
            aria-label="Room number"
          />
          <button type="submit" disabled={code.length !== 6}>Join</button>
        </form>
        {net.error && <p className="error" role="alert">{net.error}</p>}
      </div>
    );
  }

  const invite = `${location.origin}${location.pathname}?room=${net.room}`;

  return (
    <div className="online" aria-live="polite">
      {net.phase === 'opening' && <p>Creating your room…</p>}
      {net.phase === 'joining' && <p>Joining room {net.room}…</p>}
      {net.phase === 'waiting' && (
        <>
          {net.error && <p className="error">{net.error}</p>}
          <p>Send this room number to your friend:</p>
          <strong className="code">{net.room}</strong>
          <div className="row">
            <button onClick={() => copy('number', net.room)}>{copied === 'number' ? 'Copied' : 'Copy number'}</button>
            <button onClick={() => copy('link', invite)}>{copied === 'link' ? 'Copied' : 'Copy invite link'}</button>
          </div>
        </>
      )}
      {net.phase === 'connected' && (
        <p className="live">● Connected to room {net.room}. You lead the {isHost ? 'Blue' : 'Red'} Kingdom.</p>
      )}
      {net.phase === 'lost' && (
        <>
          <p className="error">{net.error}</p>
          <button className="primary" onClick={() => join(net.room)}>Reconnect</button>
        </>
      )}
      <button onClick={leave}>Leave room</button>
    </div>
  );
}
