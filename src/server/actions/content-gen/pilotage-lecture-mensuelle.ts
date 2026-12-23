/**
 * Pilotage SEO — dépôt de la lecture mensuelle (lot 20). Formulaire natif de l'onglet « Équipe SEO ».
 * Un refus rend la saisie à l'écran. Revérifie le rôle admin AVANT toute lecture, valide TOUTE la saisie, puis écrit la fiche dans une
 * clé Redis durable (aucune migration). Rien n'est écrit si la saisie est refusée.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { redis } from "@/lib/redis";
import {
  brutDepuisFormulaire,
  deposerFiche,
} from "@/server/seo-pilotage/ecran/lecture-manuelle-stockage";
import { requireAdminWriteRateLimited } from "./_auth";

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

export interface EtatDepotLecture {
  /** Numéro de l'essai refusé : l'écran remonte le formulaire à chaque nouveau refus. */
  readonly essai: number;
  readonly refus: "lecture_refusee" | "lecture_indisponible" | "session_expiree" | "trop_d_envois";
  /** Ce qui manque à la fiche (refus de validation seulement). */
  readonly erreurs?: ReadonlyArray<string>;
  readonly saisie: Readonly<Record<string, string>>;
}

export async function deposerLectureMensuelleSeo(
  precedent: EtatDepotLecture | null,
  formData: FormData,
): Promise<EtatDepotLecture> {
  // Rien n'est conservé côté serveur : la saisie repart telle quelle vers l'écran.
  const rendre = (
    refus: EtatDepotLecture["refus"],
    erreurs?: ReadonlyArray<string>,
  ): EtatDepotLecture => {
    const saisie: Record<string, string> = {};
    for (const [nom, v] of formData.entries()) if (typeof v === "string") saisie[nom] = v;
    return {
      essai: (precedent?.essai ?? 0) + 1,
      refus,
      ...(erreurs ? { erreurs } : {}),
      saisie,
    };
  };
  try {
    await requireAdminWriteRateLimited("seo-lecture-mensuelle");
  } catch (e) {
    // La garde reste entière : rien n'est écrit. Session expirée et débit dépassé rendent la saisie ;
    // tout autre refus (droit insuffisant) remonte.
    const motif = e instanceof Error ? e.message : "";
    if (motif === "unauthorized") return rendre("session_expiree");
    if (motif.startsWith("rate_limited")) return rendre("trop_d_envois");
    throw e;
  }
  try {
    const r = await deposerFiche(redis, brutDepuisFormulaire(formData));
    if (!r.ok) return rendre("lecture_refusee", r.erreurs);
  } catch {
    return rendre("lecture_indisponible");
  }
  revalidatePath(base());
  return redirect(`${base()}?onglet=equipe&resultat=lecture_deposee`);
}
