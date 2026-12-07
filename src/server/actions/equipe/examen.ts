"use server";

/**
 * Action de la console « Collaborateurs » : « Relancer l'examen » (RED-4g). Rôle administrateur revérifié.
 * Refusée si l'examen est éteint, déjà en cours, ou si une mise en forme automatique tourne.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */
import { redirect } from "next/navigation";

import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { demanderExamen } from "@/server/equipe/examen/demander";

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
