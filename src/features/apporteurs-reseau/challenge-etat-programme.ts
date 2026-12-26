/**
 * Challenges d'apporteurs — l'état du programme, en LECTURE SEULE (lot 5-D9).
 *
 * Aucune écriture, aucun nom d'apporteur. Une lecture en panne rend « inconnu », jamais « prêt ».
 * Ce module lit le conteneur du SITE : le worker a ses propres réglages.
 */
import { prisma } from "@/lib/prisma";
import { chargerInterrupteurs } from "@/server/seo-pilotage/interrupteurs/releve";

import { jourParis } from "./autofacture-donnees";
import { lirePaliers } from "./challenge-paliers";
import { lireReglagesChallenges } from "./challenge-reglages";
import { lireVariables, type LigneVariable } from "./console/interrupteurs-lecture";
import { contratCouvreLesPrimes } from "./contrat-primes";
import { lireDernierPassage } from "./surveillance-passages";

/** Version du contrat que l'avenant unique crée : les primes en dépendent. */
const VERSION_AVENANT = "2.13";

const PREFIXE_ALERTE_ETAPE = "apporteur-surveillance-etape-";
export const JOURS_ETAPES_EN_ERREUR = 7;

export type EtatCondition = "ok" | "manque" | "inconnu";

export interface Condition {
  cle: "avenant" | "prix_minimum" | "base" | "worker" | "niveaux";
  libelle: string;
  etat: EtatCondition;
  detail: string;
}

export interface EtapeEnErreur {
  etape: string;
  /** Jours de Paris « AAAA-MM-JJ » des alertes, du plus récent au plus ancien. */
  jours: string[];
}

export interface EtatProgramme {
  reglages: LigneVariable[];
  /** Dernier passage quotidien sans aucune étape en erreur ; `null` : aucun connu. */
  dernierPassage: Date | null;
  /** `null` : le journal des alertes ne se lit pas. */
  etapesEnErreur: EtapeEnErreur[] | null;
  conditions: Condition[];
}

async function essayer<T>(lecture: () => Promise<T>): Promise<{ ok: true; v: T } | { ok: false }> {
  try {
    return { ok: true, v: await lecture() };
  } catch {
    return { ok: false };
  }
}

