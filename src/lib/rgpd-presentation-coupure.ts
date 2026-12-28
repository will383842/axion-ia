/**
 * « Présenté par » (lot 5-F1) : la coupure du lien entre deux personnes. À part de `rgpd-erase.ts`, car la mise à
 * l'écart (`ecarter-au-lieu-d-effacer.ts`) n'a pas le droit d'importer un effaceur. Aucune ligne n'est supprimée.
 */
import type { Prisma } from "../../prisma/generated/client";

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const CODES_MIGRATION_PAS_JOUEE = new Set(["P2021", "P2022"]);

/**
 * Demande d'effacement reçue (mise à l'écart, aucune donnée vidée) : les liens « présenté par » de la personne sont
 * COUPÉS, des deux côtés. Le vidage reste le geste humain (`eraseReseauApporteurForEmail`).
 * La carte de visite n'est PAS touchée : la marque « effacement demandé » suffit à fermer le lien personnel
 * (`presentation-lien.ts`), et le QR imprimé d'un contrat en cours continue de marcher.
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
}

/**
 * Coupe les liens visés, puis vide les identifiants demandés ; la ligne reste (jamais de suppression). `coupeLe`
 * déjà posé : la date d'origine est gardée.
 */
export async function couperPresentations(
  ou: Prisma.PresentationContactWhereInput,
  vides: { presentateurId?: null; codeLien?: null; submissionId?: null; presenteId?: null },
): Promise<void> {
  try {
    await prisma.presentationContact.updateMany({
      where: { AND: [ou, { coupeLe: null }] },
      data: { coupeLe: new Date(), coupeMotif: "effacement RGPD" },
    });
    // Motif posé aussi sur un lien DÉJÀ coupé : une « auto-présentation » laisserait le nom affiché en console.
    await prisma.presentationContact.updateMany({
      where: ou,
      data: { coupeMotif: "effacement RGPD", ...vides },
    });
  } catch (e) {
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((e as { code?: unknown } | null)?.code))) throw e;
  }
}
