/**
 * Challenges d'apporteurs — les PALIERS (« niveaux en tout ») d'un challenge (lot 5-B2).
 * Module sans `server-only` : atteint par le WORKER.
 *
 * Le montant d'un palier est un TOTAL, jamais une somme : le palier le plus haut atteint paie son
 * montant. Un challenge dont les paliers ne se lisent pas ne crée aucune prime.
 * Tout ceci ne sert que si `APPORTEUR_CHALLENGES_PALIERS_ENABLED` est allumé.
 */
import { prisma } from "@/lib/prisma";

import type { PrimeComprise } from "./challenge-prime-comprise";

import { jourParisDe } from "./challenge-regles";
import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

/** Énumération unique des niveaux d'un challenge (les mêmes valeurs que la contrainte en base). */
export const NIVEAUX_CHALLENGE = [
  "mensuel",
  "temps_fort",
  "demarrage",
  "annuel",
  "cooptation",
  "entrants_decembre",
] as const;
export type NiveauChallenge = (typeof NIVEAUX_CHALLENGE)[number];

/**
 * Les niveaux que le calcul sait compter comme leur règlement le promet. Chaque lot ajoute le sien :
 * `annuel` (5-E4, publié seulement réglage des niveaux allumé), `demarrage` (5-B6 et 5-E2, période de chacun),
 * `cooptation` (5-F3, Journées de la personne présentée).
 */
const NIVEAUX_PUBLIABLES: ReadonlySet<string> = new Set([
  "mensuel",
  "temps_fort",
  "annuel",
  "demarrage",
  "cooptation",
]);

/** Le calcul de « Premiers pas » et celui des présentations sont chacun derrière un réglage. */
export function niveauPubliable(niveau: NiveauChallenge): boolean {
  if (niveau === "demarrage") return challengesPaliersActifs();
  if (niveau === "cooptation") return challengesPaliersActifs() && challengesCooptationActifs();
  return NIVEAUX_PUBLIABLES.has(niveau);
}

/** Seule lecture du niveau : un challenge d'avant les niveaux (nul) est mensuel. */
export function niveauDe(c: { niveau?: string | null }): NiveauChallenge {
  return (c.niveau ?? "mensuel") as NiveauChallenge;
}

export interface Palier {
  /** 1 = le plus bas (colonne `rang` de la base). */
  marche: number;
  seuil: number;
  /** Montant TOTAL de ce palier, en centimes HT. */
  montantHtCents: number;
}

/**
 * Les paliers rangés par rang, ou `null` s'ils ne se lisent pas : vides, marche en double ou MANQUANTE
 * (1, 2, 3… sans trou), ou seuil ou montant qui ne monte pas strictement avec le rang.
 */
export function paliersLisibles(paliers: readonly Palier[]): readonly Palier[] | null {
  if (paliers.length === 0) return null;
  const tries = [...paliers].sort((a, b) => a.marche - b.marche);
  for (const [i, p] of tries.entries()) {
    if (![p.marche, p.seuil, p.montantHtCents].every((n) => Number.isInteger(n) && n > 0))
      return null;
    if (p.marche !== i + 1) return null;
    const avant = tries[i - 1];
    if (avant && (p.seuil <= avant.seuil || p.montantHtCents <= avant.montantHtCents)) return null;
  }
  return tries;
}

/** Le palier le plus haut atteint avec `n` Journées ; `null` sous le premier. */
export function palierAtteint(paliers: readonly Palier[], n: number): Palier | null {
  return paliers.filter((p) => n >= p.seuil).at(-1) ?? null;
}

/**
 * Les rangs des niveaux visés : les seuils cités doivent être des niveaux publiés, et TOUS les niveaux à
 * partir du premier doivent être cités. Sinon `null` (la lecture est douteuse).
 */
export function rangsVisesPar(
  seuilsVises: readonly number[],
  publies: ReadonlyArray<Pick<Palier, "marche" | "seuil">>,
): number[] | null {
  if (!seuilsVises.every((s) => publies.some((p) => p.seuil === s))) return null;
  const premier = Math.min(...seuilsVises);
  const vises = publies.filter((p) => p.seuil >= premier);
  return vises.every((p) => seuilsVises.includes(p.seuil)) ? vises.map((p) => p.marche) : null;
}

