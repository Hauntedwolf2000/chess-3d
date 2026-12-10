import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { useGame } from './game/store.js';

// An invite link (?room=123456) joins that room straight away.
const room = new URLSearchParams(location.search).get('room');
if (room) {
  useGame.getState().join(room);
  history.replaceState(null, '', location.pathname);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
