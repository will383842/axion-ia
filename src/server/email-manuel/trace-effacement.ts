/**
 * Trace durable d'un effacement (`empreintes_interdites`), lue par le seul bouton « Écrire un
 * e-mail ». Des empreintes, jamais une adresse. Aucune écriture dans `email_oppositions`, aucune
 * suppression de ligne. N'importe que la base, la lecture de la personne et
 * la règle « sans retour » des apporteurs : le worker l'importe.
 *
 * Ordre pour un geste : `preparerTrace` AVANT toute destruction (les liens se lisent encore), puis
 * `ecrireTrace` dans la même transaction que l'effacement, ou avant lui s'il n'en a pas. Table
 * absente : les deux LÈVENT, l'effacement reste à faire.
 */

import type { Prisma } from "../../../prisma/generated/client";
import { oppositionSansRetourActive } from "@/features/apporteurs-reseau/changement-email-blocages";
import { prisma } from "@/lib/prisma";
import { empreinteFiche } from "@/lib/security/empreinte-fiche";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { suivrePersonnes, type PersonneSuivie, type PersonneVisee } from "./personne";
import { suppressionDemandee } from "./suppression-stagiaire";

export type NatureTrace = "effacement" | "opposition";
/** `toujours` : une personne a demandé. `si_interdite` : ménage, qui ne lève aucun blocage. */
export type RegleTrace = "toujours" | "si_interdite";

export interface DepartTrace {
  readonly adresses?: ReadonlyArray<string | null | undefined>;
  readonly contactId?: string | null;
  readonly fiches?: ReadonlyArray<{ readonly entiteType: string; readonly entiteId: string }>;
}

export interface DemandeTrace {
  readonly depart: DepartTrace;
  readonly regle: RegleTrace;
  /** Code fixe du geste. */
  readonly origine: string;
  /** Identifiant de la ligne effacée ; à défaut, l'empreinte de départ. */
  readonly cibleId: string;
  /** Suivi impossible : LEVER au lieu d'une trace incomplète (le geste peut attendre). */
  readonly sansSuivi?: "refuser";
}

export interface LigneTrace {
  readonly empreinte: string;
  readonly nature: NatureTrace;
  readonly origine: string;
  readonly cibleId: string;
  readonly complete: boolean;
}

const connues = (adresses: DepartTrace["adresses"]): string[] =>
  (adresses ?? []).filter((a): a is string => !!a && a.trim() !== "");

function visee(d: DepartTrace): PersonneVisee {
  const adresses = connues(d.adresses);
  return {
    empreintes: adresses.flatMap((a) => hashEmailForLookup(a) ?? []),
    contactId: d.contactId ?? null,
    adresses,
    ...(d.fiches ? { fiches: d.fiches } : {}),
  };
}

/** Les empreintes d'une personne : ses adresses, ses fiches et ses contacts. */
function empreintesDe(
  p: Pick<PersonneSuivie, "empreintes"> & { fiches: string[]; contacts: string[] },
): string[] {
  return [
    ...new Set([
      ...p.empreintes,
      ...p.fiches.map((f) => {
        const i = f.indexOf(":");
        return empreinteFiche(f.slice(0, i), f.slice(i + 1));
      }),
      ...p.contacts.map((id) => empreinteFiche("ClientContact", id)),
    ]),
  ];
}

