/**
 * Réglage « information sur les demandes » d'une page de collaborateur (fiche E11).
 *
 * Pause = la page renvoie vers Axion-IA.com (307), les demandes arrivent à Axion-IA.com seule, aucune coordonnée
 * n'est transmise au collaborateur. Aucune ligne = « active ». Le motif est une liste fermée.
 * Aucune notification au collaborateur : la pause n'est ni un avertissement ni une sanction.
 */
import { prisma } from "@/lib/prisma";

export const MOTIFS_PAUSE = [
  "demande_collaborateur",
  "fin_de_contrat",
  "choix_commercial",
] as const;
export type MotifPause = (typeof MOTIFS_PAUSE)[number];

export const LIBELLES_MOTIF_PAUSE: Record<MotifPause, string> = {
  demande_collaborateur: "À la demande du collaborateur",
  fin_de_contrat: "Fin de contrat",
  choix_commercial: "Choix commercial d'Axion-IA.com",
};

export function estMotifPause(v: unknown): v is MotifPause {
  return typeof v === "string" && (MOTIFS_PAUSE as readonly string[]).includes(v);
}

/** JJ/MM/AAAA à l'heure de Paris (l'administrateur lit la date de chez lui, pas en UTC). */
export function jjmmaaaa(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export interface InformationEtat {
  etat: "active" | "pause";
  motif: MotifPause | null;
  depuisAt: Date | null;
}

const ACTIVE: InformationEtat = { etat: "active", motif: null, depuisAt: null };

type Db = Pick<typeof prisma, "teamMemberReglage" | "teamMemberEvent" | "$transaction">;

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Aucune ligne ou table absente : active. Toute autre erreur : pause (jamais de coordonnées dans le doute). */
export async function lireInformation(
  memberId: string,
  db: Pick<Db, "teamMemberReglage"> = prisma,
): Promise<InformationEtat> {
  try {
    const l = await db.teamMemberReglage.findUnique({ where: { memberId } });
    if (!l || l.information !== "pause") return ACTIVE;
    return {
      etat: "pause",
      motif: estMotifPause(l.motif) ? l.motif : null,
      depuisAt: l.depuisAt,
    };
  } catch (e) {
    if (tableAbsente(e)) return ACTIVE;
    return { etat: "pause", motif: null, depuisAt: null };
  }
}

/** Écrit la ligne et un `TeamMemberEvent` (`information.pause` | `information.reprise`, détails : le motif seul). */
export async function ecrireInformation(
  memberId: string,
  etat: "active" | "pause",
  motif: MotifPause | null,
  parId: string,
  maintenant: Date = new Date(),
  db: Pick<Db, "$transaction"> = prisma,
): Promise<void> {
  if (etat === "pause" && !estMotifPause(motif)) throw new Error("motif_requis");
  const motifEcrit = etat === "pause" ? motif : null;
  await db.$transaction(async (tx) => {
    await tx.teamMemberReglage.upsert({
      where: { memberId },
      create: { memberId, information: etat, motif: motifEcrit, depuisAt: maintenant, parId },
      update: { information: etat, motif: motifEcrit, depuisAt: maintenant, parId },
    });
    await tx.teamMemberEvent.create({
      data: {
        memberId,
        action: etat === "pause" ? "information.pause" : "information.reprise",
        actor: parId,
        details: { motif: motifEcrit },
      },
    });
  });
}
