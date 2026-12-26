/**
 * « Redemander une mise en forme » dans « Ma page web » (RED-3). Lien du dossier revérifié, fiche en
 * aperçu seulement, trois demandes par mois (mois de Paris) et 10 minutes entre deux demandes :
 * limites tenues ICI, côté serveur.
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
import { demanderAmelioration } from "@/server/equipe/textes/demander";
import {
  ATTENTE_ENTRE_DEMANDES_MIN,
  REDEMANDES_MA_PAGE_PAR_MOIS,
  debutDuMoisParis,
} from "@/server/equipe/textes/plafonds";

const txt = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
};
const segment = (v: string): string => encodeURIComponent(v.slice(0, 200));

export async function redemanderAmeliorationAction(fd: FormData): Promise<void> {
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

  // « Voir en tant que » un apporteur réel : redemander une mise en forme reste son geste.
  if (await refusActeEnEmprunt(dossier.id, jeton, "redemande_ma_page")) {
    redirect(`${base}?e=emprunt`);
  }

  const maintenant = new Date();
  const ceMois = await prisma.teamPageAmelioration.count({
    where: {
      memberId: fiche.id,
      nature: "amelioration",
      origineDemande: "redemande_ma_page",
      creeLe: { gte: debutDuMoisParis(maintenant) },
    },
  });
  if (ceMois >= REDEMANDES_MA_PAGE_PAR_MOIS) redirect(`${base}?amelioration=limite`);

  const derniere = await prisma.teamPageAmelioration.findFirst({
    where: { memberId: fiche.id, nature: "amelioration", origineDemande: "redemande_ma_page" },
    orderBy: { creeLe: "desc" },
    select: { creeLe: true },
  });
  if (
    derniere &&
    maintenant.getTime() - derniere.creeLe.getTime() < ATTENTE_ENTRE_DEMANDES_MIN * 60_000
  ) {
    redirect(`${base}?amelioration=attente`);
  }

  const r = await demanderAmelioration({
    memberId: fiche.id,
    origine: "redemande_ma_page",
    demandePar: "personne",
  });
  redirect(
    `${base}?amelioration=${r.ok ? "lancee" : r.motif === "eteint" ? "eteinte" : "indisponible"}`,
  );
}
