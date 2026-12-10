import Scene from './components/Scene.jsx';
import Hud from './components/Hud.jsx';
import { THEMES } from './game/themes.js';
import { useGame } from './game/store.js';

export default function App() {
  const theme = THEMES[useGame((s) => s.theme)];

  return (
    <main className="app" style={{ '--accent': theme.accent, '--bg': theme.background }}>
      <Scene />
      <Hud />
    </main>
  );
}
