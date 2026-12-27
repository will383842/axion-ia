/**
 * Réseau d'apporteurs — étape du passage quotidien « présentations » : reprend les rattachements « présenté par »
 * qui ont échoué à l'ouverture ou à la contresignature d'un dossier (panne, base lente, site redémarré).
 *
 * ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici ni dans `presentation-lien.ts`.
 * Rejouable : `rattacherPresentation` n'écrit que ce qui manque, ne lève jamais et attend au plus 2 s.
 */
import { prisma } from "@/lib/prisma";

import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";
import { rattacherPresentation } from "./presentation-lien";

export async function passerPresentations(): Promise<void> {
  if (!challengesCooptationActifs()) return;
  const liens = await prisma.presentationContact.findMany({
    where: { coupeLe: null, presentateurId: { not: null } },
    select: { submissionId: true, presenteId: true },
  });
  if (liens.length === 0) return;
  const reliees = liens.flatMap((l) => (l.presenteId ? [l.presenteId] : []));
  const enAttente = liens.flatMap((l) => (!l.presenteId && l.submissionId ? [l.submissionId] : []));
  // La fiche peut être ouverte depuis une autre candidature de la même adresse que celle du lien.
  const candidatures = await prisma.submission.findMany({
    where: { id: { in: enAttente } },
    select: { contactEmailHash: true },
  });
  const empreintes = candidatures.flatMap((c) => (c.contactEmailHash ? [c.contactEmailHash] : []));
  const fiches = await prisma.apporteurReseau.findMany({
    where: {
      effaceLe: null,
      OR: [
        { submissionId: { in: enAttente } },
        { emailHash: { in: empreintes } },
        // Déjà reliée et signée : le contrôle « soi-même » de la contresignature est repris.
        { id: { in: reliees }, statut: "signe" },
      ],
    },
    select: { id: true },
  });
  for (const { id } of fiches) await rattacherPresentation(id);
}