/** Ce qui interdit DÉJÀ d'écrire à cette personne ; `null` sinon. Lecture impossible : LÈVE. */
async function dejaInterdite(p: PersonneSuivie): Promise<NatureTrace | null> {
  const apporteurs = p.fiches
    .filter((f) => f.startsWith("ApporteurReseau:"))
    .map((f) => f.slice("ApporteurReseau:".length));
  const [oppositions, traces, demande, reseau, sansRetour] = await Promise.all([
    prisma.emailOpposition.findMany({
      where: { emailHash: { in: p.empreintes } },
      select: { effacementDemandeLe: true },
    }),
    prisma.empreinteInterdite.findMany({
      where: { empreinte: { in: empreintesDe(p) }, leveeLe: null },
      select: { nature: true },
    }),
    suppressionDemandee(p.stagiaires),
    apporteurs.length === 0
      ? null
      : prisma.apporteurReseauOpposition.findFirst({
          where: { apporteurId: { in: apporteurs } },
          select: { apporteurId: true },
        }),
    // La même règle qu'à la composition et au départ : un ménage ne doit pas la perdre.
    Promise.all(apporteurs.map((id) => oppositionSansRetourActive(id))),
  ]);
  if (
    p.ficheVidee ||
    demande ||
    oppositions.some((o) => o.effacementDemandeLe !== null) ||
    traces.some((t) => t.nature !== "opposition")
  ) {
    return "effacement";
  }
  return oppositions.length > 0 || traces.length > 0 || reseau !== null || sansRetour.includes(true)
    ? "opposition"
    : null;
}

/** `null` : le suivi est impossible (borne, ligne illisible, lecture en échec). */
async function suivreSansEchec(
  departs: ReadonlyArray<DepartTrace>,
): Promise<PersonneSuivie[] | null> {
  try {
    return await suivrePersonnes(departs.map(visee));
  } catch (err) {
    console.error(
      "[trace-effacement] suivi de la personne impossible :",
      err instanceof Error ? err.name : "erreur",
    );
    return null;
  }
}

async function lignesDe(d: DemandeTrace, p: PersonneSuivie | null): Promise<LigneTrace[]> {
  const { origine, cibleId, regle } = d;
  if (p === null) {
    if (d.sansSuivi === "refuser") throw new Error("suivi de la personne impossible");
    // Trace minimale et incomplète : l'effacement n'est pas refusé, les envois sont arrêtés.
    console.error("[trace-effacement] trace incomplète : tous les envois du bouton sont arrêtés");
    const directes = empreintesDe({
      empreintes: visee(d.depart).empreintes as string[],
      fiches: (d.depart.fiches ?? [])
        .filter((f) => f.entiteType !== "Client")
        .map((f) => `${f.entiteType}:${f.entiteId}`),
      contacts: d.depart.contactId ? [d.depart.contactId] : [],
    });
    return (directes.length > 0 ? directes : [empreinteFiche(origine, cibleId)]).map(
      (empreinte) => ({ empreinte, nature: "effacement", origine, cibleId, complete: false }),
    );
  }
  const nature = regle === "toujours" ? "effacement" : await dejaInterdite(p);
  if (nature === null) return [];
  return empreintesDe(p).map((empreinte) => ({
    empreinte,
    nature,
    origine,
    cibleId,
    complete: true,
  }));
}

/**
 * Les lignes à écrire pour plusieurs gestes, avec UNE lecture groupée. À appeler AVANT l'effacement
 * et hors transaction. La table est lue d'abord : absente, on lève avant d'avoir rien détruit.
 */
export async function preparerTraces(
  demandes: ReadonlyArray<DemandeTrace>,
): Promise<LigneTrace[][]> {
  await prisma.empreinteInterdite.findFirst({ select: { id: true } });
  if (demandes.length === 0) return [];
  const personnes = await suivreSansEchec(demandes.map((d) => d.depart));
  const seules: (PersonneSuivie | null)[] = [];
  if (personnes === null) {
    // Une borne atteinte à plusieurs ne dit rien d'une personne seule : on reprend une à une.
    for (const d of demandes) {
      seules.push(
        demandes.length === 1 ? null : ((await suivreSansEchec([d.depart]))?.[0] ?? null),
      );
    }
  }
  const resultat: LigneTrace[][] = [];
  for (const [i, d] of demandes.entries()) {
    resultat.push(await lignesDe(d, personnes ? personnes[i]! : seules[i]!));
  }
  return resultat;
}

export async function preparerTrace(
  depart: DepartTrace,
  options: Omit<DemandeTrace, "depart">,
): Promise<LigneTrace[]> {
  return (await preparerTraces([{ depart, ...options }]))[0]!;
}

