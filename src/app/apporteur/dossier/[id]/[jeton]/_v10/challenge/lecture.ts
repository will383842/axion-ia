// Les challenges que l'Accueil V10 montre à UN apporteur (lots 5-E5 et 5-E6). SERVEUR, lecture seule.
//
// Éteint (`APPORTEUR_CHALLENGES_ESPACE_ENABLED` ou `APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : `null` SANS
// AUCUNE LECTURE, et l'Accueil garde sa carte d'avant. Une panne rend aussi `null` : l'espace ne casse jamais.
// Visibilité : la règle existante (`lireAfficheChallenge`), sans condition d'accord. Un challenge fini reste
// montré quelques mois, et au-delà tant qu'une prime enregistrée n'est pas versée.

import {
  etatAcceptation,
  reglementsAAccepter,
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

import { lireAvancements, primeTient, type AvancementChallenge } from "./avancement";
import { lireRecompenses, type RecompenseVue } from "./recompenses";

/** Jours après la fin pendant lesquels un challenge reste montré (affichage seul, aucun droit). */
const JOURS_APRES_LA_FIN = 120;
/** Au-delà, seul un challenge où une prime attend encore est montré. */
const JOURS_DE_RECHERCHE = 400;
/**
 * Les autres genres (cooptation, entrants) ont leurs propres lots et leurs propres textes. « Premiers pas »
 * (`demarrage`, lot 5-E7) n'a de carte que pour qui il a commencé : la période est celle de la personne.
 */
const NIVEAUX_MONTRES = ["mensuel", "temps_fort", "annuel", "demarrage"];
const PRIME_EN_ATTENTE: ReadonlySet<string> = new Set([
  "enregistree",
  "validee",
  "en_verification",
]);
/** Le mois suivant est annoncé à partir du 20 : un début plus lointain n'est jamais lisible. */
const JOURS_AVANT_LE_DEBUT = 45;

export interface ChallengeVu {
  /** Ce qui change à l'écran (lot 5-E7) ; absent : la carte ordinaire d'un challenge. */
  genre?: "premiers_pas" | "carte_annee";
  vue: VueEncartChallenge;
  moment: "en_cours" | "a_venir" | "fini";
  arreteLe: string | null;
  /** Jour de la suspension ; absent : pas suspendu. */
  suspenduLe?: string;
  /** « Premiers pas » : la durée de chacun, écrite au challenge. */
  dureeJours?: number;
  /** Jour de Paris de la page : une date de versement passée n'est plus promise. */
  aujourdhui: string;
  /** Les paliers publiés ; nul : ils ne se lisent pas, la phrase de la règle les remplace. */
  paliers: readonly Palier[] | null;
  acceptation: EtatAcceptation;
  /** Vrai seulement si l'accord sert encore (même règle que la page « Challenge »). */
  aAccepter: boolean;
  /** Nul : aucun relevé pour ce challenge. */
  avancement: AvancementChallenge | null;
  /** Lots de CET apporteur (lot 5-G2) ; vide si éteint ; nul : illisible. */
  recompenses: readonly RecompenseVue[] | null;
  /** Challenge fini sans rien qui attende : la carte est repliée. */
  replie: boolean;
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
        finLe: { gte: decaler(aujourdhui, -JOURS_DE_RECHERCHE) },
        OR: [{ niveau: null }, { niveau: { in: NIVEAUX_MONTRES } }],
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
        suspenduLe: true,
        dureeIndividuelleJours: true,
      },
      take: 60,
    });
    const lus = await Promise.all(
      lignes.map(async (l) => {
        const vue = await lireAfficheChallenge(l.id, aujourdhui, true, true, apporteurId, true);
        return vue ? { ligne: l, vue } : null;
      }),
    );
    const limite = decaler(aujourdhui, -JOURS_APRES_LA_FIN).toISOString().slice(0, 10);
    // Fini depuis longtemps : lu seulement si une prime ou un accord de CET apporteur y attend encore. Chaque
    // avancement relit les ventes comptées : jamais tous les challenges de l'année à chaque ouverture.
    const anciens = lus.filter((x) => x !== null && x.vue.finLe < limite).map((x) => x!.ligne.id);
    const [attendus, primes] = await Promise.all([
      reglementsAAccepter(apporteurId, aujourdhui)
        .then((l) => new Set(l.map((c) => c.id)))
        .catch(() => new Set<string>()),
      anciens.length === 0
        ? []
        : prisma.challengePrime.findMany({
            where: {
              apporteurId,
              challengeId: { in: anciens },
              statut: { in: ["a_valider", "validee", "a_reprendre"] },
            },
            select: { challengeId: true },
          }),
    ]);
    const enAttente = new Set(primes.map((p) => p.challengeId));
    const visibles = lus
      .filter((x) => x !== null)
      .filter(
        (x) => x.vue.finLe >= limite || enAttente.has(x.ligne.id) || attendus.has(x.ligne.id),
      );
    if (visibles.length === 0) return [];
    const ids = visibles.map((x) => x.ligne.id);
    const [paliers, avancements, acceptations, recompenses] = await Promise.all([
      lirePaliers(visibles.map((x) => x.ligne)).catch(() => null),
      lireAvancements(apporteurId, ids, maintenant).catch(
        () => new Map<string, AvancementChallenge>(ids.map((id) => [id, "indisponible"])),
      ),
      // Une panne de cette lecture ne masque pas le challenge : le lien du règlement reste.
      Promise.all(
        ids.map((id) =>
          etatAcceptation(id, apporteurId).catch((): EtatAcceptation => ({ demandee: false })),
        ),
      ),
      lireRecompenses(apporteurId, ids),
    ]);
    return visibles
      .flatMap(({ ligne, vue }, i): ChallengeVu[] => {
        const archiveLe =
          ligne.statut === "archive" && ligne.archiveAt ? jourParisDe(ligne.archiveAt) : null;
        const avancement = avancements.get(ligne.id) ?? null;
        const premiersPas = ligne.niveau === "demarrage";
        // Sans relevé, il n'est pas ouvert à cette personne (pas encore commencé, ou jamais) : rien.
        if (premiersPas && avancement === null) return [];
        // Lecture en panne avant le premier jour : rien n'est annoncé.
        if (premiersPas && vue.debutLe > aujourdhui) return [];
        // Sa période à elle, telle que le serveur l'a lue : elle seule dit « terminé ».
        const propre =
          premiersPas && avancement !== null && avancement !== "indisponible"
            ? avancement.periode
            : null;
        const finLe = propre?.finLe ?? vue.finLe;
        // Archivé APRÈS sa fin : simple rangement, jamais « arrêté ».
        const arreteLe = archiveLe !== null && archiveLe <= finLe ? archiveLe : null;
        const moment =
          arreteLe !== null || finLe < aujourdhui
            ? "fini"
            : (propre?.debutLe ?? vue.debutLe) > aujourdhui
              ? "a_venir"
              : "en_cours";
        const aAccepter = attendus.has(ligne.id);
        const primeAttend =
          avancement !== null &&
          avancement !== "indisponible" &&
          avancement.prime !== null &&
          PRIME_EN_ATTENTE.has(avancement.prime.etat);
        const lots = recompenses === null ? null : (recompenses.get(ligne.id) ?? []);
        // Un lot pas encore remis attend encore, même une fois le fournisseur réglé.
        const lotAttend =
          primeTient(avancement) && (lots?.some((l) => l.remiseLe === null) ?? false);
        if (finLe < limite && !primeAttend && !lotAttend && !aAccepter) return [];
        return [
          {
            ...(premiersPas
              ? { genre: "premiers_pas" as const }
              : ligne.niveau === "annuel"
                ? { genre: "carte_annee" as const }
                : {}),
            vue,
            ...(premiersPas && ligne.dureeIndividuelleJours
              ? { dureeJours: ligne.dureeIndividuelleJours }
              : {}),
            arreteLe,
            ...(ligne.suspenduLe ? { suspenduLe: jourParisDe(ligne.suspenduLe) } : {}),
            aujourdhui,
            moment,
            paliers: paliers?.get(ligne.id) ?? null,
            acceptation: acceptations[i] ?? { demandee: false },
            aAccepter,
            avancement,
            recompenses: lots,
            replie:
              moment === "fini" &&
              !primeAttend &&
              !lotAttend &&
              !aAccepter &&
              avancement !== "indisponible",
          },
        ];
      })
      .sort((a, b) => ORDRE[a.moment] - ORDRE[b.moment]);
  } catch {
    return null;
  }
}
