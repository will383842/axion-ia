// Récapitulatif avant de lancer un brouillon ou de reprendre une campagne en pause : composant
// serveur, aucun JavaScript propre hors `SubmitButton`. Il n'est QU'UN AFFICHAGE : la confirmation
// relit et recalcule tout sous le verrou.

import { randomUUID } from "node:crypto";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { lienConsole } from "../liens";
import { ConfirmationDepense } from "./ConfirmationDepense";
import { confirmerLancement } from "./lancer-actions";
import type { PlanLancement } from "./lancer-pure";
import { TitresCampagne } from "./Titres";

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const jourFr = (jour: string): string => FR_JOUR.format(new Date(`${jour}T12:00:00.000Z`));
const usd = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

export function Lancer({
  adminPrefix,
  plan,
  peutLancer,
  erreur,
  saisie,
  fait,
}: {
  adminPrefix: string;
  plan: PlanLancement;
  /** Lancer est réservé aux administrateurs et aux éditeurs. */
  peutLancer: boolean;
  erreur?: string | undefined;
  /** Titres tapés avant un refus. */
  saisie?: string | undefined;
  fait?: string | undefined;
}) {
  const annuler = lienConsole(adminPrefix, "campagnes");
  const reprise = plan.ok ? plan.recap.statut === "paused" : plan.reprise === true;
  const verbe = reprise ? "Reprendre" : "Lancer";
  // Titres modifiables et lancement : UN SEUL formulaire, pour que la confirmation voie la zone et
  // refuse des titres non enregistrés.
  const unSeul = plan.ok && peutLancer && plan.titres?.modifiable === true;
  return (
    <section className="cc-nv-recap" id="lancer" aria-labelledby="lancer-titre">
      <h2 id="lancer-titre" tabIndex={-1}>
        {plan.ok
          ? `${verbe} « ${plan.recap.nom} »`
          : reprise
            ? "Reprendre la campagne"
            : "Lancer une campagne"}
      </h2>
      {/* Le motif du plan n'est pas répété ; une autre erreur reste dite. */}
      {erreur && (plan.ok || erreur !== plan.message) ? (
        <p role="alert" className="cc-camp-erreur">
          <strong>Action non faite.</strong> {erreur}
        </p>
      ) : null}
      {fait ? (
        <p role="status" className="cc-camp-ok">
          <strong>Fait.</strong> {fait}
        </p>
      ) : null}
      {unSeul && plan.ok && plan.titres ? (
        <form action={confirmerLancement}>
          <TitresCampagne vue={plan.titres} peutLancer saisie={saisie} dansFormulaire />
          <Detail recap={plan.recap} annuler={annuler} peutLancer dansFormulaire />
        </form>
      ) : (
        <>
          {plan.titres ? (
            <TitresCampagne vue={plan.titres} peutLancer={peutLancer} saisie={saisie} />
          ) : null}
          {!plan.ok ? (
            <>
              <p role="alert" className="cc-camp-erreur">
                <strong>{reprise ? "Reprise impossible." : "Lancement impossible."}</strong>{" "}
                {plan.message}
                {reprise ? " Elle reste en pause." : ""}
              </p>
              <div className="cc-camp-actions">
                <a className="cc-btn cc-btn-s" href={annuler}>
                  Annuler
                </a>
              </div>
            </>
          ) : (
            <Detail recap={plan.recap} annuler={annuler} peutLancer={peutLancer} />
          )}
        </>
      )}
    </section>
  );
}

function Detail({
  recap: r,
  annuler,
  peutLancer,
  dansFormulaire = false,
}: {
  recap: Extract<PlanLancement, { ok: true }>["recap"];
  annuler: string;
  peutLancer: boolean;
  dansFormulaire?: boolean;
}) {
  const reprise = r.statut === "paused";
  const champs = (
    <>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="statut" value={r.statut} />
      <input type="hidden" name="rythmeAffiche" value={r.rythmeReel} />
      <input type="hidden" name="restantAffiche" value={r.restant ?? ""} />
      <input type="hidden" name="maxAffiche" value={r.coutMaxUsd ?? ""} />
      <input type="hidden" name="coutAffiche" value={r.coutMaxParContenuUsd} />
      <input type="hidden" name="relectureAffiche" value={r.relectureObligatoire ? "1" : "0"} />
      <input type="hidden" name="departAffiche" value={r.departImmediat ? "1" : "0"} />
      <input type="hidden" name="debutAffiche" value={r.debutJour} />
      <input type="hidden" name="pauseAffiche" value={r.pauseDepuis} />
      <input type="hidden" name="titresEmpreinte" value={r.titresEmpreinte ?? ""} />
      <input type="hidden" name="jeton" value={randomUUID()} />
      <ConfirmationDepense avertissement={r.avertissement} />
      <SubmitButton className="cc-btn cc-btn-p" pendingLabel={reprise ? "Reprise…" : "Lancement…"}>
        {reprise ? "Confirmer et reprendre" : "Confirmer et lancer"}
      </SubmitButton>
    </>
  );
  return (
    <>
      {r.restant === null ? (
        <p>
          Campagne sans limite : elle écrit jusqu&apos;à ce que vous l&apos;arrêtiez. Dépense au
          plus {usd(r.rythmeReel * r.coutMaxParContenuUsd)} par jour.
        </p>
      ) : (
        <>
          <p>
            <strong>
              {r.restant} article{r.restant > 1 ? "s" : ""} à écrire.
            </strong>
          </p>
          <dl className="cc-nv-couts">
            <dt>Coût estimé</dt>
            <dd>{usd(r.coutEstimeUsd!)}</dd>
            <dt>Maximum possible, hors reprises d&apos;articles en échec</dt>
            <dd>
              {usd(r.coutMaxUsd!)} ({r.restant} × {usd(r.coutMaxParContenuUsd)})
            </dd>
          </dl>
        </>
      )}
      <p>Le coût d&apos;écriture est payé même si vous refusez l&apos;article ensuite.</p>
      <p>
        Rythme réel : {r.rythmeReel} par jour (plafond commun {r.plafond} par jour, déjà {r.autres}{" "}
        utilisé{r.autres > 1 ? "s" : ""} par les autres campagnes).
      </p>
      {r.rythmeReel < r.rythmeDemande ? (
        <p>
          Rythme demandé : {r.rythmeDemande} par jour. Il sera réduit à {r.rythmeReel} par jour.
        </p>
      ) : null}
      <p>
        {r.departImmediat ? "Début : tout de suite." : `Début : ${jourFr(r.debutJour)}.`}
        {r.finEstimeeJour ? ` Fin estimée au plus tôt : ${jourFr(r.finEstimeeJour)}.` : ""}
      </p>
      {r.relectureObligatoire ? (
        <p>Rien n&apos;est publié sans votre approbation.</p>
      ) : (
        <p role="alert" className="cc-nv-alerte">
          <strong>Attention.</strong> Publication automatique possible : la relecture n&apos;est pas
          obligatoire, des articles peuvent être publiés sans votre approbation.
        </p>
      )}
      <div className="cc-camp-actions">
        {peutLancer ? (
          dansFormulaire ? (
            champs
          ) : (
            <form action={confirmerLancement}>{champs}</form>
          )
        ) : (
          <p className="cc-camp-note">Votre rôle permet de lire, pas de lancer une campagne.</p>
        )}
        <a className="cc-btn cc-btn-s" href={annuler}>
          Annuler
        </a>
      </div>
    </>
  );
}
