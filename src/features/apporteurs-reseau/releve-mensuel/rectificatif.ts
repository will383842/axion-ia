/**
 * Relevé mensuel des apporteurs : RELEVÉ RECTIFICATIF (lot 4b, plan § 2.4 et § 6.5).
 *
 * Un relevé envoyé ne change jamais (trigger SQL) : une erreur se corrige par un rectificatif,
 * ligne NEUVE `rang = max + 1`, numéro `<origine>-Rk`, lien `rectifieId`, mention « Rectifie le
 * relevé n° … du … » sur le PDF. L'original reste intact. Le rectificatif est créé `prepare` et
 * N'EST PAS ENVOYÉ ici : aucun envoi sans le clic du dirigeant (le bouton global ne vise que
 * `rang = 0`). Aucun montant recalculé hors de `calcul.ts`.
 */
import { prisma } from "@/lib/prisma";

import { euros } from "../regles";
import { calculerReleve } from "./calcul";
import { empreinteControle } from "./empreinte";
import { lireEntreeReleve } from "./lecture";
import { formaterNumeroReleve } from "./numerotation";
import { rendreEtStockerPdfReleve } from "./pdf";
import { bornesPeriode } from "./periode";
import { cleR2Releve, colonnesDeContenu, entetePdf } from "./preparation";
import type { ContenuReleveV1 } from "./types";

export type ResultatRectificatif =
  { ok: true; id: string; numero: string } | { ok: false; message: string };

const refus = (message: string): ResultatRectificatif => ({ ok: false, message });

export const numeroRectificatif = (numeroOrigine: string, rang: number): string => {
  const m = /^REL-(\d{4}-\d{2})-(\d{4})$/.exec(numeroOrigine);
  if (!m || rang < 1) throw new Error(`numéro d'origine invalide : ${numeroOrigine}`);
  return formaterNumeroReleve(m[1]!, Number(m[2]), rang);
};

export const MESSAGE_REPRISE_DETACHEE =
  "Une reprise a été détachée après ce relevé : le montant en attente de ce mois ne peut plus être recalculé automatiquement. Vérifiez-le à la main.";
/**
 * Une reprise de l'apporteur a-t-elle été détachée de son autofacture depuis la coupure
 * (`libererReprisesBloquees`, tracé au journal) ? Le recalcul ne la verrait plus sur la pièce.
 * Une reprise dont l'avoir est émis à la coupure ou après n'a jamais compté dans le mois (même borne
 * que `calcul.ts`) : son détachement est sans effet. Pièce d'avoir inconnue : elle reste retenue.
 */
async function repriseDetacheeDepuis(apporteurId: string, coupure: Date): Promise<boolean> {
  // Une reprise détachée garde son numéro d'avoir : la recherche au journal suit l'index de la cible.
  const reprises = await prisma.commissionApporteur.findMany({
    where: { apporteurId, avoirNumero: { not: null } },
    select: { id: true, avoirNumero: true },
  });
  if (reprises.length === 0) return false;
  const posterieurs = await prisma.pieceAutofactureApporteur.findMany({
    where: {
      apporteurId,
      numero: { in: reprises.flatMap((r) => (r.avoirNumero ? [r.avoirNumero] : [])) },
      emiseAt: { gte: coupure },
    },
    select: { numero: true },
  });
  const horsMois = new Set(posterieurs.map((p) => p.numero));
  const comptees = reprises.filter((r) => !r.avoirNumero || !horsMois.has(r.avoirNumero));
  if (comptees.length === 0) return false;
  const trace = await prisma.activityLog.findFirst({
    where: {
      targetType: "commission_apporteur",
      targetId: { in: comptees.map((r) => r.id) },
      action: "commission_apporteur.reprise_liberee",
      createdAt: { gte: coupure },
    },
    select: { id: true },
  });
  return trace !== null;
}

/**
 * Message de refus si le recalcul montre moins de lignes en attente d'autofacture (nombre ou total)
 * que l'origine, sinon `null`.
 */
