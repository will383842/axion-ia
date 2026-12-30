// « Compléter une entreprise » : seul module qui propose, lit et décide un complément.
// La valeur est chiffrée ; elle n'entre ni dans les journaux ni dans les erreurs.
// Aucun envoi d'ici : un complément validé attend en base.

import "server-only";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { completerActif } from "../interrupteur-completer";
import {
  estRange,
  lireSansFiche,
  normaliserComplement,
  siretDuComplement,
  TYPES_COMPLEMENT,
  type TypeComplement,
} from "./regles";

export type ResultatComplement = { ok: true } | { ok: false; message: string };

export interface ComplementATraiter {
  id: string;
  entreprise: string;
  siren: string;
  /** Qui propose : prénom et nom, vide si illisible. */
  apporteur?: string;
  type: TypeComplement;
  valeur: string;
  proposeLe: Date;
}

export interface ComplementsATraiter {
  lignes: ComplementATraiter[];
  /** En attente mais impossibles à afficher (présentation, type ou valeur) : seul le refus reste. */
  illisibles: string[];
}

export const LIMITE_COMPLEMENTS = 50;
/** Propositions d'un même apporteur sur 24 heures glissantes, tranchées ou non. */
export const PLAFOND_COMPLEMENTS_PAR_JOUR = 10;
/** Présentations sur lesquelles un complément peut être proposé puis validé. */
const STATUTS_OUVERTS = ["reservee", "confirmee"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INDISPONIBLE: ResultatComplement = { ok: false, message: "Indisponible pour le moment." };
const PLAFOND_ATTEINT: ResultatComplement = {
  ok: false,
  message: "Vous avez atteint le nombre de propositions du jour. Revenez demain.",
};
const DEJA_TRAITE: ResultatComplement = { ok: false, message: "Déjà traité." };

const codeDe = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;
/** Table ou colonne pas encore migrée (fenêtre app/worker). */
const absente = (e: unknown): boolean => codeDe(e) === "P2021" || codeDe(e) === "P2022";

/** Marque posée par une demande d'effacement (`ERASED_PLACEHOLDER` de `rgpd-erase.ts`). */
const EFFACE = "[erased-rgpd-art17]";

/** Une valeur abîmée ne doit pas empêcher de lire les autres. */
function dechiffrer(v: string | null): string | null {
  try {
    return decryptPii(v);
  } catch {
    return null;
  }
}

const apporteurSousContrat = (id: string) =>
  prisma.apporteurReseau.findFirst({
    where: {
      id,
      statut: "signe",
      signeParSocieteAt: { not: null },
      resilieAt: null,
      effaceLe: null,
    },
    select: { id: true },
  });

/** Présentation ouverte, à CET apporteur, lui-même sous contrat actif ; personne présentée non effacée. */
async function presentationOuverte(presentationId: string, apporteurId: string): Promise<boolean> {
  const [apporteur, presentation] = await Promise.all([
    apporteurSousContrat(apporteurId),
    prisma.presentationEntreprise.findFirst({
      where: {
        id: presentationId,
        apporteurId,
        statut: { in: [...STATUTS_OUVERTS] },
        personneNom: { not: EFFACE },
      },
      select: { id: true },
    }),
  ]);
  return apporteur !== null && presentation !== null;
}

/** La ville est une commune du référentiel public (`communes_geo`), sinon un nom de personne passerait. */
async function communeConnue(ville: string): Promise<boolean> {
  const nom = ville.replace(/ cedex(?: \d{1,2})?$/i, "");
  const c = await prisma.communeGeo.findFirst({
    where: { nom: { equals: nom, mode: "insensitive" } },
    select: { codeInsee: true },
  });
  return c !== null;
}

/** `apporteurId` vient de la session de l'apporteur, jamais du formulaire. */
export async function proposerComplement(entree: {
  apporteurId: string;
  presentationId: string;
  type: string;
  valeur: string;
}): Promise<ResultatComplement> {
  const { apporteurId, presentationId } = entree;
  if (!completerActif() || !UUID.test(apporteurId) || !UUID.test(presentationId))
    return INDISPONIBLE;
  const c = normaliserComplement(entree.type, entree.valeur);
  if (!c.ok) return c;
  if (!(await presentationOuverte(presentationId, apporteurId))) return INDISPONIBLE;
  if (c.type === "ville" && !(await communeConnue(c.valeur))) {
    // Référentiel vide : ce n'est pas la saisie de l'apporteur qui est en cause.
    const rempli = await prisma.communeGeo.findFirst({ select: { codeInsee: true } });
    return {
      ok: false,
      message: rempli
        ? "Commune inconnue : écrivez son nom complet, avec les accents."
        : "La liste des communes n'est pas disponible : la ville ne peut pas être proposée.",
    };
  }
  try {
    return await prisma.$transaction(async (tx) => {
      // Verrou : un effacement attend la fin de cette écriture, puis vide la valeur ; ou il est déjà passé.
      const [p] = await tx.$queryRaw<Array<{ personne_nom: string }>>`
        SELECT personne_nom FROM presentations_entreprise WHERE id = ${presentationId}::uuid FOR SHARE`;
      if (!p || p.personne_nom === EFFACE) return INDISPONIBLE;
      // Verrou par apporteur : deux envois simultanés ne passent pas le plafond ensemble.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`complement:${apporteurId}`}))`;
      // Double clic : la même valeur attend déjà, l'envoi a réussi.
      const attente = await tx.presentationComplement.findFirst({
        where: { presentationId, apporteurId, type: c.type, statut: "propose" },
        select: { valeur: true },
      });
      if (attente && dechiffrer(attente.valeur) === c.valeur) return { ok: true } as const;
      const depuis = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const deja = await tx.presentationComplement.count({
        where: { apporteurId, proposeLe: { gte: depuis } },
      });
      if (deja >= PLAFOND_COMPLEMENTS_PAR_JOUR) return PLAFOND_ATTEINT;
      await tx.presentationComplement.create({
        data: { presentationId, apporteurId, type: c.type, valeur: encryptPii(c.valeur) },
      });
      return { ok: true } as const;
    });
  } catch (e) {
    // Index unique partiel : une seule proposition en attente par entreprise et par type.
    if (codeDe(e) === "P2002") return { ok: false, message: "Déjà proposé." };
    if (absente(e)) return INDISPONIBLE;
    throw e;
  }
}

export interface MonComplement {
  type: TypeComplement;
  /** « transmis » : le CRM l'a rangé dans une fiche ; « entreprise inconnue » ne compte pas. */
  etat: "en_verification" | "valide_non_transmis" | "transmis" | "non_retenu";
}

/**
 * Pour l'espace : les entreprises de CET apporteur qu'il peut compléter, avec ses propres propositions
 * (la dernière par type, sans la valeur). `null` : fonction éteinte ou table absente, rien à montrer.
 */
export async function lireMesComplements(
  apporteurId: string,
): Promise<ReadonlyMap<string, MonComplement[]> | null> {
  if (!completerActif() || !UUID.test(apporteurId)) return null;
  try {
    if (!(await apporteurSousContrat(apporteurId))) return null;
    const ouvertes = await prisma.presentationEntreprise.findMany({
      where: { apporteurId, statut: { in: [...STATUTS_OUVERTS] }, personneNom: { not: EFFACE } },
      select: { id: true },
    });
    const parPresentation = new Map<string, MonComplement[]>(ouvertes.map((p) => [p.id, []]));
    if (ouvertes.length === 0) return parPresentation;
    const lignes = await prisma.presentationComplement.findMany({
      where: { apporteurId, presentationId: { in: ouvertes.map((p) => p.id) } },
      orderBy: [{ proposeLe: "desc" }, { id: "desc" }],
      select: { presentationId: true, type: true, statut: true, acquitteLe: true, resultat: true },
    });
    for (const l of lignes) {
      const liste = parPresentation.get(l.presentationId);
      const type = TYPES_COMPLEMENT.find((t) => t === l.type);
      if (!liste || !type || liste.some((c) => c.type === type)) continue;
      const etat =
        l.statut === "propose"
          ? "en_verification"
          : l.statut !== "valide"
            ? "non_retenu"
            : l.acquitteLe && estRange(l.resultat)
              ? "transmis"
              : "valide_non_transmis";
      liste.push({ type, etat });
    }
    return parPresentation;
  } catch (e) {
    if (absente(e)) return null;
    throw e;
  }
}

export async function lireComplementsATraiter(): Promise<ComplementsATraiter> {
  const rien: ComplementsATraiter = { lignes: [], illisibles: [] };
  if (!completerActif()) return rien;
  try {
    const lignes = await prisma.presentationComplement.findMany({
      where: { statut: "propose", valeur: { not: null } },
      orderBy: [{ proposeLe: "asc" }, { id: "asc" }],
      take: LIMITE_COMPLEMENTS,
      select: { id: true, presentationId: true, type: true, valeur: true, proposeLe: true },
    });
    if (lignes.length === 0) return rien;
    const presentations = await prisma.presentationEntreprise.findMany({
      where: { id: { in: lignes.map((l) => l.presentationId) } },
      select: {
        id: true,
        denomination: true,
        siren: true,
        apporteur: { select: { prenom: true, nom: true } },
      },
    });
    const parId = new Map(presentations.map((p) => [p.id, p]));
    const illisibles: string[] = [];
    const lisibles = lignes.flatMap((l) => {
      const p = parId.get(l.presentationId);
      const type = TYPES_COMPLEMENT.find((t) => t === l.type);
      const valeur = dechiffrer(l.valeur);
      if (!p || !type || !valeur) illisibles.push(l.id);
      return p && type && valeur
        ? [
            {
              id: l.id,
              entreprise: p.denomination,
              siren: p.siren,
              apporteur: [dechiffrer(p.apporteur?.prenom), dechiffrer(p.apporteur?.nom)]
                .filter(Boolean)
                .join(" "),
              type,
              valeur,
              proposeLe: l.proposeLe,
            },
          ]
        : [];
    });
    return { lignes: lisibles, illisibles };
  } catch (e) {
    if (absente(e)) return rien;
    throw e;
  }
}

export interface ComplementNonTransmis {
  id: string;
  entreprise: string;
  siren: string;
  type: TypeComplement;
  /** `null` : valeur illisible. */
  valeur: string | null;
  motif: "etablissement" | "entreprise_inconnue" | "fiche_a_la_corbeille" | "fige";
  /** Le CRM n'a pas trouvé la fiche au dernier des trois essais : plus rien ne partira. */
  abandon: boolean;
}

/**
 * Les compléments validés que le CRM n'a pas rangés dans une fiche : ceux d'un établissement invalide,
 * qui ne partent pas, et ceux dont le CRM n'a pas trouvé la fiche. La console les montre.
 */
export async function lireComplementsNonTransmis(): Promise<ComplementNonTransmis[]> {
  if (!completerActif()) return [];
  try {
    const lignes = await prisma.presentationComplement.findMany({
      where: {
        statut: "valide",
        valeur: { not: null },
        OR: [
          { acquitteLe: null },
          { resultat: { startsWith: "entreprise_inconnue" } },
          { resultat: { startsWith: "fiche_a_la_corbeille" } },
          // Nouvel essai en cours, ou refusé après une réponse sans fiche.
          { resultat: { startsWith: "corps:" } },
          { resultat: null },
        ],
      },
      orderBy: [{ decideLe: "desc" }, { id: "desc" }],
      select: {
        id: true,
        presentationId: true,
        type: true,
        valeur: true,
        acquitteLe: true,
        refuseLe: true,
        resultat: true,
        dernierCode: true,
      },
    });
    if (lignes.length === 0) return [];
    const ids = lignes.map((l) => l.presentationId);
    const [presentations, etablissements] = await Promise.all([
      prisma.presentationEntreprise.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          denomination: true,
          siren: true,
          personneEmailHash: true,
          apporteur: { select: { emailHash: true } },
        },
      }),
      prisma.presentationEtablissement.findMany({
        where: { presentationId: { in: ids } },
        select: { presentationId: true, siret: true },
      }),
    ]);
    const parId = new Map(presentations.map((p) => [p.id, p]));
    // Relu ici aussi : l'envoi peut être éteint, et une ligne figée n'est plus relue par lui.
    const empreintes = (p: (typeof presentations)[number]) =>
      [p.personneEmailHash, p.apporteur.emailHash].filter((e) => e !== null);
    const marquees = new Set(
      (
        await prisma.emailOpposition.findMany({
          where: {
            emailHash: { in: presentations.flatMap(empreintes) },
            effacementDemandeLe: { not: null },
          },
          select: { emailHash: true },
        })
      ).map((o) => o.emailHash),
    );
    const siretDe = new Map(etablissements.map((e) => [e.presentationId, e.siret]));
    return lignes.flatMap((l): ComplementNonTransmis[] => {
      const p = parId.get(l.presentationId);
      const type = TYPES_COMPLEMENT.find((t) => t === l.type);
      // Une valeur close pour effacement ne se montre pas.
      if (!p || !type || l.dernierCode === "effacement") return [];
      if (empreintes(p).some((e) => marquees.has(e))) return [];
      const sansFiche = lireSansFiche(l.resultat);
      const motif =
        sansFiche?.motif ??
        (l.acquitteLe && !estRange(l.resultat) ? "entreprise_inconnue" : null) ??
        (!l.acquitteLe && siretDuComplement(type, siretDe.get(l.presentationId), p.siren) === null
          ? "etablissement"
          : null) ??
        (l.refuseLe ? "fige" : null);
      if (!motif) return [];
      return [
        {
          id: l.id,
          entreprise: p.denomination,
          siren: p.siren,
          type,
          valeur: dechiffrer(l.valeur),
          motif,
          abandon: sansFiche?.essai === 3,
        },
      ];
    });
  } catch (e) {
    if (absente(e)) return [];
    throw e;
  }
}

