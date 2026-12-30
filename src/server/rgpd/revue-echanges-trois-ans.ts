// Revue à 3 ans des échanges par e-mail (lot L7, RGPD).
//
// Décision de Will : le texte entier des réponses est gardé tant que la fiche
// existe ; une REVUE (un signalement) a lieu au plus tard 3 ans après le dernier
// échange. AUCUNE suppression automatique : ce module LIT seulement. Will
// décide, pour chaque demande listée, de garder ou de « Supprimer définitivement ».
//
// Aucune donnée de personne n'est rendue : l'identifiant de la fiche, le type,
// la date du dernier échange et le nombre d'échanges.
import { prisma } from "@/lib/prisma";

/** Durée au bout de laquelle un échange passe en revue (années). */
export const REVUE_ECHANGES_ANNEES = 3;

/** Plafond de lignes par passage : un signalement, pas un export. */
export const REVUE_ECHANGES_LIMITE = 200;

export type DemandeARevoir = {
  submissionId: string;
  type: string;
  dernierEchange: Date;
  nbEchanges: number;
};

/** Date limite : un dernier échange plus ancien qu'elle est à revoir. Pure. */
export function seuilRevueEchanges(maintenant: Date): Date {
  const seuil = new Date(maintenant.getTime());
  seuil.setUTCFullYear(seuil.getUTCFullYear() - REVUE_ECHANGES_ANNEES);
  return seuil;
}

/** Plus récente des dates connues (la demande elle-même comprise). Pure. */
export function dernierEchangeDe(dates: ReadonlyArray<Date | null | undefined>): Date | null {
  let plus: Date | null = null;
  for (const d of dates) {
    if (d && (!plus || d.getTime() > plus.getTime())) plus = d;
  }
  return plus;
}

/**
 * Demandes dont le DERNIER échange (réponse envoyée ou reçue) a plus de 3 ans,
 * ou, sans aucun échange, demandes de rappel de plus de 3 ans. Lecture seule ; les demandes en corbeille sont
 * incluses (Will décide aussi pour elles).
 */
export async function demandesARevoir(maintenant: Date = new Date()): Promise<DemandeARevoir[]> {
  const seuil = seuilRevueEchanges(maintenant);
  const lignes = await prisma.submission.findMany({
    where: {
      submittedAt: { lt: seuil },
      AND: [
        {
          OR: [
            { replies: { some: {} } },
            { inboundReplies: { some: {} } },
            // Une demande de rappel se traite au téléphone : aucun échange écrit, mais elle se revoit aussi.
            { details: { path: ["unifiedType"], equals: "rappel" } },
          ],
        },
        { replies: { none: { repliedAt: { gte: seuil } } } },
        { inboundReplies: { none: { receivedAt: { gte: seuil } } } },
      ],
    },
    orderBy: { submittedAt: "asc" },
    take: REVUE_ECHANGES_LIMITE,
    select: {
      id: true,
      type: true,
      submittedAt: true,
      replies: { select: { repliedAt: true } },
      inboundReplies: { select: { receivedAt: true } },
    },
  });
  return lignes.flatMap((l) => {
    const dernier = dernierEchangeDe([
      l.submittedAt,
      ...l.replies.map((r) => r.repliedAt),
      ...l.inboundReplies.map((r) => r.receivedAt),
    ]);
    if (!dernier) return [];
    return [
      {
        submissionId: l.id,
        type: String(l.type),
        dernierEchange: dernier,
        nbEchanges: l.replies.length + l.inboundReplies.length,
      },
    ];
  });
}
