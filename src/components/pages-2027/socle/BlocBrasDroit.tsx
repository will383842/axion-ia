import { BRAS_DROIT_IA, NOM_COMPLET_BRAS_DROIT_IA } from "@/content/bras-droit-ia";

/**
 * Bloc « Le Bras droit IA, votre assistant intelligent » (accueil et Tarifs v2027). Tout le texte vient de
 * `src/content/bras-droit-ia.ts` (source unique) : rien n'est retapé ici. Serveur seulement, aucun script.
 * Le titre garde l'accent sur « intelligent » comme les autres titres de la page.
 */
const MOT_ACCENT = "intelligent";

/** La ligne validée commence par le titre : on n'affiche que la suite, pour ne pas le dire deux fois. */
function suiteDeLaLigne(): string {
  const reste = BRAS_DROIT_IA.ligne.startsWith(`${NOM_COMPLET_BRAS_DROIT_IA} : `)
    ? BRAS_DROIT_IA.ligne.slice(NOM_COMPLET_BRAS_DROIT_IA.length + 3)
    : BRAS_DROIT_IA.ligne;
  return reste.charAt(0).toUpperCase() + reste.slice(1);
}

export function BlocBrasDroit({ id = "bras-droit" }: { id?: string }) {
  const titre = NOM_COMPLET_BRAS_DROIT_IA;
  const i = titre.lastIndexOf(MOT_ACCENT);
  return (
    <section className="band bras-v" id={id} aria-labelledby={`t-${id}`}>
      <div className="in">
        <h2 className="h2" id={`t-${id}`}>
          {i >= 0 ? (
            <>
              {titre.slice(0, i)}
              <em className="acc">{MOT_ACCENT}</em>
              {titre.slice(i + MOT_ACCENT.length)}
            </>
          ) : (
            titre
          )}
        </h2>
        <p className="st">{suiteDeLaLigne()}</p>
        <ul className="bv-l" role="list">
          {BRAS_DROIT_IA.benefices.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
