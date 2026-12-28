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

/**
 * Au-delà, un lien déjà relié n'est plus recontrôlé : une coordonnée devenue commune des mois après la
 * signature (SIREN, IBAN, téléphone) couperait le lien, et la prime avec lui, sans que personne le sache.
 */
const JOURS_DE_REPRISE = 7;

export async function passerPresentations(maintenant = new Date()): Promise<void> {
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
  const depuis = new Date(maintenant.getTime() - JOURS_DE_REPRISE * 24 * 60 * 60 * 1000);
  const fiches = await prisma.apporteurReseau.findMany({
    where: {
      effaceLe: null,
      OR: [
        { submissionId: { in: enAttente } },
        { emailHash: { in: empreintes } },
        // Déjà reliée et contresignée depuis peu : le contrôle « soi-même » de la contresignature est repris.
        { id: { in: reliees }, statut: "signe", signeParSocieteAt: { gte: depuis } },
      ],
    },
    // La plus ancienne d'abord : c'est elle qui est reliée quand deux fiches répondent.
    orderBy: { creeAt: "asc" },
    select: { id: true },
  });
  for (const { id } of fiches) await rattacherPresentation(id);
}
