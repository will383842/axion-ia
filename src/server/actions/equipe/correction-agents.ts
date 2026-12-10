"use server";

/**
 * Écran « À valider » : « Demander une correction aux agents » (lot 5 « Ma page web »). La page repasse à
 * l'équipe d'agents IA (`en_preparation`), qui la prépare de nouveau et la remet « prête » ; rien n'est publié.
 *
 * Règles : rôle administrateur revérifié AVANT toute lecture (un non-administrateur n'obtient aucun effet, aucune
 * indication) ; identifiant UUID ; seule une fiche « a_valider » liée à un apporteur, à la version affichée.
 * Idempotent : un second clic trouve la fiche déjà repartie (« pas à valider ») et ne pose rien.
 * Codes seulement dans les événements : jamais de nom, d'e-mail ni de texte.
 */
import { redirect } from "next/navigation";

import { idSchema } from "@/lib/equipe/console/schemas";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";
import { demanderPreparation } from "@/server/equipe/chef/demander";

const PREFIXE_ADMIN = /^[A-Za-z0-9_-]{1,80}$/;

export type IssueCorrectionAgents =
  | "ok"
  | "acces"
  | "invalide"
  | "pas_a_valider"
  | "version"
  | "eteint"
  | "accord"
  | "deja_en_cours"
  | "erreur";

/** Cœur testable : renvoie un code, n'écrit rien sans droit administrateur. */
export async function demanderCorrectionAuxAgents(
  id: unknown,
  version: unknown,
): Promise<IssueCorrectionAgents> {
  let userId: string;
  try {
    userId = (await exigerAdministrateur()).userId;
  } catch {
    return "acces";
  }
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return "invalide";
  if (typeof version !== "string" || Number.isNaN(Date.parse(version))) return "version";
  const m = await prisma.teamMember.findUnique({
    where: { id: idOk.data },
    select: { id: true, status: true, apporteurReseauId: true, updatedAt: true },
  });
  if (!m || m.apporteurReseauId === null || m.status !== "a_valider") return "pas_a_valider";
  if (m.updatedAt.toISOString() !== new Date(version).toISOString()) return "version";
  const r = await demanderPreparation({
    memberId: m.id,
    origine: "correction_console",
    demandePar: userId,
    updatedAt: m.updatedAt,
  });
  if (r.ok) return "ok";
  switch (r.motif) {
    case "eteint":
      return "eteint";
    case "accord_v3_absent":
      return "accord";
    case "deja_en_cours":
      return "deja_en_cours";
    case "statut_inattendu":
      return "pas_a_valider";
    default:
      return "erreur";
  }
}

export async function demanderCorrectionAgentsAction(fd: FormData): Promise<void> {
  const brut = (nom: string): string => {
    const v = fd.get(nom);
    return typeof v === "string" ? v.trim() : "";
  };
  const issue = await demanderCorrectionAuxAgents(brut("id"), brut("version"));
  if (issue === "acces") return;
  const prefixe = brut("adminPrefix");
  if (!PREFIXE_ADMIN.test(prefixe)) return;
  redirect(
    `/fr/${prefixe}/collaborateurs/a-valider?agents=${issue}&fiche=${encodeURIComponent(brut("id").slice(0, 40))}`,
  );
}
