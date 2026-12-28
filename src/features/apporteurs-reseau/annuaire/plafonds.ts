/**
 * Annuaire — plafonds tenus par le SITE, dans la mémoire partagée (Redis), sans rien en base.
 *
 * - 300 fiches par apporteur sur 24 h glissantes : une « fiche » est une entreprise DIFFÉRENTE
 *   montrée (résultat de recherche ou fiche ouverte). La revoir ne compte pas deux fois.
 * - 30 demandes par apporteur et par minute, 400 sur 24 h (réglable) : le CRM a un quota commun à
 *   tous.
 *
 * - La disponibilité MONTRÉE d'un établissement ne change pas pendant 24 h (`figerDisponibilites`) :
 *   rouvrir la page ne dit pas à quel moment elle a changé.
 *
 * Mémoire injoignable ou lente : refus, rien n'est montré.
 * Le numéro de l'entreprise n'entre jamais dans la mémoire : seulement une empreinte.
 */

import { createHmac } from "node:crypto";

import { checkRateLimit } from "@/lib/rate-limit";
import { redis } from "@/lib/redis";
import { secretEmpreinte } from "@/lib/security/empreinte-secret";

import type { Disponibilite } from "../verifier-disponibilite";
import { plafondDemandesAnnuaire } from "../interrupteur-annuaire";

export const PLAFOND_FICHES_PAR_JOUR = 300;
export const PLAFOND_DEMANDES_PAR_MINUTE = 30;
const JOUR_MS = 86_400_000;
const ATTENTE_MAX_MS = 800;

export type Verdict = "ok" | "plafond" | "indisponible";

/** « trop_vite » : réessayer dans une minute ; « plafond » : demain. */
export async function debitDemandes(apporteurId: string): Promise<Verdict | "trop_vite"> {
  const d = await checkRateLimit(`apporteur-annuaire:debit:${apporteurId}`, {
    limit: PLAFOND_DEMANDES_PAR_MINUTE,
    windowSec: 60,
    surPanne: "refuser",
  });
  if (!d.allowed) return d.panne ? "indisponible" : "trop_vite";
  const jour = await checkRateLimit(`apporteur-annuaire:jour:${apporteurId}`, {
    limit: plafondDemandesAnnuaire(),
    windowSec: 86_400,
    surPanne: "refuser",
  });
  if (jour.allowed) return "ok";
  return jour.panne ? "indisponible" : "plafond";
}

const empreinte = (siren: string) =>
  createHmac("sha256", secretEmpreinte() ?? "dev-sans-secret")
    .update(`apporteur-annuaire-fiche|${siren}`)
    .digest("hex");

async function bornee<T>(operation: Promise<T>): Promise<T> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, rejeter) => {
        minuterie = setTimeout(
          () => rejeter(new Error("annuaire: mémoire muette")),
          ATTENTE_MAX_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Compte les entreprises qui vont être montrées. Tout ou rien : au-delà du plafond, les nouvelles
 * sont retirées du compte et rien n'est montré. Deux demandes simultanées ne peuvent pas dépasser le
 * plafond (chacune ajoute, puis compte).
 */
export async function compterFiches(
  apporteurId: string,
  sirens: string[],
  maintenant: Date = new Date(),
): Promise<Verdict> {
  if (sirens.length === 0) return "ok";
  const cle = `apporteur-annuaire:fiches:${apporteurId}`;
  const t = maintenant.getTime();
  const membres = [...new Set(sirens)].map(empreinte);
  try {
    const pipe = redis.pipeline();
    pipe.zremrangebyscore(cle, 0, t - JOUR_MS);
    // `NX` : une entreprise déjà vue garde sa première date.
    for (const m of membres) pipe.zadd(cle, "NX", t, m);
    pipe.zcard(cle);
    pipe.pexpire(cle, JOUR_MS);
    const resultats = await bornee(pipe.exec());
    if (!resultats || resultats.some(([erreur]) => erreur)) return "indisponible";
    const total = resultats[membres.length + 1]?.[1];
    if (typeof total !== "number") return "indisponible";
    if (total <= PLAFOND_FICHES_PAR_JOUR) return "ok";
    const nouveaux = membres.filter((_, i) => resultats[i + 1]?.[1] === 1);
    if (nouveaux.length) await bornee(redis.zrem(cle, ...nouveaux));
    return "plafond";
  } catch {
    return "indisponible";
  }
}

const empreinteEtablissement = (siret: string) =>
  createHmac("sha256", secretEmpreinte() ?? "dev-sans-secret")
    .update(`apporteur-annuaire-dispo|${siret}`)
    .digest("hex");

/**
 * Rend la première réponse donnée à CET apporteur sur 24 h (fixes, jamais prolongées) pour chaque
 * établissement. « Déjà à vous » est son propre état : jamais gardé, toujours rendu à jour.
 * Mémoire muette : erreur, l'appelant ne montre rien.
 */
export async function figerDisponibilites(
  apporteurId: string,
  calculees: ReadonlyMap<string, Disponibilite>,
): Promise<Map<string, Disponibilite>> {
  const rendues = new Map(calculees);
  const autres = [...calculees].filter(([, d]) => d !== "deja_a_vous");
  if (autres.length === 0) return rendues;
  const pipe = redis.pipeline();
  for (const [siret, d] of autres) {
    const cle = `apporteur-annuaire:dispo:${apporteurId}:${empreinteEtablissement(siret)}`;
    pipe.set(cle, d, "PX", JOUR_MS, "NX");
    pipe.get(cle);
  }
  const resultats = await bornee(pipe.exec());
  autres.forEach(([siret], i) => {
    const [erreur, gardee] = resultats?.[2 * i + 1] ?? [new Error("vide"), null];
    if (erreur || (gardee !== "disponible" && gardee !== "non_disponible"))
      throw new Error("annuaire: mémoire muette");
    rendues.set(siret, gardee);
  });
  return rendues;
}
