import { useEffect, useRef, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { useGame } from '../game/store.js';
import { THEMES } from '../game/themes.js';
import OnlinePanel from './OnlinePanel.jsx';

const SYMBOL = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} className={value === key ? 'active' : ''} aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Loading() {
  const { active, progress } = useProgress();
  return active ? <div className="loading" role="status">Gathering the armies… {Math.round(progress)}%</div> : null;
}

function PlayerCard({ color, name }) {
  const pieces = useGame((s) => s.pieces);
  const active = useGame((s) => !s.over && s.turn === color);
  const thinking = useGame((s) => s.thinking && color === 'b');

  const taken = pieces.filter((p) => p.captured && p.color !== color);
  const material = (side) =>
    pieces.filter((p) => !p.captured && p.color === side).reduce((sum, p) => sum + POINTS[p.type], 0);
  const lead = material(color) - material(color === 'w' ? 'b' : 'w');

  return (
    <div className={`player ${active ? 'active' : ''}`}>
      <span className={`avatar ${color}`}>♚</span>
      <div>
        <strong>{name}</strong>
        <div className="taken">
          {thinking ? (
            <span className="thinking">Thinking<i>.</i><i>.</i><i>.</i></span>
          ) : (
            <>
              {taken.sort((a, b) => POINTS[a.type] - POINTS[b.type]).map((p) => (
                <span key={p.id}>{SYMBOL[p.type]}</span>
              ))}
              {lead > 0 && <em>+{lead}</em>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MoveList() {
  const history = useGame((s) => s.history);
  const ref = useRef();
  useEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [history]);

  const rows = [];
  for (let i = 0; i < history.length; i += 2) rows.push([i / 2 + 1, history[i], history[i + 1]]);

  return (
    <ol className="moves" ref={ref}>
      {rows.length === 0 && <li className="empty">No moves yet.</li>}
      {rows.map(([n, white, black]) => (
        <li key={n}>
          <span>{n}.</span>
          <b>{white}</b>
          <b>{black}</b>
        </li>
      ))}
    </ol>
  );
}

export default function Hud() {
  const s = useGame();
  const [open, setOpen] = useState(() => window.innerWidth > 860);
  const ai = s.mode === 'ai';
  const online = s.mode === 'online';
  const watching = online && s.watching;
  const me = online && !watching ? s.myColor : 'w';
  const them = me === 'w' ? 'b' : 'w';
  const names = ai ? { w: 'You', b: 'Computer' }
    : online && !watching ? { [me]: 'You', [them]: 'Friend' }
      : { w: 'Blue Kingdom', b: 'Red Kingdom' };
  const connected = online && s.net.phase === 'connected';
  const guest = online && (watching || me === 'b'); // only the host can restart
  let status = s.status;
  if (watching && !s.over) status = connected ? `Watching · ${s.status}` : s.net.phase === 'lost' ? 'Game ended' : 'Joining the audience…';
  else if (online && !s.over) {
    status = connected ? `${s.turn === me ? 'Your turn' : "Friend's turn"}${s.checkSquare ? ' · Check' : ''}` : 'Waiting for friend';
  }

  return (
    <>
      <header className="topbar">
        <h1>♞ Chess<span>3D</span></h1>
        <div className={`status ${s.checkSquare ? 'alert' : ''}`} role="status">{status}</div>
        <button className="menu" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Hide panel' : 'Menu'}
        </button>
      </header>

      {open && (
        <aside className="panel">
          {online && <OnlinePanel />}
          <PlayerCard color={them} name={names[them]} />
          <MoveList />
          <PlayerCard color={me} name={names[me]} />

          <div className="actions">
            <button className="primary" onClick={s.newGame} disabled={guest}>New game</button>
            <button onClick={s.undo} disabled={online || s.history.length === 0}>Undo</button>
            <button onClick={s.flip}>Flip</button>
            <button onClick={s.toggleBadges} aria-pressed={s.badges}>{s.badges ? 'Hide icons' : 'Show icons'}</button>
            <button onClick={s.toggleSound} aria-pressed={s.soundOn}>{s.soundOn ? 'Sound on' : 'Sound off'}</button>
          </div>

          <Segmented label="Opponent" value={s.mode} onChange={s.setMode} options={[['ai', 'Computer'], ['pvp', '2 Players'], ['online', 'Online']]} />
          {ai && (
            <Segmented label="Difficulty" value={s.level} onChange={s.setLevel} options={[['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]} />
          )}
          <Segmented label="Theme" value={s.theme} onChange={s.setTheme} options={Object.entries(THEMES).map(([k, t]) => [k, t.name])} />
          <p className="credit">
            Warriors, animals and sounds: <a href="https://play0ad.com" target="_blank" rel="noreferrer">0 A.D.</a> by Wildfire Games,{' '}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>
          </p>
        </aside>
      )}

      <Loading />

      <p className="hint">Drag to rotate · Scroll to zoom</p>

      {s.promotion && (
        <div className="modal">
          <div className="dialog" role="dialog" aria-label="Promote pawn">
            <h2>Promote your pawn</h2>
            <div className="choices">
              {['q', 'r', 'b', 'n'].map((t) => (
                <button key={t} onClick={() => s.promote(t)} aria-label={{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t]}>
                  {SYMBOL[t]}
                </button>
              ))}
            </div>
            <button onClick={() => s.promote(null)}>Cancel</button>
          </div>
        </div>
      )}

      {s.over && (
        <div className="banner">
          <h2>{s.status}</h2>
          {guest ? (
            <p>Waiting for the host to start again…</p>
          ) : (
            <button className="primary" onClick={s.newGame}>Play again</button>
          )}
        </div>
      )}
    </>
  );
}
