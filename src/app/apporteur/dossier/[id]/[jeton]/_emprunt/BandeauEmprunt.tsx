// « Voir en tant que » (2026-12-11) : le bandeau PERMANENT en haut de l'espace emprunté par un
// administrateur. Rendu par le layout de l'espace, seulement sous `voir-en-tant-que`.
//
//   · « Vous voyez l'espace de <Prénom Nom> » + « Quitter » ;
//   · l'échéance de la session (30 min) et « Prolonger » ;
//   · apporteur RÉEL en consultation : les actions qui écrivent sont bloquées (serveur), et
//     « Agir à sa place » demande une case de confirmation ; en mode action, « Revenir en
//     consultation » ;
//   · dossier d'ESSAI : tout est actif, comme pour lui.
//
// Formulaires simples (fonctionnent sans JavaScript). La garde côté navigateur
// (`GardeConsultation`) n'est qu'un confort : le refus réel est fait côté serveur.

import {
  agirCommeLuiAction,
  prolongerEmpruntAction,
  quitterEmpruntAction,
  revenirConsultationAction,
} from "@/features/apporteurs-reseau/emprunt/commandes";
import type { ModeEmprunt } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { GardeConsultation } from "./GardeConsultation";
import { TEXTES_EMPRUNT } from "./textes-emprunt";

export interface BandeauEmpruntProps {
  apporteurId: string;
  prenom: string;
  nom: string;
  mode: ModeEmprunt;
  essai: boolean;
  /** Échéance de la session, secondes epoch. */
  expireA: number;
}

const BOUTON =
  "min-h-[44px] rounded-lg border border-current px-4 py-2 text-[18px] font-semibold hover:underline underline-offset-2";

function heureParis(expireA: number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(expireA * 1000));
}

function Champs({ apporteurId }: { apporteurId: string }): React.JSX.Element {
  return (
    <>
      <input type="hidden" name="apporteurId" value={apporteurId} />
      {/* Rempli par `GardeConsultation` avec la page courante ; sans JavaScript, l'accueil. */}
      <input type="hidden" name="retour" value="" data-emprunt-retour="" />
    </>
  );
}

export function BandeauEmprunt(p: BandeauEmpruntProps): React.JSX.Element {
  const nomComplet = `${p.prenom} ${p.nom}`.trim() || TEXTES_EMPRUNT.sansNom;
  const bloque = !p.essai && p.mode === "consultation";
  return (
    <div
      role="region"
      aria-label={TEXTES_EMPRUNT.regionLibelle}
      data-emprunt-bandeau=""
      className="bg-mocha text-mocha-fg border-terracotta sticky top-0 z-50 border-b-[6px] px-4 py-3"
    >
      <div className="mx-auto flex max-w-[1280px] flex-col gap-3 min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between">
        <div>
          <p className="text-[18px] font-bold">{TEXTES_EMPRUNT.titre(nomComplet)}</p>
          <p className="text-mocha-fg-muted mt-1 text-[18px]">
            {p.essai
              ? TEXTES_EMPRUNT.essai
              : p.mode === "action"
                ? TEXTES_EMPRUNT.modeAction(nomComplet)
                : TEXTES_EMPRUNT.modeConsultation}{" "}
            {TEXTES_EMPRUNT.echeance(heureParis(p.expireA))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action={prolongerEmpruntAction} data-emprunt="">
            <Champs apporteurId={p.apporteurId} />
            <button type="submit" className={BOUTON}>
              {TEXTES_EMPRUNT.prolonger}
            </button>
          </form>
          {!p.essai && p.mode === "action" ? (
            <form action={revenirConsultationAction} data-emprunt="">
              <Champs apporteurId={p.apporteurId} />
              <button type="submit" className={BOUTON}>
                {TEXTES_EMPRUNT.revenirConsultation}
              </button>
            </form>
          ) : null}
          <form action={quitterEmpruntAction} data-emprunt="">
            <Champs apporteurId={p.apporteurId} />
            <button type="submit" className={`${BOUTON} bg-terracotta border-terracotta`}>
              {TEXTES_EMPRUNT.quitter}
            </button>
          </form>
        </div>
      </div>
      {bloque ? (
        <details id="emprunt-agir" className="mx-auto mt-3 max-w-[1280px] text-[18px]">
          <summary className="cursor-pointer py-2 leading-7 font-semibold underline underline-offset-2">
            {TEXTES_EMPRUNT.agirCommeLui}
          </summary>
          <form
            action={agirCommeLuiAction}
            data-emprunt=""
            className="mt-2 flex flex-col gap-2 min-[700px]:flex-row min-[700px]:items-center"
          >
            <Champs apporteurId={p.apporteurId} />
            <label className="flex min-h-[44px] items-center gap-3">
              <input
                type="checkbox"
                name="confirmation"
                value="oui"
                required
                className="size-6 shrink-0"
              />
              <span>{TEXTES_EMPRUNT.confirmation(nomComplet)}</span>
            </label>
            <button type="submit" className={BOUTON}>
              {TEXTES_EMPRUNT.agirConfirmer}
            </button>
          </form>
        </details>
      ) : null}
      <GardeConsultation bloquer={bloque} message={TEXTES_EMPRUNT.actionBloquee(nomComplet)} />
    </div>
  );
}
