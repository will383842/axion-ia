/**
 * Présence et satisfaction des sessions réalisées (ADR 0086, Q2, lot L8). Les chiffres viennent figés du serveur.
 * Aucun sous 5 personnes : le serveur masque déjà ; ce composant le refait, pour qu'une erreur en amont ne montre
 * jamais la réponse d'une personne.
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

/** Bornes des valeurs figées, les mêmes que celles du serveur (même test) : à la borne, la phrase dit « ou plus ». */
export const BORNES_PRESENCE = [5, 95] as const;
export const BORNES_SATISFACTION = [1.2, 4.8] as const;

export interface RestitutionSession {
  readonly cle: string;
  /** Écrites seulement quand la prestation porte plusieurs sessions. */
  readonly dates: string;
  /** La phrase du serveur (« Formation réalisée »). */
  readonly presence: string;
  /** Pourcentage moyen, publié une fois et figé. `null` : masqué, ou pas encore publié. */
  readonly tauxPresence: Mesure | null;
  /** Note moyenne sur 5, publiée une fois et figée. `undefined` : pas encore publiée. */
  readonly satisfactionSur5: Mesure | null | undefined;
}

/** « 87 % », ou « 95 % ou plus » à la borne : la valeur exacte n'existe pas. */
function borner(
  valeur: number,
  [min, max]: readonly [number, number],
  ecrire: (v: number) => string,
) {
  if (valeur >= max) return `${ecrire(max)} ou plus`;
  if (valeur <= min) return `${ecrire(min)} ou moins`;
  return ecrire(valeur);
}
const pourcent = (v: number): string => `${Math.round(v)}\u00a0%`;
const note = (v: number): string => v.toFixed(1).replace(".", ",");

function Session({ dates, presence, tauxPresence, satisfactionSur5 }: Partial<RestitutionSession>) {
  const taux = valeurAffichable(tauxPresence ?? null);
  const satisfaction = valeurAffichable(satisfactionSur5 ?? null);
  return (
    <div className="card">
      {dates ? <h3>{dates}</h3> : null}
      <dl className="dl d2 rest">
        <div>
          <dt>Présence</dt>
          <dd>
            {presence}
            {taux === null ? null : (
              <span className="sub">
                {borner(taux, BORNES_PRESENCE, pourcent)} de présence en moyenne
              </span>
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
                  <span className="gros">{borner(satisfaction, BORNES_SATISFACTION, note)}</span>
                  <span className="sub">sur 5 en moyenne</span>
                </>
              )}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

/** Une carte par session. Jamais de moyenne entre sessions. */
export function Restitution({ sessions }: { sessions: readonly RestitutionSession[] }) {
  return (
    <section className="bloc" aria-labelledby="ec-restitution">
      <h2 id="ec-restitution">En résumé</h2>
      {sessions.map(({ cle, dates, ...s }) => (
        <Session key={cle} {...s} {...(sessions.length > 1 ? { dates } : {})} />
      ))}
    </section>
  );
}