/** La trace d'une adresse remplacée ou retirée n'a pas pu être posée : l'adresse reste. */
export class ErreurTraceAdresse extends Error {
  constructor() {
    super(
      "L'adresse e-mail n'a pas été modifiée : la trace de l'ancienne n'a pas pu être posée. Aucune modification enregistrée. Réessayez ; si le refus persiste, signalez-le.",
    );
    this.name = "ErreurTraceAdresse";
  }
}

/**
 * Une adresse va être remplacée ou retirée d'une fiche qui reste. La personne déjà opposée (ou
 * effacée) garde sa trace ; les autres n'en ont aucune. À appeler AVANT l'écriture, puis écrire
 * dans la même transaction. Ce n'est pas un droit à délai : impossible à tracer, on refuse.
 */
export async function preparerTraceRemplacement(
  depart: DepartTrace,
  origine: string,
  cibleId: string,
): Promise<LigneTrace[]> {
  try {
    return await preparerTrace(depart, {
      regle: "si_interdite",
      origine,
      cibleId,
      sansSuivi: "refuser",
    });
  } catch (err) {
    console.error(
      "[trace-effacement] adresse non modifiée, trace impossible :",
      err instanceof Error ? err.name : "erreur",
    );
    throw new ErreurTraceAdresse();
  }
}

/** Un geste relancé qui aboutit répare ses lignes incomplètes, levées ou non. */
function reparations(
  db: Pick<Prisma.TransactionClient, "empreinteInterdite">,
  lignes: ReadonlyArray<LigneTrace>,
) {
  const entieres = lignes.filter((l) => l.complete);
  return [...new Set(entieres.map((l) => l.nature))].map((nature) => {
    // Par geste, pas par empreinte : la trace minimale peut en porter une que le suivi ne rend pas.
    const gestes = new Map(
      entieres
        .filter((l) => l.nature === nature)
        .map(({ origine, cibleId }) => [`${origine}\n${cibleId}`, { origine, cibleId }]),
    );
    return db.empreinteInterdite.updateMany({
      where: { complete: false, OR: [...gestes.values()] },
      data: { complete: true, nature },
    });
  });
}

/**
 * Les écritures, à passer à `$transaction([...])` avec l'effacement. Rejouables : pas de doublon.
 * Un nouveau geste sur une trace levée la repose (la levée valait pour l'ancienne demande).
 */
export function operationsTrace(
  db: Pick<Prisma.TransactionClient, "empreinteInterdite">,
  lignes: ReadonlyArray<LigneTrace>,
) {
  if (lignes.length === 0) return [];
  return [
    db.empreinteInterdite.createMany({ data: [...lignes], skipDuplicates: true }),
    db.empreinteInterdite.updateMany({
      where: {
        leveeLe: { not: null },
        OR: lignes.map(({ empreinte, origine, cibleId }) => ({ empreinte, origine, cibleId })),
      },
      data: { leveeLe: null, creeLe: new Date() },
    }),
    ...reparations(db, lignes),
  ];
}

export async function ecrireTrace(
  db: Pick<Prisma.TransactionClient, "empreinteInterdite">,
  lignes: ReadonlyArray<LigneTrace>,
): Promise<void> {
  for (const operation of operationsTrace(db, lignes)) await operation;
}

/**
 * Ce que les traces disent de la personne. `inconnu` : nature non reconnue, ou UNE trace incomplète
 * non levée, quelle qu'elle soit (tout envoi est refusé). Lecture impossible : LÈVE.
 */
export async function lireTrace(
  p: PersonneSuivie,
): Promise<"effacement" | "opposition" | "inconnu" | null> {
  const lignes = await prisma.empreinteInterdite.findMany({
    where: { leveeLe: null, OR: [{ empreinte: { in: empreintesDe(p) } }, { complete: false }] },
    distinct: ["nature", "complete"],
    select: { nature: true, complete: true },
  });
  if (lignes.some((l) => !l.complete)) {
    console.error("[email-manuel] envois bloqués : une trace d'effacement est incomplète");
    return "inconnu";
  }
  if (lignes.some((l) => l.nature !== "effacement" && l.nature !== "opposition")) return "inconnu";
  if (lignes.some((l) => l.nature === "effacement")) return "effacement";
  return lignes.length > 0 ? "opposition" : null;
}
