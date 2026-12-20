// Fiche apporteur : le bloc « Avenant — option d'appel » (`option-appel-v1`). Composant SERVEUR ; les formulaires
// passent par une fonction client (`FormulaireGesteAppel`) et ne s'envoient qu'une fois la page hydratée. Rendu si `equipe.avenant_appel` est allumé ; éteint, la vue est `null` (la fiche reste comme avant)
// sauf pour qui a un avenant accepté : fin demandée et renvoi de l'exemplaire restent possibles. Les règles sont refaites côté serveur ; ce bloc dit l'état et ce qui bloque.
//
// · Proposer : apporteur éligible, aucune ligne active (un « Demandes reçues par votre page » en attente doit
//   d'abord être retiré ; accepté, le cas se traite à la main). Super administrateur.
// · Accepté sans e-mail de confirmation parti : alerte « pas encore en vigueur » et « Renvoyer la confirmation ».
// · Accepté : « Enregistrer la fin demandée » (initiative et motif, article 15.4). Super administrateur.

import {
  enregistrerFinAvenantAppelAction,
  proposerAvenantAppelAction,
  renvoyerConfirmationAvenantAppelAction,
  retirerPropositionAvenantAppelAction,
} from "@/features/apporteurs-reseau/avenant-page/console-actions-appel";
import {
  MESSAGES_AVENANT_APPEL,
  MOTIF_FIN_MAX,
  type AvenantAppelConsoleVue,
} from "@/features/apporteurs-reseau/avenant-page/proposition-appel";
import { FormulaireGesteAppel, ZoneGestesAppel } from "./FormulaireGesteAppel";

const BOUTON =
  "border-border-strong bg-paper text-fg inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:text-fg-muted";

function jour(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

function jourHeure(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** L'état écrit de l'avenant d'appel. */
export function etatAvenantAppel(vue: AvenantAppelConsoleVue): string {
  const l = vue.ligne;
  if (!l) return "non proposé";
  switch (l.statut) {
    case "propose":
      return `proposé le ${jour(l.proposeAt)}`;
    case "decline":
      return `refusé le ${l.declineAt ? jour(l.declineAt) : "—"}`;
    case "retire":
      return l.accepteAt
        ? `fin enregistrée, effet le ${l.retireAt ? jour(l.retireAt) : "—"}`
        : `proposition retirée le ${l.retireAt ? jour(l.retireAt) : "—"}`;
    case "accepte": {
      const n = vue.notification;
      const accepte = `accepté le ${l.accepteAt ? jour(l.accepteAt) : "—"}`;
      return n?.etat === "notifiee"
        ? `${accepte}, en vigueur depuis l'e-mail du ${jourHeure(n.notifieAt)}`
        : `${accepte}, pas encore en vigueur`;
    }
  }
}

const ALERTE_NOTIFICATION: Record<"en_cours" | "echec" | "absente", string> = {
  en_cours:
    "L'e-mail de confirmation est en cours d'envoi. L'avenant prendra effet à son envoi réussi.",
  echec:
    "L'e-mail de confirmation n'est pas parti : l'avenant n'a PAS pris effet. Vérifiez l'adresse, puis renvoyez la confirmation.",
  absente:
    "Aucun e-mail de confirmation n'a été mis en file : l'avenant n'a PAS pris effet. Renvoyez la confirmation.",
};

export function BlocAvenantAppel({
  apporteurId,
  vue,
}: {
  apporteurId: string;
  vue: AvenantAppelConsoleVue;
}) {
  const l = vue.ligne;
  const ligneActive = l?.statut === "propose" || l?.statut === "accepte";
  const peutProposer = vue.eligible && !ligneActive && vue.v1Active === null;
  const n = vue.notification;
  const alerte = l?.statut === "accepte" && n && n.etat !== "notifiee" ? n.etat : null;
  return (
    <ZoneGestesAppel
      className="border-border mt-4 grid gap-3 border-t pt-4 text-sm"
      data-bloc-avenant-appel
    >
      <p className="font-semibold">Avenant — option d&apos;appel</p>
      <p>
        <span className="text-fg-soft">État : </span>
        <strong data-etat-avenant-appel>{etatAvenantAppel(vue)}</strong>
      </p>
      {alerte ? (
        <p role="alert" className="bg-sand rounded-lg p-3 font-semibold" data-alerte-avenant-appel>
          {ALERTE_NOTIFICATION[alerte]}
        </p>
      ) : null}
      {!vue.actif ? (
        <p className="text-fg-soft" data-avenant-appel-eteint>
          La fonction est éteinte : seuls la fin demandée par l&apos;apporteur et le renvoi de son
          exemplaire restent possibles.
        </p>
      ) : null}
      {vue.actif && !vue.eligible && vue.motifNonEligible ? (
        <p className="text-fg-soft">Non éligible : {vue.motifNonEligible}</p>
      ) : null}
      {!ligneActive && vue.v1Active === "propose" ? (
        <p className="text-fg-soft">{MESSAGES_AVENANT_APPEL.v1Propose}</p>
      ) : null}
      {!ligneActive && vue.v1Active === "accepte" ? (
        <p className="text-fg-soft">{MESSAGES_AVENANT_APPEL.v1Accepte}</p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {!ligneActive && vue.actif ? (
          <FormulaireGesteAppel action={proposerAvenantAppelAction}>
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <button type="submit" className={BOUTON} disabled={!peutProposer}>
              Proposer l&apos;option d&apos;appel
            </button>
          </FormulaireGesteAppel>
        ) : null}
        {l?.statut === "propose" && vue.actif ? (
          <FormulaireGesteAppel action={retirerPropositionAvenantAppelAction}>
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <button type="submit" className={BOUTON}>
              Retirer la proposition
            </button>
          </FormulaireGesteAppel>
        ) : null}
        {alerte === "echec" || alerte === "absente" ? (
          <FormulaireGesteAppel action={renvoyerConfirmationAvenantAppelAction}>
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <button type="submit" className={BOUTON}>
              Renvoyer la confirmation
            </button>
          </FormulaireGesteAppel>
        ) : null}
      </div>
      {l?.statut === "accepte" ? (
        <FormulaireGesteAppel action={enregistrerFinAvenantAppelAction} className="grid gap-2">
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <input type="hidden" name="initiative" value="apporteur" />
          <p className="font-semibold">
            Enregistrer la fin demandée par l&apos;apporteur (article 15.4)
          </p>
          <p className="text-fg-soft">Effet immédiat.</p>
          <label className="grid gap-1">
            <span>Motif</span>
            <textarea
              name="motif"
              required
              maxLength={MOTIF_FIN_MAX}
              rows={2}
              className="border-border rounded-lg border p-2"
            />
          </label>
          <div>
            <button type="submit" className={BOUTON}>
              Enregistrer la fin demandée
            </button>
          </div>
        </FormulaireGesteAppel>
      ) : null}
    </ZoneGestesAppel>
  );
}