function refusAttentesPerdues(
  origine: ContenuReleveV1 | null,
  recalcul: ContenuReleveV1,
): string | null {
  const avant = origine?.report?.enAttenteAutofacture ?? [];
  const apres = recalcul.report.enAttenteAutofacture;
  const total = (ls: typeof apres) => ls.reduce((s, l) => s + l.montantHtCents, 0);
  const manquantes = avant.length - apres.length;
  let constat: string;
  if (manquantes === 1) {
    constat = "1 ligne en attente à cette date ne l'est plus (annulée ou facturée depuis).";
  } else if (manquantes > 1) {
    constat = `${manquantes} lignes en attente à cette date ne le sont plus (annulées ou facturées depuis).`;
  } else if (total(apres) < total(avant)) {
    constat = `Le montant en attente à cette date a baissé depuis (de ${euros(total(avant))} à ${euros(total(apres))} HT).`;
  } else {
    return null;
  }
  return `${constat} Ce relevé ne peut pas être rectifié automatiquement. Vérifiez-le à la main.`;
}

/**
 * Établit le rectificatif de la version ENVOYÉE la plus récente de la période, à partir des
 * données d'aujourd'hui, bornées par la coupure fixe de la période.
 */
export async function etablirRectificatif(
  releveId: string,
  maintenant: Date = new Date(),
): Promise<ResultatRectificatif> {
  const cible = await prisma.releveMensuelApporteur.findUnique({
    where: { id: releveId },
    select: {
      id: true,
      numero: true,
      apporteurId: true,
      periode: true,
      rang: true,
      statut: true,
      contenu: true,
      envoyeAt: true,
      prepareAt: true,
    },
  });
  if (!cible) return refus("Relevé inconnu.");
  // Un relevé `echec` (pris pour envoi, jamais parti) ne revient pas à `prepare` (trigger) : si ses
  // données ont changé, il se traite lui aussi par un rectificatif.
  if (cible.statut !== "envoye" && cible.statut !== "echec") {
    return refus("Seul un relevé envoyé ou en échec se rectifie : un relevé préparé se recalcule.");
  }
  const versions = await prisma.releveMensuelApporteur.findMany({
    where: { apporteurId: cible.apporteurId, periode: cible.periode },
    orderBy: { rang: "desc" },
    select: { id: true, numero: true, rang: true, statut: true, contenu: true },
  });
  const derniere = versions[0];
  if (!derniere || derniere.id !== cible.id) {
    return refus(
      derniere && derniere.statut !== "envoye" && derniere.statut !== "echec"
        ? "Un rectificatif est déjà en préparation pour cette période."
        : "Rectifiez la version la plus récente de la période.",
    );
  }
  const origine = versions.find((v) => v.rang === 0);
  if (!origine) return refus("Relevé d'origine introuvable.");

  if (await repriseDetacheeDepuis(cible.apporteurId, bornesPeriode(cible.periode).coupure)) {
    return refus(MESSAGE_REPRISE_DETACHEE);
  }

  const entree = await lireEntreeReleve(cible.apporteurId, cible.periode, maintenant);
  const { contenu } = calculerReleve(entree);
  const attentes = refusAttentesPerdues(
    origine.contenu as unknown as ContenuReleveV1 | null,
    contenu,
  );
  if (attentes) return refus(attentes);
  if (
    empreinteControle(contenu) === empreinteControle(cible.contenu as unknown as ContenuReleveV1)
  ) {
    return refus("Aucun changement depuis le relevé envoyé : rien à rectifier.");
  }

  const rang = derniere.rang + 1;
  const numero = numeroRectificatif(origine.numero, rang);
  const colonnes = colonnesDeContenu(contenu);
  let id: string;
  try {
    const ligne = await prisma.releveMensuelApporteur.create({
      data: {
        numero,
        apporteurId: cible.apporteurId,
        periode: cible.periode,
        rang,
        rectifieId: cible.id,
        coupureAt: new Date(contenu.coupureAt),
        prepareAt: maintenant,
        ...colonnes,
      },
      select: { id: true },
    });
    id = ligne.id;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2002") {
      return refus("Un rectificatif existe déjà pour cette période.");
    }
    throw err;
  }
  const pdf = await rendreEtStockerPdfReleve(
    contenu,
    cleR2Releve(cible.apporteurId, numero, colonnes.empreinteSha256),
    await entetePdf(cible.apporteurId, numero, {
      numero: cible.numero,
      date: (cible.envoyeAt ?? cible.prepareAt).toISOString().slice(0, 10),
      // Un relevé `echec` n'est jamais arrivé chez l'apporteur : on ne parle pas d'un « rectificatif ».
      ...(cible.statut === "echec" ? { jamaisRecu: true } : {}),
    }),
  );
  await prisma.releveMensuelApporteur.updateMany({
    where: { id, statut: "prepare" },
    data: { pdfR2Key: pdf.r2Key, pdfSha256: pdf.sha256 },
  });
  return { ok: true, id, numero };
}
