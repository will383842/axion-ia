"use client";
// use-client: Next.js impose un composant client pour une limite d'erreur (bouton « Réessayer »).

// Erreur sobre : aucun détail technique à l'écran (le suivi des erreurs les reçoit déjà).
export default function ErreurConsoleContenus({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="cc-main cc-plein" role="alert">
      <h1>Une erreur est survenue</h1>
      <p>Cette page ne s&rsquo;est pas affichée. Vous pouvez réessayer.</p>
      <button type="button" className="cc-btn cc-btn-p" onClick={() => reset()}>
        Réessayer
      </button>
    </div>
  );
}
