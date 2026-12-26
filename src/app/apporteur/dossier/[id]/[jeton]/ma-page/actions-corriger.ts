/**
 * « Corriger un texte » dans l'aperçu (B2c2). Lien du dossier revérifié, fiche `en_apercu` seulement.
 * Ajout seulement : chaque correction est une nouvelle ligne `personne` ; `origine` et `amelioree` ne sont jamais touchées.
 * Aucun texte dans les journaux.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { redirect } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { ecrireTexte } from "@/server/equipe/textes/ecrire";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";

import { maxDeQuestion, questionsCorrigeables } from "./questions-corrigeables";

const txt = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
};
const segment = (v: string): string => encodeURIComponent(v.slice(0, 200));
// Les retours à la ligne des navigateurs (CRLF) ne comptent pas comme une modification.
const normaliser = (s: string): string => s.replace(/\r\n/g, "\n").trim();

export async function corrigerTextesAction(fd: FormData): Promise<void> {
  const id = txt(fd, "id");
  const jeton = txt(fd, "jeton");
  const base = `/apporteur/dossier/${segment(id)}/${segment(jeton)}/ma-page`;
  if (!id || !jeton || id.toLowerCase() === ID_DOSSIER_EXEMPLE) redirect(base);

  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) redirect(base);
  if (!(await pageEquipeDemandable(dossier)) || !(await maPageV2Active())) redirect(base);

  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossier.id },
    select: { id: true, status: true },
  });
  if (!fiche || fiche.status !== "en_apercu") redirect(base);

  // « Voir en tant que » un apporteur réel : corriger ses textes reste son geste.
  if (await refusActeEnEmprunt(dossier.id, jeton, "correction_ma_page")) {
    redirect(`${base}?e=emprunt`);
  }
  // Même choix que le brouillon : une panne du compteur laisse passer, la saisie n'est pas perdue.
  // Au-delà de la limite horaire, en revanche, la saisie est refusée et perdue.
  const debit = await checkRateLimit(`apporteur-page-corriger:id:${dossier.id}`, {
    limit: 30,
    windowSec: 3600,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) redirect(`${base}/corriger?corriger=limite`);

  const enVigueur = await lireTextesEnVigueur(fiche.id);
  let refus = false;
  for (const question of questionsCorrigeables()) {
    const brut = fd.get(`q_${question}`);
    if (typeof brut !== "string") continue;
    const texte = normaliser(brut);
    const actuel = enVigueur[question]?.texte;
    if (texte === "" || actuel === undefined || texte === normaliser(actuel)) continue;
    const max = maxDeQuestion(question);
    if (max !== null && texte.length > max) {
      refus = true;
      continue;
    }
    await ecrireTexte({
      memberId: fiche.id,
      section: question,
      version: "personne",
      texte,
      auteur: "personne",
    });
  }
  redirect(
    `/apporteur/dossier/${segment(dossier.id)}/${segment(jeton)}/ma-page/apercu${refus ? "?corriger=trop_long" : ""}`,
  );
}
