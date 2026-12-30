/**
 * Lecture du devis présenté au signataire sur le canal A.
 *
 * 🔴 Ce module existe pour que l'écran de signature montre CE QUI EST SIGNÉ.
 * C'est le défaut exact que la bascule du 2026-07-30 corrige : le circuit
 * précédent affichait au signataire un formulaire à trois champs pendant que le
 * détail dormait dans une pièce jointe.
 *
 * ⚠️ Lecture SEULE, et volontairement pauvre : elle ne rend que ce qui doit être
 * affiché. Pas de contact, pas d'adresse, pas d'historique commercial — un lien
 * public ne doit exposer que la pièce qu'il sert à signer.
 *
 * Node runtime (Prisma). Stub-aware pour le build SSG.
 */

import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import {
  lirePhotoDevis,
  totauxDepuisPhoto,
} from "@/server/qualiopi/documents/signature/photo-devis";
import { mentionTva } from "@/server/qualiopi/legal/tva";
import { devisClassiqueDansSaValidite } from "@/server/qualiopi/devis/date-validite";

export interface LigneDevisAffichee {
  designation: string;
  quantite: number;
  prixUnitaireHtLisible: string;
  totalHtLisible: string;
}

export interface DevisASigner {
  devisId: string;
  numero: string;
  dateValiditeLisible: string;
  /**
   * Date de validité IMPRIMÉE sur le PDF, lue en chaîne brute dans la photo de la pièce
   * (`metadata.renderData.data.dateValidite`) ; `null` si la photo est ancienne ou illisible.
   * Elle diffère de `dateValiditeLisible` quand la validité a été prolongée après l'envoi.
   */
  dateValiditeImprimee: string | null;
  clientRaisonSociale: string;
  lignes: LigneDevisAffichee[];
  totalHtLisible: string;
  totalTtcLisible: string;
  mentionTva: string | null;
  /**
   * Conditions particulières figées avec la pièce signée. Lues UNIQUEMENT dans la photo
   * (`renderData.data`), jamais dans la colonne `Devis.conditionsParticulieres` : le client
   * signe ce que le PDF imprimait, pas ce que le brouillon dit aujourd'hui.
   */
  conditionsParticulieres: string | null;
  /**
   * Phrase de primauté figée avec la pièce, lue UNIQUEMENT dans la photo ; `null` = aucune
   * (drapeau de validation faux au moment de l'envoi, ou photo antérieure).
   */
  phrasePrimaute: string | null;
  /**
   * `true` quand la photo de la pièce est absente ou illisible. Aucun recalcul
   * de repli : les lignes sont vides et les totaux sont des chaînes vides.
   */
  chiffrageIndisponible: boolean;
  /** `true` si le devis n'est plus dans un état où une signature a du sens. */
  statutBloquant: "deja_accepte" | "expire" | "refuse" | "brouillon" | null;
}

/**
 * Date de validité telle que le PDF l'a imprimée : chaîne brute de
 * `metadata.renderData.data.dateValidite`. Lecture à part de `lirePhotoDevis` (dont le schéma ne
 * garde pas ce champ). `null` si absente, vide ou de forme inattendue.
 */
export function lireDateValiditeImprimee(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const renderData = (metadata as Record<string, unknown>)["renderData"];
  if (typeof renderData !== "object" || renderData === null) return null;
  const data = (renderData as Record<string, unknown>)["data"];
  if (typeof data !== "object" || data === null) return null;
  const valeur = (data as Record<string, unknown>)["dateValidite"];
  return typeof valeur === "string" && valeur.trim() !== "" ? valeur : null;
}

/**
 * Date de validité formatée COMME LE PDF l'imprime (`toLocaleDateString("fr-FR")`, fuseau du
 * serveur). À utiliser pour comparer à `lireDateValiditeImprimee` : un autre format (fuseau de
 * Paris) ferait afficher à tort une « prolongation » près de minuit.
 */
export function formaterDateValiditeCommePdf(date: Date): string {
  return date.toLocaleDateString("fr-FR");
}

/** `true` si la date imprimée sur le PDF scellé diffère de la validité en cours (prolongée). */
export function validiteProlongeeDepuisPdf(
  dateImprimee: string | null,
  dateValidite: Date,
): boolean {
  return dateImprimee !== null && dateImprimee !== formaterDateValiditeCommePdf(dateValidite);
}

