// Les challenges que l'Accueil V10 montre à UN apporteur (lots 5-E5 et 5-E6). SERVEUR, lecture seule.
//
// Éteint (`APPORTEUR_CHALLENGES_ESPACE_ENABLED` ou `APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : `null` SANS
// AUCUNE LECTURE, et l'Accueil garde sa carte d'avant. Une panne rend aussi `null` : l'espace ne casse jamais.
// Visibilité : la règle existante (`lireAfficheChallenge`), sans condition d'accord. Un challenge fini reste
// montré quelques mois, le temps que ses primes soient versées.

import {
  etatAcceptation,
  type EtatAcceptation,
} from "@/features/apporteurs-reseau/acceptation-reglement";
import {
  lireAfficheChallenge,
  type VueEncartChallenge,
} from "@/features/apporteurs-reseau/challenge-donnees";
import { lirePaliers, type Palier } from "@/features/apporteurs-reseau/challenge-paliers";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { prisma } from "@/lib/prisma";

import { lireAvancements, type AvancementChallenge } from "./avancement";

/** Jours après la fin pendant lesquels un challenge reste montré (affichage seul, aucun droit). */
const JOURS_APRES_LA_FIN = 120;
/** Le mois suivant est annoncé à partir du 20 : un début plus lointain n'est jamais lisible. */
const JOURS_AVANT_LE_DEBUT = 45;

export interface ChallengeVu {
  vue: VueEncartChallenge;
  moment: "en_cours" | "a_venir" | "fini";
  arreteLe: string | null;
  /** Les paliers publiés ; nul : ils ne se lisent pas, la phrase de la règle les remplace. */
  paliers: readonly Palier[] | null;
  acceptation: EtatAcceptation;
  /** Nul : les données de l'apporteur ne sont pas disponibles. */
  avancement: AvancementChallenge | null;
}

const ORDRE = { en_cours: 0, a_venir: 1, fini: 2 } as const;

function decaler(jour: string, nb: number): Date {
  const d = new Date(`${jour}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + nb);
  return d;
}

export async function lireVosChallenges(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<ChallengeVu[] | null> {
  if (!challengesEspaceActifs() || !challengesPaliersActifs()) return null;
  try {
    const aujourdhui = jourParisDe(maintenant);
    const lignes = await prisma.challengeApporteur.findMany({
      where: {
        statut: { in: ["publie", "archive"] },
        publieAt: { not: null },
        finLe: { gte: decaler(aujourdhui, -JOURS_APRES_LA_FIN) },
        debutLe: { lte: decaler(aujourdhui, JOURS_AVANT_LE_DEBUT) },
      },
      orderBy: { debutLe: "desc" },
      select: {
        id: true,
        version: true,
        niveau: true,
        seuil: true,
        primeHtCents: true,
        statut: true,
        archiveAt: true,
      },
      take: 30,
    });
    const lus = await Promise.all(
      lignes.map(async (l) => {
        const vue = await lireAfficheChallenge(l.id, aujourdhui);
        return vue ? { ligne: l, vue } : null;
      }),
    );
    const visibles = lus.filter((x) => x !== null);
    if (visibles.length === 0) return [];
    const ids = visibles.map((x) => x.ligne.id);
    const [paliers, avancements, acceptations] = await Promise.all([
      lirePaliers(visibles.map((x) => x.ligne)).catch(() => null),
      lireAvancements(apporteurId, ids).catch(() => null),
      // Une panne de cette lecture ne masque pas le challenge : le lien du règlement reste.
      Promise.all(
        ids.map((id) =>
          etatAcceptation(id, apporteurId).catch((): EtatAcceptation => ({ demandee: false })),
        ),
      ),
    ]);
    return visibles
      .map(({ ligne, vue }, i): ChallengeVu => {
        const arreteLe =
          ligne.statut === "archive" && ligne.archiveAt ? jourParisDe(ligne.archiveAt) : null;
        return {
          vue,
          arreteLe,
          moment:
            arreteLe !== null || vue.finLe < aujourdhui
              ? "fini"
              : vue.debutLe > aujourdhui
                ? "a_venir"
                : "en_cours",
          paliers: paliers?.get(ligne.id) ?? null,
          acceptation: acceptations[i] ?? { demandee: false },
          avancement: avancements?.get(ligne.id) ?? null,
        };
      })
      .sort((a, b) => ORDRE[a.moment] - ORDRE[b.moment]);
  } catch {
    return null;
  }
}
