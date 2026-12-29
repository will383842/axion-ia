"use server";

/**
 * Console — les deux gestes sur les retours : créer, suivre (état, priorité, personne chargée).
 * Ouverts aux quatre rôles de la rubrique apporteurs ; rédacteur et lecteur sont refusés. Chaque
 * geste est journalisé, sans aucun texte. Aucun e-mail ne part.
 */
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { retoursActifs } from "@/features/apporteurs-reseau/interrupteur-retours";
import { creerRetour } from "@/features/apporteurs-reseau/retours/creer";
import {
  PRIORITES_RETOUR,
  STATUTS_FINIS,
  STATUTS_RETOUR,
  SUJET_MAX,
  TEXTE_MAX,
  TYPES_RETOUR,
  type PrioriteRetour,
  type StatutRetour,
  type TypeRetour,
} from "@/features/apporteurs-reseau/retours/modele";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const champ = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "";
};

const page = () => adminPath("fr", "apporteurs/retours");

/** Retour à la liste, sur les mêmes filtres, avec un code de message. */
function vers(fd: FormData, cle: "ok" | "erreur", code: string): never {
  // Un message précédent ne s'empile pas sur le nouveau.
  const q = new URLSearchParams(
    [...new URLSearchParams(champ(fd, "filtres"))].filter(([k]) => k !== "ok" && k !== "erreur"),
  );
  q.set(cle, code);
  redirect(`${page()}?${q.toString()}`);
}

/** L'identifiant de la personne connectée, ou un refus. Éteint : rien n'est écrit. */
async function auteur(fd: FormData): Promise<string> {
  if (!consoleV10Active() || !retoursActifs()) redirect(adminPath("fr", "apporteurs"));
  const session = await auth();
  if (!session?.user?.id) redirect(adminPath("fr", "login"));
  const role = (session.user as { role?: string }).role;
  if (!peutOuvrirRubriqueApporteurs(role)) vers(fd, "erreur", "role");
  return session.user.id;
}

async function journaliser(
  adminUserId: string,
  action: "apporteur.retour.creation" | "apporteur.retour.suivi",
  id: string,
  changes: Record<string, string | null>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: { adminUserId, action, targetType: "ApporteurRetour", targetId: id, changes },
    });
  } catch {
    // La trace ne doit jamais faire échouer le geste.
  }
}

export async function creerRetourConsole(fd: FormData): Promise<void> {
  const qui = await auteur(fd);
  const apporteurId = champ(fd, "apporteurId");
  const type = champ(fd, "type") as TypeRetour;
  const priorite = champ(fd, "priorite") as PrioriteRetour;
  const sujet = champ(fd, "sujet");
  const texte = champ(fd, "texte");
  if (
    !UUID.test(apporteurId) ||
    !TYPES_RETOUR.includes(type) ||
    !PRIORITES_RETOUR.includes(priorite) ||
    !sujet ||
    sujet.length > SUJET_MAX ||
    !texte ||
    texte.length > TEXTE_MAX
  )
    vers(fd, "erreur", "saisie");
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, emailHash: true },
  });
  // Fiche effacée à la demande de la personne : plus rien ne s'écrit sur elle.
  if (!fiche || fiche.emailHash.startsWith("erased:")) vers(fd, "erreur", "saisie");
  const r = await creerRetour({
    apporteurId,
    type,
    origine: "console",
    sujet,
    texte,
    priorite,
  });
  if (r.cree) await journaliser(qui, "apporteur.retour.creation", r.id, { type, priorite });
  vers(fd, "ok", "cree");
}

export async function suivreRetour(fd: FormData): Promise<void> {
  const qui = await auteur(fd);
  const id = champ(fd, "id");
  const statut = champ(fd, "statut") as StatutRetour;
  const priorite = champ(fd, "priorite") as PrioriteRetour;
  const assigneA = champ(fd, "assigneA") || null;
  if (
    !UUID.test(id) ||
    !STATUTS_RETOUR.includes(statut) ||
    !PRIORITES_RETOUR.includes(priorite) ||
    (assigneA !== null && !UUID.test(assigneA))
  )
    vers(fd, "erreur", "saisie");
  const avant = await prisma.apporteurRetour.findUnique({
    where: { id },
    select: { statut: true, priorite: true, assigneA: true, closAt: true, texteChiffre: true },
  });
  if (!avant) vers(fd, "erreur", "introuvable");
  // Texte effacé : `majAt` est la date de l'effacement, aucun geste ne la réécrit.
  if (avant.texteChiffre === "") vers(fd, "erreur", "efface");
  if (avant.statut === statut && avant.priorite === priorite && avant.assigneA === assigneA)
    vers(fd, "ok", "inchange");
  // Une nouvelle personne chargée doit ouvrir la rubrique ; l'ancienne peut rester.
  if (assigneA !== null && assigneA !== avant.assigneA) {
    const compte = await prisma.adminUser.findUnique({
      where: { id: assigneA },
      select: { role: true, status: true },
    });
    if (!compte || compte.status !== "active" || !peutOuvrirRubriqueApporteurs(compte.role))
      vers(fd, "erreur", "saisie");
  }
  const fini = STATUTS_FINIS.includes(statut);
  const { count } = await prisma.apporteurRetour.updateMany({
    where: { id, NOT: { texteChiffre: "" } },
    data: { statut, priorite, assigneA, closAt: fini ? (avant.closAt ?? new Date()) : null },
  });
  if (count === 0) vers(fd, "erreur", "efface");
  await journaliser(qui, "apporteur.retour.suivi", id, { statut, priorite, assigneA });
  vers(fd, "ok", "suivi");
}
