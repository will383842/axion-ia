// « Mon activité » (E-03) : la LECTURE puis la vue V10. Appelée par une seule ligne de `stats/page.tsx`,
// après les gardes d'accès de l'ancienne page (404, lien d'exemple, restreint). Composant SERVEUR.
// Lit la même fonction que l'ancienne page, deux fois au plus : la période, puis la période d'AVANT
// (même fonction, date décalée). « Depuis le début » : une seule lecture, depuis l'arrivée.

import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";
import {
  maintenantDecale,
  moisDepuisLeDebut,
  periodeActiviteDepuis,
} from "@/features/apporteurs-reseau/stats-espace";

import { VueActiviteV10 } from "./VueActiviteV10";

type Dossier = {
  id: string;
  prenom: string;
  signeParSocieteAt?: Date | null;
  signeParApporteurAt?: Date | null;
};

export async function PageActiviteV10({
  dossier,
  jeton,
  recherche,
}: {
  dossier: Dossier;
  jeton: string;
  recherche: { [cle: string]: string | string[] | undefined };
}): Promise<React.JSX.Element> {
  const maintenant = new Date();
  const periode = periodeActiviteDepuis(recherche.periode);
  const arriveeLe = dossier.signeParSocieteAt ?? dossier.signeParApporteurAt ?? null;
  const n = periode === "tout" ? moisDepuisLeDebut(maintenant, arriveeLe) : Number(periode);
  // Une entreprise que « Mes entreprises » ne montre pas n'est pas comptée ici non plus.
  const options = { sansNonMontrees: true };
  const vue = await lireStatsEspace(dossier.id, maintenant, n, options);
  const vueAvant =
    periode === "tout"
      ? null
      : await lireStatsEspace(dossier.id, maintenantDecale(maintenant, n), n, options);
  // Période vide : la personne n'a-t-elle jamais rien eu ? Alors « choisissez plus long » ne sert à rien.
  const jamaisRien =
    vue.vide && periode !== "tout"
      ? (
          await lireStatsEspace(
            dossier.id,
            maintenant,
            moisDepuisLeDebut(maintenant, arriveeLe),
            options,
          )
        ).vide
      : false;
  return (
    <VueActiviteV10
      jamaisRien={jamaisRien}
      dossier={dossier}
      contexte={{
        mode: "apporteur",
        id: dossier.id,
        jeton,
        base: `/apporteur/dossier/${dossier.id}/${jeton}`,
      }}
      vue={vue}
      vueAvant={vueAvant}
      periode={periode}
      avant={recherche.avant === "1"}
      arriveeLe={arriveeLe}
    />
  );
}