/** Les étapes du passage pour lesquelles une alerte est partie ces derniers jours. */
export async function lireEtapesEnErreur(maintenant: Date): Promise<EtapeEnErreur[]> {
  const depuis = new Date(maintenant.getTime() - JOURS_ETAPES_EN_ERREUR * 86_400_000);
  const lignes = await prisma.emailLog.findMany({
    where: { jobId: { startsWith: PREFIXE_ALERTE_ETAPE }, createdAt: { gte: depuis } },
    select: { jobId: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const parEtape = new Map<string, string[]>();
  for (const { jobId } of lignes) {
    const m = /^(.+)-(\d{4}-\d{2}-\d{2})$/.exec(jobId?.slice(PREFIXE_ALERTE_ETAPE.length) ?? "");
    if (!m) continue;
    const jours = parEtape.get(m[1]!) ?? [];
    if (!jours.includes(m[2]!)) jours.push(m[2]!);
    parEtape.set(m[1]!, jours);
  }
  return [...parEtape].map(([etape, jours]) => ({ etape, jours }));
}

function conditionAvenant(): Condition {
  const ok = contratCouvreLesPrimes(VERSION_AVENANT);
  return {
    cle: "avenant",
    libelle: "Avenant qui prévoit les primes",
    etat: ok ? "ok" : "manque",
    detail: ok
      ? "L'outil reconnaît la version du contrat qui prévoit les primes."
      : "L'outil ne reconnaît encore aucune version du contrat qui prévoit les primes.",
  };
}

async function conditionPrixMinimum(): Promise<Condition> {
  const base = { cle: "prix_minimum" as const, libelle: "Prix minimum d'une Journée" };
  const r = await essayer(lireReglagesChallenges);
  if (!r.ok) return { ...base, etat: "inconnu", detail: "Les réglages ne se lisent pas." };
  return r.v.prix_net_minimum_cents.valeur === null
    ? { ...base, etat: "manque", detail: "Aucun prix minimum n'est réglé." }
    : {
        ...base,
        etat: "ok",
        detail: "Réglé sur le site. Le réglage propre au worker ne se voit pas d'ici.",
      };
}

async function conditionBase(): Promise<Condition> {
  const base = { cle: "base" as const, libelle: "Base de données à jour" };
  const r = await essayer(() =>
    Promise.all([
      prisma.challengePalier.count(),
      prisma.challengePrimeVersement.count(),
      prisma.challengeReglage.count(),
    ]),
  );
  return r.ok
    ? { ...base, etat: "ok", detail: "Les tables des challenges à niveaux se lisent." }
    : {
        ...base,
        etat: "manque",
        detail: "Les tables des challenges à niveaux manquent ou ne répondent pas.",
      };
}

async function conditionWorker(): Promise<Condition> {
  const base = { cle: "worker" as const, libelle: "Worker à la même version que le site" };
  const r = await essayer(() => chargerInterrupteurs());
  if (r.ok && r.v.worker.connu)
    return { ...base, etat: "ok", detail: "Le worker a démarré avec la même version." };
  if (r.ok && !r.v.worker.connu && r.v.worker.raison === "autre-version")
    return {
      ...base,
      etat: "manque",
      detail: "Le dernier démarrage connu du worker porte une autre version, ou aucune.",
    };
  return { ...base, etat: "inconnu", detail: "Aucun relevé du worker : à vérifier à la main." };
}

async function conditionNiveaux(): Promise<Condition> {
  const base = { cle: "niveaux" as const, libelle: "Niveaux des challenges lisibles" };
  const r = await essayer(async () => {
    const challenges = await prisma.challengeApporteur.findMany({
      where: { statut: { in: ["brouillon", "publie"] } },
      select: { id: true, titre: true, version: true },
    });
    const avec = new Set(
      (
        await prisma.challengePalier.findMany({
          where: { challengeId: { in: challenges.map((c) => c.id) } },
          select: { challengeId: true },
        })
      ).map((p) => p.challengeId),
    );
    const aNiveaux = challenges.filter((c) => avec.has(c.id));
    const paliers = await lirePaliers(aNiveaux);
    return aNiveaux.filter((c) => paliers.get(c.id) == null).map((c) => c.titre);
  });
  if (!r.ok) return { ...base, etat: "inconnu", detail: "Les niveaux ne se lisent pas." };
  return r.v.length === 0
    ? { ...base, etat: "ok", detail: "Aucun niveau illisible." }
    : {
        ...base,
        etat: "manque",
        detail: `Niveaux illisibles (aucune prime créée) : ${r.v.join(" ; ")}.`,
      };
}

export async function lireEtatProgramme(maintenant: Date = new Date()): Promise<EtatProgramme> {
  const [dernierPassage, etapes, prix, base, worker, niveaux] = await Promise.all([
    lireDernierPassage("reseau-quotidien"),
    essayer(() => lireEtapesEnErreur(maintenant)),
    conditionPrixMinimum(),
    conditionBase(),
    conditionWorker(),
    conditionNiveaux(),
  ]);
  return {
    reglages: lireVariables().filter((v) => v.nom.startsWith("APPORTEUR_CHALLENGES_")),
    dernierPassage,
    etapesEnErreur: etapes.ok ? etapes.v : null,
    conditions: [conditionAvenant(), prix, base, worker, niveaux],
  };
}

/** « 26/12/2026 à 18:03 » (heure de Paris). */
export function dateEtHeureDeParis(d: Date): string {
  const heure = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${jourParis(d).split("-").reverse().join("/")} à ${heure}`;
}
