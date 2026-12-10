// « Mes réseaux » V10 côté serveur : lit le kit (API publique du moteur, lecture seule) quand l'interrupteur du
// kit est allumé, puis rend `PageReseau` dans le cadre de l'espace (qui est le cadre V10 quand le V10 est
// allumé). Appelée par UNE ligne d'aiguillage de `supports/kit-reseaux/page.tsx`. Aucune écriture.

import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { kitDe, lirePersonneKit } from "@/features/apporteurs-reseau/supports/reseaux";

import { EspaceCadre } from "../EspaceCadre";
import { TEXTES_RESEAUX as T } from "./textes-v10/reseaux";
import { PageReseau } from "./reseaux/PageReseau";

export async function VueReseauxV10({
  dossier,
  jeton,
  demande,
}: {
  readonly dossier: { readonly id: string; readonly prenom: string };
  readonly jeton: string;
  readonly demande: string | string[] | undefined;
}): Promise<React.JSX.Element> {
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const allume = kitReseauxActif();
  const etat = allume ? await lirePersonneKit(dossier.id, dossier.prenom) : null;
  const personne =
    etat && (etat.etat === "pret" || etat.etat === "sans-page") ? etat.personne : null;
  const reseau = Array.isArray(demande) ? demande[0] : demande;
  return (
    <EspaceCadre
      actif="supports"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={T.titre}
    >
      <PageReseau
        ctx={{ mode: "apporteur", id: dossier.id, jeton, base }}
        kitAllume={allume}
        kit={personne ? kitDe(personne) : null}
        raison={
          personne || !etat
            ? undefined
            : (etat.etat as "page-hors-ligne" | "sans-accord" | "indisponible")
        }
        sansPage={etat?.etat === "sans-page" ? { refus: etat.refusPage } : undefined}
        reseauDemande={reseau}
      />
    </EspaceCadre>
  );
}
