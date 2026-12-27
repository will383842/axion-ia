/**
 * « Présenté par » (lot 5-F1) : la coupure du lien entre deux personnes. À part de `rgpd-erase.ts`, car la mise à
 * l'écart (`ecarter-au-lieu-d-effacer.ts`) n'a pas le droit d'importer un effaceur. Aucune ligne n'est supprimée.
 */
import type { Prisma } from "../../prisma/generated/client";

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const CODES_MIGRATION_PAS_JOUEE = new Set(["P2021", "P2022"]);

/**
 * « Présenté par » : le lien entre deux personnes est COUPÉ quand l'une demande l'effacement. Son identifiant est
 * vidé, la ligne reste (jamais de suppression). `coupeLe` déjà posé : la date d'origine est gardée.
 */
/**
 * Demande d'effacement reçue (mise à l'écart, aucune donnée vidée) : les liens « présenté par » de la personne sont
 * COUPÉS, des deux côtés. Le vidage reste le geste humain (`eraseReseauApporteurForEmail`).
 */
export async function couperPresentationsPourEmail(email: string): Promise<void> {
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return;
  const [fiche, candidatures] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { emailHash: empreinte },
      select: { id: true, submissionId: true },
    }),
    prisma.submission.findMany({ where: { contactEmailHash: empreinte }, select: { id: true } }),
  ]);
  const ids = [
    ...candidatures.map((c) => c.id),
    ...(fiche?.submissionId ? [fiche.submissionId] : []),
  ];
  await couperPresentations(
    {
      OR: [
        { submissionId: { in: ids } },
        ...(fiche ? [{ presenteId: fiche.id }, { presentateurId: fiche.id }] : []),
      ],
    },
    {},
  );
  if (fiche) {
    await prisma.apporteurCarteCode.updateMany({
      where: { apporteurId: fiche.id, desactiveLe: null },
      data: { desactiveLe: new Date() },
    });
  }
}

export async function couperPresentations(
  ou: Prisma.PresentationContactWhereInput,
  vides: { presentateurId?: null; codeLien?: null; submissionId?: null; presenteId?: null },
): Promise<void> {
  try {
    await prisma.presentationContact.updateMany({
      where: { AND: [ou, { coupeLe: null }] },
      data: { coupeLe: new Date(), coupeMotif: "effacement RGPD" },
    });
    await prisma.presentationContact.updateMany({ where: ou, data: vides });
  } catch (e) {
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((e as { code?: unknown } | null)?.code))) throw e;
  }
}
