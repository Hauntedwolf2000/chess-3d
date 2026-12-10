import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { useGame } from './game/store.js';

// An invite link joins straight away: ?room=123456 to play, ?watch=123456 to watch.
const query = new URLSearchParams(location.search);
const room = query.get('room');
const watch = query.get('watch');
if (room || watch) {
  if (room) useGame.getState().join(room);
  else useGame.getState().watch(watch);
  history.replaceState(null, '', location.pathname);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
