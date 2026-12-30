// Les alertes internes sur les envois non vérifiés sont plafonnées : au plafond, une dernière
// alerte dit que les suivants attendent en console. Rien n'est perdu, la console les montre tous.

import "server-only";

import { checkRateLimit } from "@/lib/rate-limit";

export async function alerteNonVerifiee(
  formulaire: "avis" | "podcast",
): Promise<{ alerter: boolean; autresEnAttente: boolean }> {
  const heure = { windowSec: 3600 };
  const quota = await checkRateLimit(`antispam:alerte:${formulaire}`, { limit: 10, ...heure });
  if (quota.allowed) return { alerter: true, autresEnAttente: false };
  const suite = await checkRateLimit(`antispam:alerte-suite:${formulaire}`, { limit: 1, ...heure });
  return { alerter: suite.allowed, autresEnAttente: suite.allowed };
}
