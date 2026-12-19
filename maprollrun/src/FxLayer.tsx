import type { useGameEvents } from './useGameEvents';

type Fx = ReturnType<typeof useGameEvents>;

/** Toasts for everything that happens on the board, and a big alert when it happens to you. */
export function FxLayer({ fx }: { fx: Fx }) {
  return (
    <>
      <div className="toasts" aria-live="polite">
        {fx.toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}><span>{t.icon}</span><b>{t.text}</b></div>
        ))}
      </div>
      {fx.alert && (
        <div key={fx.alert.id} className={`alert-wrap ${fx.alert.tone}`} onClick={fx.dismiss} role="alert" data-testid="alert">
          <div className="alert-card">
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
