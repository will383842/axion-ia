/**
 * Challenges d'apporteurs — prévenir l'équipe AVANT chaque annonce, puis APRÈS. Messages internes
 * seulement : jamais un e-mail à un apporteur, aucune décision prise ici.
 * `etapeVeilleAnnonce` (préavis le 10, veille le 18, bilan, fin de série) est appelée à la fin de l'étape
 * d'annonce ; ses lectures sont dans `veille-annonce`. Module sans `server-only` : atteint par le WORKER.
 * `etapeAlerteAnnonceNonDecidee` (lot 7) n'est branchée nulle part : la veille la remplace.
 */
import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { regleProprePourChacun } from "./challenge-niveaux";
import { jourEnLettres, jourParisDe } from "./challenge-regles";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { signalerErreurReseau } from "./signaler";
import {
  controlerAnnonce,
  jourDeLaVeille,
  jourDuPreavis,
  lireAnnoncesAttendues,
  lireBilans,
  lireFinDeSerie,
} from "./veille-annonce";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/** Le 18 du mois précédant `debutLe` (« AAAA-MM-JJ »). */
function le18DAvant(debutLe: string): string {
  const [a, m] = debutLe.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 2, 18)).toISOString().slice(0, 10);
}

export async function etapeAlerteAnnonceNonDecidee(maintenant: Date): Promise<void> {
  if (!challengesAnnonceActifs()) return;
  const aujourdhui = jourParisDe(maintenant);
  let lus;
  try {
    lus = await prisma.challengeApporteur.findMany({
      where: {
        statut: "publie",
        annonceDecision: null,
        suspenduLe: null,
        debutLe: { gt: new Date(`${aujourdhui}T00:00:00.000Z`) },
      },
      orderBy: [{ debutLe: "asc" }, { id: "asc" }],
    });
  } catch (err) {
    // Table ou colonne absente : la migration n'est pas passée.
    const code = (err as { code?: unknown } | null)?.code;
    if (code === "P2021" || code === "P2022") return;
    throw err;
  }
  for (const c of lus) {
    // Redit ce que la requête demande : rien ne se signale sur une ligne douteuse.
    if (c.statut !== "publie" || c.annonceDecision || c.suspenduLe) continue;
    const debutLe = enJour(c.debutLe);
    if (debutLe <= aujourdhui || aujourdhui < le18DAvant(debutLe)) continue;
    // « Premiers pas » et les autres règles propres à chacun ne s'annoncent pas.
    if (regleProprePourChacun(c)) continue;
    await alerteInterne({
      jobId: `challenge-annonce-pas-decidee-${c.id}`,
      code: "challenge_annonce_pas_decidee",
      titre: "Challenge publié, annonce pas décidée",
      message: `« ${c.titre} » commence le ${jourEnLettres(debutLe, true)} et son annonce n'est pas décidée. Décidez-la sur sa fiche, ou laissez-le sans annonce.`,
      cibleType: "ChallengeApporteur",
      cibleId: c.id,
      chemin: `apporteurs/challenges/${c.id}`,
      maintenant,
    });
  }
}

const ARRET = "Pour arrêter : dépublier avant le jour de l'annonce.";

function signaler(err: unknown): void {
  // Table ou colonne absente : la migration n'est pas passée.
  const code = (err as { code?: unknown } | null)?.code;
  if (code !== "P2021" && code !== "P2022") signalerErreurReseau("veille de l'annonce", err);
}

/** Préavis et veille : la même liste ; la veille ne part que si une ligne n'est pas bonne. */
async function avantLAnnonce(maintenant: Date): Promise<void> {
  const aujourdhui = jourParisDe(maintenant);
  for (const a of await lireAnnoncesAttendues(aujourdhui)) {
    try {
      const { c, jourDu, decidee } = a;
      const preavis = aujourdhui >= jourDuPreavis(jourDu) && aujourdhui < jourDu;
      // Décidée : le jour venu, l'envoi est passé. Pas décidée : signalée jusqu'au début.
      const veille = aujourdhui >= jourDeLaVeille(jourDu) && (!decidee || aujourdhui < jourDu);
      if (!preavis && !veille) continue;
      const controles = await controlerAnnonce(a, maintenant);
      const message = [
        `« ${c.titre} » : annonce attendue le ${jourEnLettres(jourDu, true)}.`,
        ...controles.map((l) => `• ${l.libelle} : ${l.valeur}.`),
        ARRET,
      ].join("\n");
      const commun = {
        message,
        cibleType: "ChallengeApporteur",
        cibleId: c.id,
        chemin: `apporteurs/challenges/${c.id}`,
        maintenant,
      };
      if (preavis)
        await alerteInterne({
          ...commun,
          jobId: `challenge-veille-preavis-${c.id}`,
          code: "challenge_veille_preavis",
          titre: `Préavis annonce : ${c.titre}`,
        });
      if (veille && controles.some((l) => !l.bon))
        await alerteInterne({
          ...commun,
          jobId: `challenge-veille-veille-${c.id}`,
          code: "challenge_veille_defaut",
          titre: `Annonce pas prête : ${c.titre}`,
        });
    } catch (err) {
      signaler(err);
    }
  }
}

async function apresLEnvoi(maintenant: Date): Promise<void> {
  const dit = (n: number | null) => (n === null ? "inconnu" : String(n));
  for (const b of await lireBilans(maintenant)) {
    const trace = b.sansTrace ? ` Sans trace au journal pour ${b.sansTrace}.` : "";
    await alerteInterne({
      jobId: `challenge-veille-bilan-${b.id}`,
      code: "challenge_veille_bilan",
      titre: `Bilan annonce : ${b.titre}`,
      message: [
        `« ${b.titre} »`,
        `Parti à ${b.partis === null ? "inconnu" : `${b.partis} ${b.partis > 1 ? "personnes" : "personne"}`}. Refusé pour ${dit(b.refuses)}. Reste ${dit(b.reste)}.${trace}`,
        "Aucun nom dans ce message : la suite se lit en console, sur la fiche du challenge.",
      ].join("\n"),
      cibleType: "ChallengeApporteur",
      cibleId: b.id,
      chemin: `apporteurs/challenges/${b.id}`,
      maintenant,
    });
  }
}

async function finDeSerie(maintenant: Date): Promise<void> {
  const dernier = await lireFinDeSerie(jourParisDe(maintenant));
  if (!dernier) return;
  await alerteInterne({
    jobId: `challenge-veille-fin-serie-${dernier.id}`,
    code: "challenge_veille_fin_de_serie",
    titre: "Challenges : rien de publié après le dernier",
    message: `« ${dernier.titre} » finit le ${jourEnLettres(dernier.finLe, true)} et aucun autre challenge publié ne le suit.`,
    cibleType: "ChallengeApporteur",
    cibleId: dernier.id,
    chemin: "apporteurs/challenges",
    maintenant,
  });
}

/** Ne lève jamais : une partie en échec n'empêche pas les autres. Part même annonces éteintes. */
export async function etapeVeilleAnnonce(maintenant: Date): Promise<void> {
  for (const partie of [avantLAnnonce, apresLEnvoi, finDeSerie]) {
    try {
      await partie(maintenant);
    } catch (err) {
      signaler(err);
    }
  }
}
