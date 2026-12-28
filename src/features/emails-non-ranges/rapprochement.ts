// Ce message est-il déjà rangé ? Lecture seule des quatre tables de réponses.

import { prisma } from "@/lib/prisma";

/** Les identifiants Zoho, parmi ceux-ci, déjà présents dans l'une des quatre tables de réponses. */
export async function identifiantsRanges(ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const where = { zohoMessageId: { in: [...ids] } };
  const select = { zohoMessageId: true } as const;
  const lots = await Promise.all([
    prisma.submissionInboundReply.findMany({ where, select }),
    prisma.jobApplicationInboundReply.findMany({ where, select }),
    prisma.apporteurMessageRecu.findMany({ where, select }),
    prisma.reponseEntranteFormateur.findMany({ where, select }),
  ]);
  return new Set(lots.flat().flatMap((l) => (l.zohoMessageId ? [l.zohoMessageId] : [])));
}