function eur(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

/**
 * Charge le devis rattaché à une pièce, tel qu'il doit être présenté au client.
 *
 * `null` si aucun devis ne porte cette pièce — cas anormal qui doit se traduire
 * par un 404, jamais par un écran de signature vide.
 *
 * 🔴 Lignes, régime et taux de TVA, totaux, mention et raison sociale viennent
 * de la PHOTO de la pièce (`DocumentGenere.metadata.renderData.data`), jamais de
 * la configuration courante ni de `Devis.lignes` : le client signe le PDF rendu
 * depuis cette photo, la page doit montrer les mêmes montants. Photo absente ou
 * illisible : `chiffrageIndisponible`, sans AUCUN recalcul de repli.
 */
export async function lireDevisASigner(documentGenereId: string): Promise<DevisASigner | null> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return null;

  const devis = await prisma.devis.findFirst({
    where: { documentGenereId },
    select: {
      id: true,
      numero: true,
      statut: true,
      offre: true,
      dateValidite: true,
      montantTotalHtCents: true,
      client: { select: { raisonSociale: true } },
      documentGenere: {
        select: {
          metadata: true,
          signatures: {
            where: { partie: "client", revokedAt: null },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  if (devis === null) return null;

  const snap = lirePhotoDevis(devis.documentGenere?.metadata);

  let lignes: LigneDevisAffichee[] = [];
  let totalHtLisible = "";
  let totalTtcLisible = "";
  let mention: string | null = null;
  let clientRaisonSociale = devis.client.raisonSociale;

  if (snap !== null) {
    const totaux = totauxDepuisPhoto(snap);
    lignes = snap.lignes.map((l) => ({
      designation: l.designation,
      quantite: l.quantite,
      prixUnitaireHtLisible: eur(l.prixUnitaireHtCents),
      totalHtLisible: eur(Math.round(l.quantite * l.prixUnitaireHtCents)),
    }));
    totalHtLisible = eur(totaux.totalHtCents);
    totalTtcLisible = eur(totaux.totalTtcCents);
    mention = mentionTva(snap.regimeTva);
    clientRaisonSociale = snap.client?.raisonSociale ?? clientRaisonSociale;
    // Contrôle de cohérence : on affiche la photo quoi qu'il arrive, on signale l'écart.
    // Seulement pour un devis CLASSIQUE (`offre` nul) encore `envoye` : un devis à
    // formules a un `montantTotalHtCents` posé à l'acceptation sur le choix du client,
    // et un devis déjà accepté a pu être mis à jour depuis — l'écart y est normal.
    if (
      devis.offre === null &&
      devis.statut === "envoye" &&
      totaux.totalHtCents !== devis.montantTotalHtCents
    ) {
      Sentry.captureMessage("devis-signature: HT de la photo ≠ Devis.montantTotalHtCents", {
        level: "warning",
        tags: { module: "devis-signature" },
      });
    }
  }

  // 🔴 Un devis qui n'est pas `envoye` ne doit pas se signer, et le dire est
  // plus utile que de laisser `signerDocument` refuser plus loin sur un motif
  // que le client ne comprendrait pas.
  //
  // `expire` vaut aussi pour un devis CLASSIQUE dont le dernier jour de validité est passé,
  // même si le passage d'expiration n'a pas encore posé le statut (la durée du lien a un
  // plancher de 48 h). Jamais pour qui a déjà signé : sa relecture reste ouverte. Les devis à
  // formules ont leur propre garde, dans la page et le service.
  const perime =
    devis.statut === "envoye" &&
    devis.offre === null &&
    (devis.documentGenere?.signatures?.length ?? 0) === 0 &&
    devis.dateValidite != null &&
    !devisClassiqueDansSaValidite(devis.dateValidite, new Date());

  const statutBloquant: DevisASigner["statutBloquant"] =
    devis.statut === "accepte" || devis.statut === "transforme_convention"
      ? "deja_accepte"
      : devis.statut === "expire" || perime
        ? "expire"
        : devis.statut === "refuse"
          ? "refuse"
          : devis.statut === "brouillon"
            ? "brouillon"
            : null;

  return {
    devisId: devis.id,
    numero: devis.numero,
    dateValiditeLisible: formaterDateValiditeCommePdf(devis.dateValidite),
    dateValiditeImprimee: lireDateValiditeImprimee(devis.documentGenere?.metadata),
    clientRaisonSociale,
    lignes,
    totalHtLisible,
    totalTtcLisible,
    mentionTva: mention,
    conditionsParticulieres: snap?.conditionsParticulieres?.trim()
      ? snap.conditionsParticulieres
      : null,
    phrasePrimaute: snap?.phrasePrimaute?.trim() ? snap.phrasePrimaute : null,
    chiffrageIndisponible: snap === null,
    statutBloquant,
  };
}
