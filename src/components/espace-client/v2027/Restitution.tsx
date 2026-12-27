/**
 * Présence et satisfaction d'une formation réalisée (ADR 0086, Q2) : aucun chiffre sous 5 personnes. Le serveur masque
 * déjà ; ce composant le refait, pour qu'une erreur en amont ne montre jamais la réponse d'une personne.
 * Ni le nombre de personnes mesurées, ni aucun nom ne sont affichés.
 */

/** Mêmes valeurs que `src/server/…/espace-client/agregats.ts` : un test compare les deux fichiers. */
export const SEUIL_AFFICHAGE = 5;
export const PHRASE_MASQUEE = "Effectif insuffisant pour restituer sans identifier.";

export interface Mesure {
  /** Nombre de personnes réellement mesurées, salariés de l'entreprise seulement. */
  readonly effectif: number;
  readonly valeur: number;
}

/** Affichage de la valeur, ou `null` sous le seuil (ou si l'effectif n'est pas un nombre). */
export function valeurAffichable(mesure: Mesure | null): number | null {
  if (mesure === null || !(mesure.effectif >= SEUIL_AFFICHAGE)) return null;
  return mesure.valeur;
}

export interface RestitutionFormation {
  /** Taux moyen, en pourcentage. */
  readonly presencePct: Mesure | null;
  /** Note moyenne sur 5, publiée une fois et figée. `undefined` : collecte encore ouverte. */
  readonly satisfactionSur5?: Mesure | null;
}

export function Restitution({ presencePct, satisfactionSur5 }: RestitutionFormation) {
  const presence = valeurAffichable(presencePct);
  const satisfaction = valeurAffichable(satisfactionSur5 ?? null);
  return (
    <section className="bloc" aria-labelledby="ec-restitution">
      <h2 id="ec-restitution">En résumé</h2>
      <div className="card">
        <dl className="dl d2 rest">
          <div>
            <dt>Présence</dt>
            <dd>
              {presence === null ? (
                "Formation réalisée"
              ) : (
                <>
                  <span className="gros">{`${Math.round(presence)}\u00a0%`}</span>
                  <span className="sub">en moyenne</span>
                </>
              )}
            </dd>
          </div>
          {satisfactionSur5 !== undefined ? (
            <div>
              <dt>Satisfaction</dt>
              <dd>
                {satisfaction === null ? (
                  <span className="sub">{PHRASE_MASQUEE}</span>
                ) : (
                  <>
                    <span className="gros">{satisfaction.toFixed(1).replace(".", ",")}</span>
                    <span className="sub">sur 5 en moyenne</span>
                  </>
                )}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
    </section>
  );
}
