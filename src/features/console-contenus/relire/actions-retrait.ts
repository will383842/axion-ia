"use server";
// « Supprimer définitivement » les anciens articles jamais publiés : administrateurs seulement,
// nombre retapé et empreinte de la liste affichée. Les contrôles sont dans `retrait-jamais-publies`.

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { requireAdmin } from "@/server/actions/content-gen/_auth";
import { refusEditeur, type ResultatAction } from "@/server/actions/content-gen/_roles";
import {
  retirerJamaisPublies,
  type ResultatRetrait,
} from "@/server/content-gen/publication/retrait-jamais-publies";
import { ACTION_JOURNAL_RETRAIT } from "@/server/content-gen/publication/retrait-marque";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";

const RIEN = "Rien n'a été supprimé.";

export async function supprimerAnciensDepuisConsole(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  const prefixe = prefixeAdminAttendu();
  if (!prefixe || formData.get("adminPrefix") !== prefixe) notFound();
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  const saisi = String(formData.get("nombre") ?? "").trim();
  if (!/^\d{1,4}$/.test(saisi)) {
    return { ok: false, message: `Retapez le nombre d'articles. ${RIEN}` };
  }
  let r: ResultatRetrait;
  try {
    r = await retirerJamaisPublies(prisma, {
      nombre: Number(saisi),
      empreinte: String(formData.get("empreinte") ?? ""),
    });
  } catch (erreur) {
    console.error("[relire] retrait des anciens articles impossible", erreur);
    return {
      ok: false,
      message: `La base ou la file de publication ne répond pas : rien n'a été supprimé. Réessayez.`,
    };
  }
  if (!r.ok) {
    return {
      ok: false,
      message:
        r.raison === "nombre"
          ? `Le nombre retapé ne correspond pas à la liste affichée. ${RIEN}`
          : `La liste a changé depuis son affichage : rechargez la page. ${RIEN}`,
    };
  }
  await logActivity({
    session,
    action: ACTION_JOURNAL_RETRAIT,
    targetType: "ReviewQueue",
    changes: { nombre: r.nombre, identifiants: r.jobIds },
  });
  revalidatePath(lienConsole(prefixe, "relire"));
  rafraichirCompteurs();
  redirect(lienConsole(prefixe, "relire", { supprimes: r.nombre }));
}
