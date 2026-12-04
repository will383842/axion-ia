// VUE « AIDE » (plan ACCES-ESPACE-APPORTEUR, lot 5) : la demande d'aide, partagée entre l'espace
// de l'apporteur et la vue administrateur (lecture seule).
//
// Mode `apporteur` : formulaire réel, lié à l'action serveur (`envoyerAction`). Mode `console` :
// AUCUN formulaire et AUCUNE action serveur en jeu — `envoyerAction` n'est même pas lu —, un
// encart `ActionReservee` à la place. Composant SERVEUR.

import { TEXTES_AIDE } from "@/features/apporteurs-reseau/demande-aide-textes";

import { ActionReservee } from "./ActionReservee";
import { estConsole, type ContexteEspace } from "./contexte";

export function VueAide({
  ctx,
  formulaire,
}: {
  ctx: ContexteEspace;
  /**
   * Le formulaire réel (composant client), construit par la PAGE de l'apporteur et passé en
   * propriété : cette vue n'importe aucun composant client, donc la page console (lecture
   * seule) n'en embarque aucun. Ignoré en console.
   */
  formulaire?: React.ReactNode;
}): React.JSX.Element {
  const enConsole = estConsole(ctx);
  return (
    <>
      <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">{TEXTES_AIDE.intro}</p>
      {enConsole || !formulaire ? (
        <ActionReservee libelle="Envoyer une demande d'aide" />
      ) : (
        formulaire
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
