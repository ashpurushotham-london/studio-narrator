import type { useGameEvents } from './useGameEvents';

type Fx = ReturnType<typeof useGameEvents>;

/** Toasts for everything that happens on the board, and a big alert when it happens to you. */
export function FxLayer({ fx, finished = false }: { fx: Fx; finished?: boolean }) {
  return (
    <>
      <div className="toasts" aria-live="polite">
        {!finished && fx.toasts.map((t) => ( // the victory page speaks for itself
          <div key={t.id} className={`toast ${t.tone}`}><span>{t.icon}</span><b>{t.text}</b></div>
        ))}
      </div>
      {fx.alert && (
        <div key={fx.alert.id} className={`alert-wrap ${fx.alert.tone}`} onClick={fx.dismiss} role="alert" data-testid="alert">
          <div className="alert-card">
            {fx.alert.tone === 'key' && <div className="confetti" aria-hidden>{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.12}s`, background: ['#ffd666', '#ff6b5e', '#35c28a', '#6ec6ff', '#ff8fd0'][i % 5] }} />)}</div>}
            <div className="alert-icon">{fx.alert.icon}</div>
            <h2>{fx.alert.title}</h2>
            <p>{fx.alert.sub}</p>
            <small>{fx.more > 0 ? `Tap for the next (${fx.more} more)` : 'Tap to continue'}</small>
          </div>
        </div>
      )}
    </>
  );
}
