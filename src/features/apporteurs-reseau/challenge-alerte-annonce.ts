/**
 * Challenges d'apporteurs — ne pas oublier d'annoncer. Le 18 du mois d'avant, un challenge publié dont
 * l'annonce n'est pas décidée est signalé à l'équipe, UNE fois. Jamais l'apporteur, aucune décision prise ici.
 * Module sans `server-only` : atteint par le WORKER. Annonces éteintes : rien n'est lu, rien ne se décide.
 * PAS ENCORE BRANCHÉ au passage quotidien : deux gardes y refusent toute mention des challenges (voir la PR).
 */
import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { regleProprePourChacun } from "./challenge-niveaux";
import { jourEnLettres, jourParisDe } from "./challenge-regles";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";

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
