"use server";

/**
 * Actions de la console « Collaborateurs » sur l'examen avant mise en ligne : « Relancer l'examen » (RED-4g),
 * « Publier quand même » et « Retenir les textes retravaillés et mettre en ligne » (RED-4i).
 * Rôle administrateur revérifié dans chaque action ; tout refus avant toute écriture.
 * « Relancer » est refusée si l'examen est éteint, déjà en cours, ou si une mise en forme automatique tourne.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */
import { redirect } from "next/navigation";

import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { publierCollaborateur } from "@/server/actions/equipe/collaborateurs";
import { demanderExamen } from "@/server/equipe/examen/demander";
import { construireDossierPage } from "@/server/equipe/examen/dossier";
import { idsDePropositions, surchargesDesPropositions } from "@/server/equipe/examen/propositions";
import { examenPerime, lireEtatExamen, verifierForcage } from "@/server/equipe/examen/refus";
import { prisma } from "@/lib/prisma";
import { retenirProposition } from "@/server/equipe/textes/retenir";

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

/** Chemin relatif de la console seulement (jamais une adresse extérieure). */
function cheminRetour(fd: FormData): string {
  const brut = String(fd.get("retour") ?? "");
  return brut.startsWith("/") && !brut.startsWith("//") && !brut.includes("\\")
    ? brut.split("?")[0]!
    : "/";
}

function aller(retour: string, resultat: string): never {
  return redirect(`${retour}?examen=${resultat}`);
}

export async function relancerExamenAction(fd: FormData): Promise<void> {
  const retour = cheminRetour(fd);
  const admin = await adminOuRefus();
  if (!admin) aller(retour, "refus");
  const id = idSchema.safeParse(fd.get("memberId"));
  if (!id.success) aller(retour, "indisponible");
  const r = await demanderExamen({
    memberId: id.data,
    declencheur: "console",
    demandePar: admin.userId,
  });
  if (r.ok) aller(retour, "lance");
  aller(
    retour,
    r.motif === "eteint"
      ? "eteint"
      : r.motif === "deja_en_cours"
        ? "en-cours"
        : r.motif === "mise_en_forme_en_cours"
          ? "mise-en-forme"
          : "indisponible",
  );
}

/** « Publier quand même » : toutes les conditions sont dans `verifierForcage` (étage 0 rejoué compris). */
export async function publierQuandMemeAction(fd: FormData): Promise<void> {
  const retour = cheminRetour(fd);
  const admin = await adminOuRefus();
  if (!admin) aller(retour, "refus");
  const id = idSchema.safeParse(fd.get("memberId"));
  const examenId = idSchema.safeParse(fd.get("examenId"));
  if (!id.success || !examenId.success) aller(retour, "indisponible");
  const motif = String(fd.get("motif") ?? "");
  const v = await verifierForcage({
    memberId: id.data,
    userId: admin.userId,
    examenId: examenId.data,
    motif,
  });
  if (!v.ok) aller(retour, v.code);
  if (fd.get("lu") !== "on") aller(retour, "motif");
  const r = await publierCollaborateur(id.data, { examenId: v.examenId, motif });
  aller(retour, r.ok ? "forcee" : "non-publiee");
}

/**
 * « Retenir les textes retravaillés et mettre en ligne » : examen « prête » et frais (textes retravaillés compris),
 * chaque proposition devient la version de Will, puis la page doit être celle que l'examen a jugée.
 */
export async function retenirEtPublierAction(fd: FormData): Promise<void> {
  const retour = cheminRetour(fd);
  const admin = await adminOuRefus();
  if (!admin) aller(retour, "refus");
  const id = idSchema.safeParse(fd.get("memberId"));
  if (!id.success) aller(retour, "indisponible");

  const etat = await lireEtatExamen(id.data);
  const x = etat.examen;
  if (!etat.interrupteurActif || !x || x.etat !== "termine" || x.verdict !== "prete") {
    aller(retour, "changee");
  }
  const ligne = await prisma.teamPageExamen.findUnique({
    where: { id: x.id },
    select: { propositions: true },
  });
  const ids = idsDePropositions(ligne?.propositions);
  if (ids.length === 0) aller(retour, "changee");
  const surcharges = await surchargesDesPropositions(id.data, ids);
  const jugee =
    (await construireDossierPage(id.data, undefined, { surcharges }))?.empreinte ?? null;
  if (examenPerime({ ...etat, empreinteActuelle: jugee })) aller(retour, "changee");

  for (const texteId of ids) {
    await retenirProposition(texteId, admin.userId);
  }
  // Après la retenue, la page réelle doit être exactement celle qui a été jugée.
  const apres = (await construireDossierPage(id.data))?.empreinte ?? null;
  if (apres === null || apres !== x.empreinteDossier) aller(retour, "changee");
  const r = await publierCollaborateur(id.data);
  aller(retour, r.ok ? "publiee" : "non-publiee");
}
