// « À appeler » — l'alerte du passage quotidien (2026-12-09).
//
// Pas de `server-only` : ce module tourne dans le WORKER. Il n'importe NI `contrat-envoye-le` NI
// `etape-apporteur-liste` (qui, eux, ne résolvent pas dans le worker) : l'origine du délai est lue par
// `origineEnBase(…, { partisSeulement: true })` : les envois PARTIS (`sent`), hors rappels — la même
// définition que « Contrat envoyé le » de la liste.
//
// Une alerte par échéance (clé `cleAlerte`), jamais le nom de la personne. Un retard de plus de
// 7 jours n'alerte pas (la liste le montre) : pas de rafale au démarrage.

import { prisma } from "@/lib/prisma";
import {
  cleAlerte,
  echeanceAppel,
  estAAppeler,
  jourParisPlus,
} from "@/lib/commercial-application/a-appeler";
import { lireAppelsListe } from "@/features/commercial-application/appels-relance-lecture";
import { AUCUN_APPEL } from "@/lib/commercial-application/a-appeler";

import { alerteInterne } from "./alerte-interne";
import { origineEnBase } from "./expiration-lien";

/** Au-delà de ce retard (jours), l'échéance n'alerte plus. */
export const RETARD_ALERTE_MAX_JOURS = 7;

/**
 * Les dossiers classés. Lu ici plutôt que par `retrait.ts` (qui tire l'effacement RGPD dans le worker) ;
 * table absente (migration pas jouée, P2021) : personne n'est classé.
 */
async function idsClasses(): Promise<Set<string>> {
  try {
    const l = await prisma.apporteurReseauRetrait.findMany({
      where: { remisLe: null },
      select: { apporteurId: true },
    });
    return new Set(l.map((x) => x.apporteurId));
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2021") return new Set();
    throw err;
  }
}

/** Rend le nombre d'alertes parties. */
export async function etapeAAppeler(maintenant: Date): Promise<number> {
  const [candidats, retires] = await Promise.all([
    prisma.apporteurReseau.findMany({
      // `effaceLe: null` : un dossier effacé (RGPD, plan É12) n'est plus appelé.
      where: { statut: "dossier_en_cours", signeParApporteurAt: null, effaceLe: null },
      select: { id: true, submissionId: true },
    }),
    idsClasses(),
  ]);
  const actifs = candidats.filter((c) => !retires.has(c.id));
  if (actifs.length === 0) return 0;
  const appels = await lireAppelsListe(actifs.map((c) => c.id)); // table absente → vide
  const plancher = jourParisPlus(maintenant, -RETARD_ALERTE_MAX_JOURS);
  let alertes = 0;
  for (const c of actifs) {
    const origine = await origineEnBase(c.id, c.submissionId, { partisSeulement: true });
    if (!origine) continue;
    const etape = { type: "contrat-envoye", le: origine } as const;
    const resume = appels.get(c.id) ?? AUCUN_APPEL;
    if (!estAAppeler(etape, resume, maintenant)) continue;
    const echeance = echeanceAppel(etape, resume);
    if (!echeance || echeance.jour < plancher) continue;
    const parti = await alerteInterne({
      jobId: cleAlerte(c.id, resume),
      code: "apporteur_a_appeler",
      titre: "Candidat apporteur à appeler",
      message:
        "Dossier non signé 10 jours après le lien (ou rappel prévu aujourd'hui) : console › Candidats apporteurs › À appeler.",
      cibleType: "ApporteurReseau",
      cibleId: c.id,
      chemin: `apporteurs/${c.id}`,
      maintenant,
    });
    if (parti) alertes += 1;
  }
  return alertes;
}
