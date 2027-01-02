/**
 * Challenges d'apporteurs — l'état du programme, en LECTURE SEULE (lot 5-D9).
 *
 * Aucune écriture, aucun nom d'apporteur. Une lecture en panne rend « inconnu », jamais « prêt ».
 * Ce module lit le conteneur du SITE : le worker a ses propres réglages.
 */
import { prisma } from "@/lib/prisma";
import { chargerInterrupteurs } from "@/server/seo-pilotage/interrupteurs/releve";

import { jourParis } from "./autofacture-donnees";
import { afficheDepuisBase } from "./challenge-affiche-cartes";
import { lirePaliers } from "./challenge-paliers";
import { lireReglagesChallenges } from "./challenge-reglages";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { verifierEmpreinteChallenge } from "./challenge-regles";
import { lireVariables, type LigneVariable } from "./console/interrupteurs-lecture";
import { contratCouvreLesPrimes } from "./contrat-primes";
import { enRetard, lireDernierPassage } from "./surveillance-passages";

/** Version du contrat que l'avenant unique crée : les primes en dépendent. */
const VERSION_AVENANT = "2.13";

const PREFIXE_ALERTE_ETAPE = "apporteur-surveillance-etape-";
/**
 * Le constat des primes s'arrête SANS mettre l'étape en erreur : il n'envoie que ces alertes.
 * Les préfixes sont ceux de `challenge-constat.ts`.
 */
const ALERTES_DU_CONSTAT: ReadonlyArray<readonly [prefixe: string, etape: string]> = [
  ["challenge-constat-interrompu-", "constat des primes interrompu"],
  ["challenge-paliers-illisibles-", "constat des primes : niveaux illisibles"],
  ["challenge-prix-minimum-absent-", "constat des primes : prix minimum non réglé"],
  ["challenge-sans-date-limite-", "constat des primes : date limite de paiement absente"],
  ["challenge-prime-refusee:", "constat des primes : prime refusée par la base"],
  ["challenge-constat-technique-", "constat des primes : panne technique"],
  ["challenge-produits-illisibles-", "constat des primes : produits illisibles"],
  ["challenge-prime-non-recomptee-", "constat des primes : prime non recomptée"],
  ["challenge-publication-programmee-", "publication programmée"],
  // Jamais « plafond » : la suite de l'envoi part au passage suivant, rien n'est en erreur.
  ["challenge-annonce-terminee-", "annonce par e-mail"],
  ["challenge-annonce-expiree-", "annonce par e-mail"],
  ["challenge-annonce-niveaux-", "annonce par e-mail"],
  ["challenge-annonce-texte-refuse-", "annonce par e-mail"],
  ["challenge-annonce-illisibles-", "annonce par e-mail"],
];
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
  /** Vrai aussi quand aucun passage n'est connu : on ne peut pas prouver qu'il tourne. */
  passageEnRetard: boolean;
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
    where: {
      createdAt: { gte: depuis },
      OR: [PREFIXE_ALERTE_ETAPE, ...ALERTES_DU_CONSTAT.map(([p]) => p)].map((p) => ({
        jobId: { startsWith: p },
      })),
    },
    select: { jobId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const parEtape = new Map<string, string[]>();
  for (const { jobId, createdAt } of lignes) {
    const constat = ALERTES_DU_CONSTAT.find(([p]) => jobId?.startsWith(p));
    const m = /^(.+)-(\d{4}-\d{2}-\d{2})$/.exec(jobId?.slice(PREFIXE_ALERTE_ETAPE.length) ?? "");
    const etape = constat?.[1] ?? m?.[1];
    if (!etape) continue;
    const jour = constat ? jourParis(createdAt) : m![2]!;
    const jours = parEtape.get(etape) ?? [];
    if (!jours.includes(jour)) jours.push(jour);
    parEtape.set(etape, jours);
  }
  return [...parEtape].map(([etape, jours]) => ({ etape, jours }));
}

function conditionAvenant(reglages: readonly LigneVariable[]): Condition {
  const base = { cle: "avenant" as const, libelle: "Avenant qui prévoit les primes" };
  if (!contratCouvreLesPrimes(VERSION_AVENANT))
    return {
      ...base,
      etat: "manque",
      detail: "L'outil ne reconnaît encore aucune version du contrat qui prévoit les primes.",
    };
  // Réglage qui permet de proposer et de signer l'avenant, cherché parmi les lignes du registre
  // (aucune variable d'environnement lue ici). Inconnu du registre : éteint.
  return reglages.some((v) => v.nom === "APPORTEURS_CONTRAT_2_13" && v.actif)
    ? {
        ...base,
        etat: "ok",
        detail: "L'avenant peut être proposé et signé. Cet écran ne dit pas qui l'a accepté.",
      }
    : { ...base, etat: "manque", detail: "L'avenant ne peut pas encore être proposé ni signé." };
}

