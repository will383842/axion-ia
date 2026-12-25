// Fiche apporteur : le bloc « Avenant — Demandes reçues par votre page » (E9a). Composant SERVEUR, formulaires
// HTML sans JavaScript. Les règles (éligibilité, interrupteur, transitions) sont refaites côté serveur.
// Pas de « Proposer à tous » dans cette fiche. L'interrupteur éteint grise « Proposer » ; il ne retire jamais
// un avenant accepté.

import {
  proposerAvenantPageAction,
  retirerPropositionAvenantPageAction,
} from "@/features/apporteurs-reseau/avenant-page/console-actions";
import type { AvenantPageConsoleVue } from "@/features/apporteurs-reseau/avenant-page/proposition";

import { BlocAvenantAppel } from "./BlocAvenantAppel";
import { FormulaireGesteAppel, ZoneGestesAppel } from "./FormulaireGesteAppel";

const BOUTON =
  "border-border-strong bg-paper text-fg inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:text-fg-muted";

/** Jour en français (Paris), pour les états « proposé le … ». */
function jour(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** L'état écrit de l'avenant, au mot près de la fiche. */
export function etatAvenantPage(ligne: AvenantPageConsoleVue["ligne"]): string {
  if (!ligne) return "non proposé";
  switch (ligne.statut) {
    case "propose":
      return `proposé le ${jour(ligne.proposeAt)}`;
    case "accepte":
      return `accepté le ${ligne.accepteAt ? jour(ligne.accepteAt) : "—"}`;
    case "decline":
      return `refusé le ${ligne.declineAt ? jour(ligne.declineAt) : "—"}`;
    case "retire":
      return `retiré le ${ligne.retireAt ? jour(ligne.retireAt) : "—"}`;
  }
}

export function BlocAvenantPage({
  apporteurId,
  vue,
}: {
  apporteurId: string;
  vue: AvenantPageConsoleVue | null;
}) {
  if (!vue) return <p className="text-fg-soft text-sm">Avenant indisponible pour le moment.</p>;
  const { ligne, eligible, fonctionAllumee } = vue;
  // Une seule ligne active par apporteur, toutes versions : l'avenant d'appel actif bloque aussi « Proposer ».
  const appelActif =
    vue.appel?.ligne?.statut === "propose" || vue.appel?.ligne?.statut === "accepte";
  const active = ligne?.statut === "propose" || ligne?.statut === "accepte" || appelActif;
  const peutProposer = fonctionAllumee && eligible && !active;
  return (
    <div className="grid gap-3 text-sm">
      <p>
        <span className="text-fg-soft">État : </span>
        <strong data-etat-avenant-page>{etatAvenantPage(ligne)}</strong>
      </p>
      {!fonctionAllumee ? <p className="text-fg-soft">Fonction éteinte.</p> : null}
      {fonctionAllumee && !eligible ? (
        <p className="text-fg-soft">
          Cet apporteur n&apos;est pas éligible (contrat signé, non résilié, non retiré, règle par
          rendez-vous).
        </p>
      ) : null}
      <ZoneGestesAppel className="flex flex-wrap gap-3">
        <FormulaireGesteAppel action={proposerAvenantPageAction}>
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <button type="submit" className={BOUTON} disabled={!peutProposer}>
            Proposer
          </button>
        </FormulaireGesteAppel>
        {ligne?.statut === "propose" ? (
          <FormulaireGesteAppel action={retirerPropositionAvenantPageAction}>
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <button type="submit" className={BOUTON}>
              Retirer la proposition
            </button>
          </FormulaireGesteAppel>
        ) : null}
      </ZoneGestesAppel>
      {/* `equipe.avenant_appel` éteint : `vue.appel` est absent, rien de neuf n'est rendu. */}
      {vue.appel ? <BlocAvenantAppel apporteurId={apporteurId} vue={vue.appel} /> : null}
    </div>
  );
}
