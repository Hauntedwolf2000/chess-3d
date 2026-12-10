import { useState } from 'react';
import { useGame } from '../game/store.js';

function CodeForm({ label, action, onSubmit }) {
  const [code, setCode] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(code);
      }}
    >
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        placeholder={label}
        aria-label={label}
      />
      <button type="submit" disabled={code.length !== 6}>{action}</button>
    </form>
  );
}

export default function OnlinePanel() {
  const net = useGame((s) => s.net);
  const isHost = useGame((s) => s.myColor === 'w');
  const watching = useGame((s) => s.watching);
  const { host, join, watch, leave } = useGame.getState();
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

  const link = (key, value) => `${location.origin}${location.pathname}?${key}=${value}`;

  if (net.phase === 'idle') {
    return (
      <div className="online">
        <button className="primary" onClick={host}>Host a game</button>
        <span className="or">or play against your friend</span>
        <CodeForm label="Room number" action="Join" onSubmit={join} />
        <span className="or">or watch a game</span>
        <CodeForm label="Audience code" action="Watch" onSubmit={watch} />
        {net.error && <p className="error" role="alert">{net.error}</p>}
      </div>
    );
  }

  const audience = net.watch && !watching && (
    <div className="audience">
      <span>
        Audience code <strong>{net.watch}</strong>
        {isHost && net.viewers > 0 && <em> · {net.viewers} watching</em>}
      </span>
      <button onClick={() => copy('watch', link('watch', net.watch))}>{copied === 'watch' ? 'Copied' : 'Copy audience link'}</button>
    </div>
  );

  return (
    <div className="online" aria-live="polite">
      {net.phase === 'opening' && <p>Creating your room…</p>}
      {net.phase === 'joining' && <p>{watching ? 'Joining the audience…' : `Joining room ${net.room}…`}</p>}
      {net.phase === 'waiting' && (
        <>
          {net.error && <p className="error">{net.error}</p>}
          <p>Send this room number to your friend:</p>
          <strong className="code">{net.room}</strong>
          <div className="row">
            <button onClick={() => copy('number', net.room)}>{copied === 'number' ? 'Copied' : 'Copy number'}</button>
            <button onClick={() => copy('link', link('room', net.room))}>{copied === 'link' ? 'Copied' : 'Copy invite link'}</button>
          </div>
        </>
      )}
      {net.phase === 'connected' && (
        <p className="live">
          {watching ? '● You are watching this battle live.' : `● Connected to room ${net.room}. You lead the ${isHost ? 'Blue' : 'Red'} Kingdom.`}
        </p>
      )}
      {net.phase === 'lost' && (
        <>
          <p className="error">{net.error}</p>
          <button className="primary" onClick={() => (watching ? watch(net.watch) : join(net.room))}>Reconnect</button>
        </>
      )}
      {audience}
      <button onClick={leave}>{watching ? 'Stop watching' : 'Leave room'}</button>
    </div>
  );
}