async function conditionPrixMinimum(): Promise<Condition> {
  const base = { cle: "prix_minimum" as const, libelle: "Prix minimum d'une Journée" };
  // Le calcul des primes ne lit QUE le réglage du serveur : celui de la console ne suffit pas.
  const serveur = prixMinimumJourneeCents();
  if (serveur === null)
    return { ...base, etat: "manque", detail: "Aucun prix minimum n'est réglé sur le serveur." };
  const r = await essayer(lireReglagesChallenges);
  if (!r.ok) return { ...base, etat: "inconnu", detail: "Les réglages ne se lisent pas." };
  return r.v.prix_net_minimum_cents.valeur === serveur
    ? {
        ...base,
        etat: "ok",
        detail: "Réglé sur le site. Le réglage propre au worker ne se voit pas d'ici.",
      }
    : {
        ...base,
        etat: "manque",
        detail: "Le prix minimum de la console n'est pas celui du serveur.",
      };
}

/** Table ou colonne absente. Toute autre erreur est une panne : rien n'est prouvé. */
const schemaIncomplet = (e: unknown): boolean =>
  ["P2021", "P2022"].includes(String((e as { code?: unknown } | null)?.code));

async function conditionBase(): Promise<Condition> {
  const base = { cle: "base" as const, libelle: "Tables des challenges en place" };
  try {
    // Sans `select` : chaque colonne que ce code connaît est demandée à la base.
    await Promise.all([
      prisma.challengeApporteur.findFirst(),
      prisma.challengePalier.findFirst(),
      prisma.challengePrime.findFirst(),
      prisma.challengePrimeVersement.findFirst(),
      prisma.challengeReglage.findFirst(),
      prisma.challengeHistorique.findFirst(),
    ]);
    return { ...base, etat: "ok", detail: "Toutes les colonnes attendues par le site se lisent." };
  } catch (e) {
    return schemaIncomplet(e)
      ? { ...base, etat: "manque", detail: "Il manque une table ou une colonne des challenges." }
      : { ...base, etat: "inconnu", detail: "La base ne répond pas." };
  }
}

async function conditionWorker(): Promise<Condition> {
  const base = { cle: "worker" as const, libelle: "Worker à la même version que le site" };
  const r = await essayer(() => chargerInterrupteurs());
  if (r.ok && r.v.worker.connu)
    return {
      ...base,
      etat: "ok",
      detail: "À son dernier démarrage. Ses réglages et son activité ne se voient pas d'ici.",
    };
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
    // Un challenge arrêté en cours de route se constate encore ; un brouillon écarté, jamais.
    const challenges = await prisma.challengeApporteur.findMany({
      where: {
        OR: [
          { statut: { in: ["brouillon", "publie"] } },
          { statut: "archive", publieAt: { not: null } },
        ],
      },
    });
    const paliers = await lirePaliers(challenges);
    // Comme le constat : plusieurs niveaux publiés doivent être ceux de l'empreinte de la publication.
    const jour = (d: Date) => d.toISOString().slice(0, 10);
    const change = (c: (typeof challenges)[number]): boolean => {
      const lus = paliers.get(c.id) ?? [];
      return (
        c.publieAt !== null &&
        (c.version !== null || c.niveau !== null || lus.length > 1) &&
        !verifierEmpreinteChallenge(
          {
            titre: c.titre,
            debutLe: jour(c.debutLe),
            finLe: jour(c.finLe),
            paiementJusquAu: c.paiementJusquAu ? jour(c.paiementJusquAu) : null,
            produit: c.produit as "journee-ia",
            critere: c.critere as "facturees_dans_la_periode",
            seuil: c.seuil,
            primeHtCents: c.primeHtCents,
            reglement: c.reglement,
            affiche: afficheDepuisBase(c.affiche),
            produitsEligibles: c.produitsEligibles,
            reglementSha256: c.reglementSha256,
            reserveApresId: c.reserveApresId,
          },
          lus,
        )
      );
    };
    const avec = new Set(
      (
        await prisma.challengePalier.findMany({
          where: { challengeId: { in: challenges.map((c) => c.id) } },
          select: { challengeId: true },
        })
      ).map((p) => p.challengeId),
    );
    // Ni niveau, ni version, ni ligne : challenge d'avant les niveaux, complété au constat.
    return challenges
      .filter((c) => avec.has(c.id) || c.niveau !== null || c.version !== null)
      .filter((c) => paliers.get(c.id) == null || change(c))
      .map((c) => c.titre);
  });
  if (!r.ok) return { ...base, etat: "inconnu", detail: "Les niveaux ne se lisent pas." };
  return r.v.length === 0
    ? { ...base, etat: "ok", detail: "Aucun niveau illisible." }
    : {
        ...base,
        etat: "manque",
        detail: `Niveaux illisibles ou changés depuis la publication (aucune prime créée) : ${r.v.join(" ; ")}.`,
      };
}

export async function lireEtatProgramme(maintenant: Date = new Date()): Promise<EtatProgramme> {
  const reglages = lireVariables();
  const [dernierPassage, etapes, prix, base, worker, niveaux] = await Promise.all([
    lireDernierPassage("reseau-quotidien"),
    essayer(() => lireEtapesEnErreur(maintenant)),
    conditionPrixMinimum(),
    conditionBase(),
    conditionWorker(),
    conditionNiveaux(),
  ]);
  return {
    reglages: reglages.filter((v) => v.nom.startsWith("APPORTEUR_CHALLENGES_")),
    dernierPassage,
    passageEnRetard: enRetard(dernierPassage, "reseau-quotidien", maintenant),
    etapesEnErreur: etapes.ok ? etapes.v : null,
    conditions: [conditionAvenant(reglages), prix, base, worker, niveaux],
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