/** Écrit la décision et sa ligne de journal ensemble. Le premier qui décide gagne. */
async function decider(
  id: string,
  type: string,
  statut: "valide" | "refuse",
  acteurId: string,
): Promise<ResultatComplement> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.presentationComplement.updateMany({
      where: { id, statut: "propose", ...(statut === "valide" ? { valeur: { not: null } } : {}) },
      data: { statut, decideLe: new Date(), decideParId: acteurId },
    });
    if (r.count !== 1) return DEJA_TRAITE;
    await tx.activityLog.create({
      data: {
        adminUserId: acteurId,
        action: `apporteur_reseau.complement_${statut}`,
        targetType: "presentation_complement",
        targetId: id,
        changes: { type },
      },
    });
    return { ok: true } as const;
  });
}

async function trancher(
  id: string,
  statut: "valide" | "refuse",
  acteurId: string,
): Promise<ResultatComplement> {
  if (!completerActif() || !UUID.test(id)) return INDISPONIBLE;
  try {
    const l = await prisma.presentationComplement.findUnique({
      where: { id },
      select: {
        presentationId: true,
        apporteurId: true,
        type: true,
        valeur: true,
        statut: true,
      },
    });
    if (!l || l.statut !== "propose") return DEJA_TRAITE;
    if (statut === "valide") {
      const valeur = dechiffrer(l.valeur);
      if (!valeur || !normaliserComplement(l.type, valeur).ok)
        return { ok: false, message: "Valeur illisible ou non acceptée : refusez-la." };
      if (!(await presentationOuverte(l.presentationId, l.apporteurId)))
        return {
          ok: false,
          message: "La présentation ou le contrat n'est plus actif : refusez cette proposition.",
        };
    }
    return await decider(id, l.type, statut, acteurId);
  } catch (e) {
    if (absente(e)) return INDISPONIBLE;
    throw e;
  }
}

export const validerComplement = (id: string, acteurId: string) => trancher(id, "valide", acteurId);
export const refuserComplement = (id: string, acteurId: string) => trancher(id, "refuse", acteurId);
