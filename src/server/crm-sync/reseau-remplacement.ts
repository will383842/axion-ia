/**
 * Passage de candidat à apporteur (ADR 0051 § m) : la fiche `site:candidat:<id>` devient
 * `site:apporteur:<id>` au CRM. Le premier message de l'apporteur porte `remplace_ref`.
 *
 * N'écrit que la table des candidats. Aucune lecture du tunnel, aucun envoi.
 */

import { prisma } from "@/lib/prisma";

export interface Remplacement {
  /** La ligne candidat à remplacer. */
  id: string;
  /** Un message portant `remplace_ref` est déjà parti sans réponse. */
  dejaTente: boolean;
  /** Le CRM a accusé la fiche candidat : il tient donc une empreinte de cette personne. */
  accuse: boolean;
}

export const referenceCandidat = (id: string): string => `site:candidat:${id}`;

/** Ajoute `remplace_ref` à un corps déjà construit. */
export function avecRemplacement(corps: string, candidatId: string): string {
  return JSON.stringify({
    ...(JSON.parse(corps) as Record<string, unknown>),
    remplace_ref: referenceCandidat(candidatId),
  });
}

/**
 * Pour chaque apporteur, LA ligne candidat à remplacer : celle de l'adresse du dossier, sinon
 * celle de sa demande d'origine, sinon celle d'une adresse quittée. Seulement une ligne que le
 * CRM a peut-être reçue et qui n'est pas déjà remplacée. Table absente : aucune.
 */
export async function lireRemplacements(
  apporteurIds: readonly string[],
): Promise<Map<string, Remplacement>> {
  const resultat = new Map<string, Remplacement>();
  if (apporteurIds.length === 0) return resultat;
  const ids = [...apporteurIds];
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: { id: true, emailHash: true, submissionId: true },
  });
  const changements = await prisma.apporteurChangementEmail.findMany({
    where: { apporteurId: { in: ids }, statut: "confirmee" },
    select: { apporteurId: true, ancienEmailHash: true },
  });
  const anciens = new Map<string, string[]>();
  for (const c of changements)
    if (c.ancienEmailHash)
      anciens.set(c.apporteurId, [...(anciens.get(c.apporteurId) ?? []), c.ancienEmailHash]);

  const hashs = [...fiches.map((f) => f.emailHash), ...[...anciens.values()].flat()];
  const demandes = fiches.flatMap((f) => (f.submissionId ? [f.submissionId] : []));
  let lignes;
  try {
    lignes = await prisma.crmReseauCandidatSynchro.findMany({
      where: {
        remplaceLe: null,
        OR: [{ clePersonne: { in: hashs } }, { submissionId: { in: demandes } }],
      },
      select: {
        id: true,
        clePersonne: true,
        submissionId: true,
        acquitteLe: true,
        dernierEssaiLe: true,
        remplacementTenteLe: true,
      },
    });
  } catch (e) {
    // Table pas encore migrée (fenêtre app/worker) : aucune fiche candidat n'a pu partir.
    if ((e as { code?: unknown } | null)?.code === "P2021") return resultat;
    throw e;
  }
  const tentees = lignes.filter((l) => l.acquitteLe || l.dernierEssaiLe);
  for (const f of fiches) {
    const l =
      tentees.find((x) => x.clePersonne === f.emailHash) ??
      tentees.find((x) => !!f.submissionId && x.submissionId === f.submissionId) ??
      tentees.find((x) => !!x.clePersonne && anciens.get(f.id)?.includes(x.clePersonne));
    if (l)
      resultat.set(f.id, {
        id: l.id,
        dejaTente: l.remplacementTenteLe !== null,
        accuse: l.acquitteLe !== null,
      });
  }
  return resultat;
}

/** Avant l'envoi : sans réponse, le passage suivant saura qu'un essai a eu lieu. */
export async function noterTentative(r: Remplacement, quand: Date): Promise<void> {
  if (r.dejaTente) return;
  await prisma.crmReseauCandidatSynchro.update({
    where: { id: r.id },
    data: { remplacementTenteLe: quand },
  });
}

/** Le CRM a répondu sans remplacer : l'essai ne compte pas. Un essai plus ancien reste. */
export async function annulerTentative(r: Remplacement): Promise<void> {
  if (r.dejaTente) return;
  await prisma.crmReseauCandidatSynchro.update({
    where: { id: r.id },
    data: { remplacementTenteLe: null },
  });
}

export async function noterRemplacement(
  r: Remplacement,
  apporteurId: string,
  quand: Date,
): Promise<void> {
  await prisma.crmReseauCandidatSynchro.update({
    where: { id: r.id },
    data: { remplaceLe: quand, remplacePar: apporteurId },
  });
}
