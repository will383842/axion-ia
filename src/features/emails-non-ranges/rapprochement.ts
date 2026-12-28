// Ce message est-il déjà rangé ? Lecture seule des quatre tables de réponses.
//
// Par l'identifiant Zoho ; à défaut par le `Message-ID`, pour un message rangé puis déplacé, que Zoho a pu
// renuméroter. `ReponseEntranteFormateur` ne garde pas le `Message-ID` : ce second contrôle ne la couvre pas.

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

/** Un message, sans son identifiant Zoho. La date compte : un expéditeur peut réutiliser un `Message-ID`. */
export interface EmpreinteMessage {
  readonly internetMessageId: string;
  readonly fromEmailHash: string;
  readonly receivedAt: Date;
}

/** Ce même message est-il déjà rangé sous un autre identifiant Zoho ? */
export async function estRangeAilleurs(where: EmpreinteMessage): Promise<boolean> {
  const select = { id: true } as const;
  const lignes = await Promise.all([
    prisma.submissionInboundReply.findFirst({ where, select }),
    prisma.jobApplicationInboundReply.findFirst({ where, select }),
    prisma.apporteurMessageRecu.findFirst({ where, select }),
  ]);
  return lignes.some((l) => l !== null);
}