/**
 * Les niveaux d'UNE personne quand certains comprennent la prime d'un challenge du mois. `pourGarder` : ce
 * à quoi un versement déjà fait se compare ; `pourVerser` : ce qui peut se créer aujourd'hui. Les rangs
 * sont conservés, donc la liste peut avoir un trou : ne pas la repasser à `paliersLisibles`.
 * `publies` : les niveaux publiés, déjà lus et vérifiés. `niveauxSurs` : lecture illisible, les seuls niveaux
 * encore versés (aucun rang visé) ; `null` ou vide : rien de plus que ce qui est déjà validé.
 */
export function niveauxDeLaPersonne(
  publies: readonly Palier[],
  comprise: PrimeComprise,
  niveauxSurs: readonly Palier[] | null,
): { pourVerser: readonly Palier[]; pourGarder: readonly Palier[] } {
  if (comprise.etat === "sans_objet") return { pourVerser: publies, pourGarder: publies };
  if (comprise.etat === "illisible") return { pourVerser: niveauxSurs ?? [], pourGarder: publies };
  const vises = new Set(comprise.rangsVises);
  const gardes: Palier[] = [];
  for (const p of [...publies].sort((a, b) => a.marche - b.marche)) {
    if (!vises.has(p.marche)) {
      gardes.push(p);
      continue;
    }
    const montantHtCents = p.montantHtCents - comprise.primeHtCents;
    // Un niveau qui n'ajoute rien au niveau gardé juste avant n'existe pas pour cette personne.
    if (montantHtCents > (gardes.at(-1)?.montantHtCents ?? 0))
      gardes.push({ ...p, montantHtCents });
  }
  return {
    pourVerser: comprise.attente ? gardes.filter((p) => !vises.has(p.marche)) : gardes,
    pourGarder: gardes,
  };
}

type PreuveDatee = { jourFacture: string; journees: number };

/** Le jour où le seuil est franchi (preuves rangées par date de facture, comme le compte). */
export function jourAtteint(preuves: readonly PreuveDatee[], seuil: number): string | null {
  let n = 0;
  for (const p of preuves) {
    n += p.journees;
    if (n >= seuil) return p.jourFacture;
  }
  return null;
}

/** Le palier dû pour ce compte, et le jour où il a été franchi ; `null` sous le premier palier. */
export function palierDu(
  paliers: readonly Palier[],
  compte: { nbJournees: number; preuves: readonly PreuveDatee[] },
): { palier: Palier; atteintLe: string } | null {
  const palier = palierAtteint(paliers, compte.nbJournees);
  if (!palier) return null;
  const atteintLe = jourAtteint(compte.preuves, palier.seuil);
  return atteintLe === null ? null : { palier, atteintLe };
}

/** Les deux dates d'un contrat qui disent s'il courait un jour donné. */
export interface DatesContrat {
  signeParSocieteAt: Date | null;
  resilieAt: Date | null;
}

const finiLe = (c: DatesContrat, le: string): boolean =>
  c.resilieAt !== null && jourParisDe(c.resilieAt) <= le;

/**
 * Le contrat est conclu (contresigné) au plus tard ce jour, et pas résilié au plus tard ce même jour.
 * Jours de Paris « AAAA-MM-JJ ». La même règle sert au constat et à la validation.
 */
export function contratCourait(contrat: DatesContrat | undefined, le: string): boolean {
  if (!contrat?.signeParSocieteAt || jourParisDe(contrat.signeParSocieteAt) > le) return false;
  return !finiLe(contrat, le);
}

/** Les paliers franchis pendant que le contrat courait, du plus bas au plus haut. */
export function paliersCouverts(
  paliers: readonly Palier[],
  preuves: readonly PreuveDatee[],
  contrat: DatesContrat | undefined,
): Array<{ palier: Palier; atteintLe: string }> {
  return paliers.flatMap((palier) => {
    const atteintLe = jourAtteint(preuves, palier.seuil);
    return atteintLe !== null && contratCourait(contrat, atteintLe) ? [{ palier, atteintLe }] : [];
  });
}

