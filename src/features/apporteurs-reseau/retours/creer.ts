/**
 * Écrire un retour. Le texte est chiffré. L'identifiant est tiré du contenu et d'une tranche de dix
 * minutes : un double clic (ou un envoi répété) donne UNE ligne, sans colonne de plus.
 */
import { createHash } from "node:crypto";

import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { SUJET_MAX, TEXTE_MAX, type PrioriteRetour, type TypeRetour } from "./modele";

const DIX_MINUTES = 10 * 60 * 1000;

export function idDeRetour(cle: ReadonlyArray<string>, maintenant: Date): string {
  const h = createHash("sha256")
    .update(JSON.stringify([...cle, Math.floor(maintenant.getTime() / DIX_MINUTES)]))
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export interface NouveauRetour {
  apporteurId: string;
  type: TypeRetour;
  origine: "espace" | "console";
  sujet: string;
  texte: string;
  priorite?: PrioriteRetour;
  maintenant?: Date;
}

/** `cree: false` = le même retour venait d'être écrit (rien n'est ajouté). */
export async function creerRetour(r: NouveauRetour): Promise<{ id: string; cree: boolean }> {
  const maintenant = r.maintenant ?? new Date();
  const sujet = r.sujet.trim().slice(0, SUJET_MAX);
  const texte = r.texte.trim().slice(0, TEXTE_MAX);
  const id = idDeRetour([r.apporteurId, r.type, r.origine, sujet, texte], maintenant);
  try {
    await prisma.apporteurRetour.create({
      data: {
        id,
        apporteurId: r.apporteurId,
        type: r.type,
        origine: r.origine,
        sujet,
        texteChiffre: encryptPii(texte),
        priorite: r.priorite ?? "normale",
        creeAt: maintenant,
      },
      select: { id: true },
    });
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2002") return { id, cree: false };
    throw e;
  }
  return { id, cree: true };
}
