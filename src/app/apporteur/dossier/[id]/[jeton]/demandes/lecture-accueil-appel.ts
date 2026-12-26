/**
 * Ce que l'accueil dit des demandes d'une personne : « une demande attend un geste » et « la rubrique a du contenu ».
 * Aucune règle propre : la carte d'appel est construite par `construireAppel` et jugée par `vueCarteAppel`, comme sur
 * « Demandes reçues ». Une seule requête sur les demandes, bornée ; la pause et la fin d'avenant ne sont lues que si
 * seules des offres non prises restent en jeu. Lecture en échec : rien n'est affirmé, l'erreur est tracée.
 */
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { REGIME_APPEL_LECTURE, REGIME_OFFRE_LECTURE } from "@/lib/equipe/masque-coordonnees";
import { prisma } from "@/lib/prisma";

import { vueCarteAppel } from "./appel/appel-vue";
import { construireAppel } from "./appel/construire-appel";
import { gardeAllumee } from "./garde-lecture";
import { avenantAppelFiniLecture, fenetreRappelAllumee, lirePausesAppel } from "./lecture";

export interface AccueilAppel {
  /** Au moins une carte d'appel propose encore d'agir (offre prenable, demande prise sans résultat). */
  attendUnGeste: boolean;
  /** Au moins une demande, et « Demandes reçues » s'ouvre pour elle (jamais un lien vers un 404). */
  rubrique: boolean;
}

export async function lireAccueilAppel(
  apporteurId: string,
  maintenant: Date,
): Promise<AccueilAppel> {
  const rien: AccueilAppel = { attendUnGeste: false, rubrique: false };
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: { apporteurId, transmiseAt: { not: null } },
      orderBy: { creeAt: "desc" },
      take: 50,
      select: {
        memberId: true,
        regime: true,
        creeAt: true,
        appelEtat: true,
        appelPrisAt: true,
        appelJusquAt: true,
        appelProlongations: true,
        appelContactId: true,
        repriseAt: true,
        gardeJusquAt: true,
        promesseClientAt: true,
      },
    });
    if (lignes.length === 0) return rien;
    const appels = lignes.filter((l) => l.regime === REGIME_APPEL_LECTURE);
    const actives = (pause: (memberId: string | null) => boolean, offreEteinte: boolean) =>
      appels.flatMap((l) => {
        const appel = construireAppel(
          {
            ...l,
            test: false,
            coordonnees: {
              entreprise: null,
              contact: null,
              telephone: null,
              email: null,
              ville: null,
              message: null,
            },
            faits: null,
            pause: pause(l.memberId),
            offreEteinte,
          },
          maintenant,
        );
        const vue = appel ? vueCarteAppel(appel, maintenant, true) : null;
        return vue?.actif ? [vue.etat] : [];
      });
    let etats = actives(() => false, false);
    if (etats.length > 0 && etats.every((e) => e === "offre")) {
      const pauses = await lirePausesAppel(appels);
      etats = actives(
        (m) => pauses === "toutes" || (m !== null && pauses.has(m)),
        await avenantAppelFiniLecture(apporteurId, maintenant),
      );
    }
    const rubrique =
      appels.length > 0 ||
      lignes.some((l) => l.regime === REGIME_OFFRE_LECTURE) ||
      (await fenetreRappelAllumee()) ||
      (await gardeAllumee());
    return { attendUnGeste: etats.length > 0, rubrique };
  } catch (err) {
    // Le NOM de l'erreur seulement (aucune donnée personnelle) ; l'accueil s'affiche sans rien affirmer.
    signalerErreurReseau("accueil apporteur : lecture des demandes d'appel", err);
    return rien;
  }
}
