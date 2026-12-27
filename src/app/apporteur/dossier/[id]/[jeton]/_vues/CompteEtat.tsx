// « Mon compte bancaire » en vue administrateur : l'ÉTAT seul, sans formulaire (plan
// ACCES-ESPACE, lot 3). Seule la fin du compte est montrée, comme à l'apporteur. Composant
// serveur, aucun élément interactif.

import type { VueCompte } from "../MonCompteBancaire";
import { TEXTES_COMPTE as T } from "../textes-compte";
import { ActionReservee } from "./ActionReservee";
import { TEXTES_VUES_CONSOLE as TC } from "./textes-vues-console";

export function CompteEtat({
  vue,
  aConfirmer,
}: {
  vue: VueCompte;
  aConfirmer?: { titre: string; ligne: string };
}): React.JSX.Element {
  const actuel = vue.fin4 ? <p className="mt-2 text-[17px]">{T.compteActuel(vue.fin4)}</p> : null;
  const titre =
    vue.etat === "a-confirmer"
      ? (aConfirmer?.titre ?? T.regardezTitre)
      : vue.etat === "confirmee"
        ? T.enCoursTitre
        : vue.etat === "refusee"
          ? T.refuseTitre
          : vue.etat === "sans-telephone"
            ? T.sansTelTitre
            : T.titre;
  return (
    <section aria-label={T.titre} className="mt-8" data-compte-etat="">
      <h2 className="font-display text-[24px]">{titre}</h2>
      {vue.etat === "ferme" ? (
        <>
          {actuel}
          <p className="mt-2 text-[17px]">{T.ferme}</p>
        </>
      ) : null}
      {vue.etat === "sans-telephone" ? <p className="mt-2 text-[17px]">{T.sansTelLigne}</p> : null}
      {vue.etat === "a-confirmer" ? (
        <>
          <p className="mt-2 text-[17px]">{aConfirmer?.ligne ?? T.regardezLigne}</p>
          <ActionReservee libelle={TC.annulerDemande} />
        </>
      ) : null}
      {vue.etat === "confirmee" ? (
        <>
          <p className="mt-2 text-[17px]">
            {T.enCoursLigne(vue.demandee, vue.reponse, vue.fin4 ?? "")}
          </p>
          <ActionReservee libelle={TC.annulerDemande} />
        </>
      ) : null}
      {vue.etat === "refusee" || vue.etat === "normal" ? (
        <>
          {vue.etat === "refusee" ? (
            <p className="mt-2 text-[17px]">
              {T.refuseRaison} {vue.motif} {T.refuseLigne}
            </p>
          ) : null}
          {actuel}
          <ActionReservee libelle={TC.changerDeCompte} />
        </>
      ) : null}
    </section>
  );
}
