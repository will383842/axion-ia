// Squelette de l'Accueil V10 (état « chargement ») : des blocs à hauteurs FIXES (CLS = 0), aucun texte,
// aucun lien. Le mouvement n'existe que sous `prefers-reduced-motion: no-preference`. Serveur, aucun JS client.

const BLOC = "bg-sand rounded-2xl motion-safe:animate-pulse";

export function AccueilChargement() {
  return (
    <div
      data-chargement-v10=""
      role="status"
      aria-busy="true"
      className="mx-auto w-full max-w-[1100px] px-4 py-6"
    >
      <div data-squelette="titre" className={`${BLOC} h-12 w-2/3`} />
      <div data-squelette="heros" className={`${BLOC} mt-4 h-[120px] w-full`} />
      <div className="mt-8 grid gap-3 md:grid-cols-2">
        <div data-squelette="carte-1" className={`${BLOC} h-[140px]`} />
        <div data-squelette="carte-2" className={`${BLOC} h-[140px]`} />
      </div>
      <div data-squelette="liste" className={`${BLOC} mt-8 h-[200px] w-full`} />
    </div>
  );
}
