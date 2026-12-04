// VUE « AIDE » (plan ACCES-ESPACE-APPORTEUR, lot 5) : la demande d'aide, partagée entre l'espace
// de l'apporteur et la vue administrateur (lecture seule).
//
// Mode `apporteur` : formulaire réel, lié à l'action serveur (`envoyerAction`). Mode `console` :
// AUCUN formulaire et AUCUNE action serveur en jeu — `envoyerAction` n'est même pas lu —, un
// encart `ActionReservee` à la place. Composant SERVEUR.

import { TEXTES_AIDE } from "@/features/apporteurs-reseau/demande-aide-textes";

import { FormulaireAide } from "../aide/FormulaireAide";

import { ActionReservee } from "./ActionReservee";
import { estConsole, type ContexteEspace } from "./contexte";

type Envoyer = React.ComponentProps<typeof FormulaireAide>["envoyerAction"];

export function VueAide({
  ctx,
  envoyerAction,
}: {
  ctx: ContexteEspace;
  /** Action serveur de l'apporteur (déjà liée à son id et à son jeton). Ignorée en console. */
  envoyerAction?: Envoyer;
}): React.JSX.Element {
  const enConsole = estConsole(ctx);
  return (
    <>
      <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">{TEXTES_AIDE.intro}</p>
      {enConsole || !envoyerAction ? (
        <ActionReservee libelle="Envoyer une demande d'aide" />
      ) : (
        <FormulaireAide envoyerAction={envoyerAction} />
      )}
      {enConsole ? null : (
        <a
          href={ctx.base}
          className="text-terracotta-deep focus-visible:outline-terracotta mt-8 inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          {TEXTES_AIDE.retour}
        </a>
      )}
    </>
  );
}
