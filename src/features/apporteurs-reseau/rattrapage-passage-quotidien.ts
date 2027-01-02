// Réseau d'apporteurs — rattrapage du PASSAGE QUOTIDIEN manqué pendant un arrêt du worker.
//
// Au redémarrage, `bootRepeatableJobs` repose la tâche planifiée : l'occurrence échue encore en
// attente différée est alors retirée (passage perdu) ; si le worker l'a promue avant, elle est jouée.
// D'où l'ordre : la marque « passage réussi », puis la file, puis la marque de nouveau (un passage
// écrit la marque AVANT de quitter la file, il est donc forcément vu par l'une des deux lectures).
//
// Un seul rattrapage par jour : identifiant fixe (BullMQ ignore un identifiant déjà pris) doublé d'une
// clé Redis, car la file n'est pas un registre (elle ne garde que les 50 dernières tâches terminées).
// Un jour entier manqué n'est pas rejoué. Aucun `server-only` : tourne dans le WORKER. Ne lève jamais.

import { redis } from "@/lib/redis";
import { apporteurCronsQueue, PATTERN_RESEAU_QUOTIDIEN } from "@/server/queue/queues";

import { jourParis } from "./autofacture-donnees";
import { nomErreurNeutre } from "./nom-erreur-neutre";
import { PREFIXE_PASSAGE, redisDeBuild } from "./surveillance-horloge";

const NOM = "reseau-quotidien";
const PREFIXE_TENTATIVE = "apporteurs:rattrapage-passage-quotidien:";
const TTL_TENTATIVE_SEC = 2 * 86_400;

export type VerdictRattrapage =
  "trop-tot" | "deja-passe" | "deja-en-file" | "deja-tente" | "ajoute" | "sans-file" | "illisible";

/** L'horaire du jour, en UTC comme la tâche planifiée (« minute heure * * * »). */
function prevuLe(maintenant: Date): Date {
  const lu = /^(\d+) (\d+) \* \* \*$/.exec(PATTERN_RESEAU_QUOTIDIEN);
  if (!lu) throw new RangeError("horaire quotidien non reconnu");
  const prevu = new Date(maintenant);
  prevu.setUTCHours(Number(lu[2]), Number(lu[1]), 0, 0);
  return prevu;
}

async function reussiDepuis(prevu: Date): Promise<boolean> {
  const marque = await redis.get(`${PREFIXE_PASSAGE}${NOM}`);
  return marque !== null && Date.parse(marque) >= prevu.getTime();
}

export async function rattraperPassageQuotidien(
  maintenant: Date = new Date(),
): Promise<VerdictRattrapage> {
  try {
    const file = apporteurCronsQueue;
    if (!file || redisDeBuild()) return "sans-file";
    const prevu = prevuLe(maintenant);
    if (maintenant < prevu) return "trop-tot";
    if (await reussiDepuis(prevu)) return "deja-passe";

    // En cours, en attente ou échue. L'occurrence de demain, différée, ne compte pas.
    const taches = await file.getJobs(["active", "waiting", "delayed", "prioritized", "paused"]);
    const due = taches.some(
      (t) => t?.name === NOM && t.timestamp + (t.delay ?? 0) <= maintenant.getTime(),
    );
    if (due) return "deja-en-file";
    if (await reussiDepuis(prevu)) return "deja-passe";

    const jour = jourParis(prevu);
    const cle = `${PREFIXE_TENTATIVE}${jour}`;
    if ((await redis.set(cle, "1", "EX", TTL_TENTATIVE_SEC, "NX")) !== "OK") return "deja-tente";
    try {
      await file.add(
        NOM,
        { type: NOM, tick: maintenant.toISOString() },
        { jobId: `rattrapage-${NOM}-${jour}` },
      );
    } catch (err) {
      await redis.del(cle);
      throw err;
    }
    console.warn(`[apporteur-crons] passage quotidien du ${jour} manqué : rattrapage ajouté`);
    return "ajoute";
  } catch (err) {
    console.warn(`[apporteur-crons] rattrapage du passage quotidien : ${nomErreurNeutre(err)}`);
    return "illisible";
  }
}
