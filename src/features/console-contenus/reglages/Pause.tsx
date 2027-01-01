// Carte « Publier dès que j'approuve » (lot L7). Composant serveur ; seuls les boutons sont clients.
// `etat === null` : lecture impossible (base factice du build, erreur) → on le dit, sans boutons.

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { mettreEnPause, reprendre } from "./actions";

export interface EtatPause {
  readonly active: boolean;
  readonly activatedAt?: string;
  readonly reason?: string;
}

function dateFr(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "long",
    timeStyle: "short",
  });
}

export function Pause({
  etat,
  peutAgir,
  erreur = null,
  rienSansAccord = false,
}: {
  etat: EtatPause | null;
  /** Message de refus renvoyé par l'action (`?erreur=`). */
  erreur?: string | null;
  /** Vrai seulement si tout est lu et qu'aucune publication ne se fait sans une personne. */
  rienSansAccord?: boolean;
  /** Rôle autorisé à agir (administrateurs) : sinon les boutons sont masqués. */
  peutAgir: boolean;
}) {
  const depuis = dateFr(etat?.activatedAt);
  const enPause = etat?.active === true;
  return (
    <section
      className="cc-carte cc-reg-pause"
      aria-labelledby="reg-pause-titre"
      data-etat={etat === null ? "inconnu" : enPause ? "pause" : "active"}
    >
      <div>
        <h3 id="reg-pause-titre">Publier dès que j’approuve</h3>
        <div className="cc-info">
          <span>
            {etat === null
              ? "L’état n’a pas pu être lu. Réessayez dans un instant."
              : enPause
                ? `Rien ne s’écrit ni ne part tant que la pause dure${depuis ? ` (depuis le ${depuis})` : ""}.`
                : rienSansAccord
                  ? "Rien ne part sans votre accord."
                  : "Un article approuvé part en ligne tout de suite, dans la limite du jour."}
          </span>
        </div>
        {etat !== null ? (
          <div className="cc-info">
            <strong>
              {enPause
                ? "Arrêt d’urgence activé."
                : peutAgir
                  ? "Arrêt d’urgence : « Tout mettre en pause »."
                  : "Arrêt d’urgence non activé."}
            </strong>
          </div>
        ) : null}
        {enPause && etat?.reason ? <div className="cc-info">Motif : {etat.reason}</div> : null}
        {erreur ? (
          <p role="alert" className="cc-tag cc-framb">
            {erreur}
          </p>
        ) : null}
      </div>
      {etat === null ? (
        <span className="cc-tag cc-sable">État inconnu</span>
      ) : (
        <span className={enPause ? "cc-inter cc-off" : "cc-inter"} role="status">
          <i aria-hidden="true" />
          {enPause ? "En pause" : "Oui"}
        </span>
      )}
      {etat !== null && peutAgir ? (
        enPause ? (
          <form action={reprendre}>
            <ConfirmSubmitButton
              className="cc-btn cc-btn-p cc-sm"
              confirmMessage="Relancer la génération ? Les tâches en attente reprendront et peuvent coûter de l'argent."
            >
              Reprendre
            </ConfirmSubmitButton>
          </form>
        ) : (
          <details className="cc-menu-plus cc-reg-fenetre">
            <summary className="cc-btn cc-btn-s cc-sm">Tout mettre en pause</summary>
            <form action={mettreEnPause} className="cc-reg-form">
              <label htmlFor="reg-motif">Motif de la pause (obligatoire)</label>
              <input id="reg-motif" name="motif" type="text" required maxLength={280} />
              <ConfirmSubmitButton
                className="cc-btn cc-btn-s cc-sm"
                confirmMessage="Mettre toute la publication automatique en pause ? Plus rien ne s’écrira ni ne partira jusqu’à la reprise."
              >
                Confirmer la pause
              </ConfirmSubmitButton>
            </form>
          </details>
        )
      ) : null}
      {etat !== null && !peutAgir ? (
        <span className="cc-info">Seuls les administrateurs peuvent agir ici.</span>
      ) : null}
    </section>
  );
}