/**
 * Les Journées qui peuvent servir à un versement : vérifiées, et facturées avant la fin du
 * contrat. Un palier se verse dès qu'elles suffisent à l'atteindre : les autres ne le retardent pas,
 * même au sein d'une seule commande (`pretes` : combien de Journées de cette preuve sont vérifiées).
 */
export function journeesPretes<P extends PreuveDatee>(
  preuves: readonly P[],
  contrat: DatesContrat,
  pretes: (p: P, i: number) => number,
): number {
  return preuves.reduce(
    (n, p, i) => (finiLe(contrat, p.jourFacture) ? n : n + Math.min(p.journees, pretes(p, i))),
    0,
  );
}

export interface ChallengeAPaliers {
  id: string;
  /** Version du règlement ; nul = première, et challenge d'avant les paliers. */
  version: number | null;
  /** Nul = challenge d'avant les niveaux. */
  niveau: string | null;
  seuil: number;
  primeHtCents: number;
}

/**
 * Rattrapage : un challenge d'avant les paliers (aucune ligne de palier) reçoit UN palier, égal à son
 * seuil et à sa prime publiés. Rejouable sans doublon (l'unicité de la base fait le tri). Un challenge qui
 * porte un niveau ou une version est d'APRÈS les paliers : s'il n'en a aucun, il lui en manque, on n'invente rien.
 */
export async function rattraperPaliers(challenges: readonly ChallengeAPaliers[]): Promise<number> {
  if (challenges.length === 0) return 0;
  const avec = await prisma.challengePalier.findMany({
    where: { challengeId: { in: challenges.map((c) => c.id) } },
    select: { challengeId: true },
  });
  const deja = new Set(avec.map((p) => p.challengeId));
  const sans = challenges.filter((c) => !deja.has(c.id) && c.version === null && c.niveau === null);
  if (sans.length === 0) return 0;
  const r = await prisma.challengePalier.createMany({
    data: sans.map((c) => ({
      challengeId: c.id,
      versionReglement: 1,
      rang: 1,
      seuilJournees: c.seuil,
      montantHtCents: c.primeHtCents,
      libelle: "Palier 1",
    })),
    skipDuplicates: true,
  });
  return r.count;
}

/**
 * Les paliers de la version en cours de chaque challenge ; `null` quand ils ne se lisent pas, ou quand la
 * première marche n'est pas le seuil et la prime du challenge (ce que l'empreinte et la validation lisent).
 */
export async function lirePaliers(
  challenges: ReadonlyArray<ChallengeAPaliers>,
  client: Pick<typeof prisma, "challengePalier"> = prisma,
): Promise<Map<string, readonly Palier[] | null>> {
  if (challenges.length === 0) return new Map();
  const lignes = await client.challengePalier.findMany({
    where: { challengeId: { in: challenges.map((c) => c.id) } },
    select: {
      challengeId: true,
      versionReglement: true,
      rang: true,
      seuilJournees: true,
      montantHtCents: true,
    },
  });
  return new Map(
    challenges.map((c) => {
      const lus = paliersLisibles(
        lignes
          .filter((l) => l.challengeId === c.id && l.versionReglement === (c.version ?? 1))
          .map((l) => ({
            marche: l.rang,
            seuil: l.seuilJournees,
            montantHtCents: l.montantHtCents,
          })),
      );
      const accord = lus?.[0]?.seuil === c.seuil && lus[0].montantHtCents === c.primeHtCents;
      return [c.id, accord ? lus : null] as const;
    }),
  );
}

/** Les paliers d'UNE version du règlement (celle qui fonde une prime), même si le challenge a changé de version depuis. */
export async function lirePaliersDeLaVersion(
  challengeId: string,
  version: number,
): Promise<readonly Palier[] | null> {
  const lignes = await prisma.challengePalier.findMany({
    where: { challengeId },
    select: { versionReglement: true, rang: true, seuilJournees: true, montantHtCents: true },
  });
  return paliersLisibles(
    lignes
      .filter((l) => l.versionReglement === version)
      .map((l) => ({
        marche: l.rang,
        seuil: l.seuilJournees,
        montantHtCents: l.montantHtCents,
      })),
  );
}
