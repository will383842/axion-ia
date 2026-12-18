import "server-only";

/**
 * Les DEVIS du client portés par l'e-mail « questionnaire avant audit » (2026-12-18).
 *
 * UN SEUL e-mail pour le client : au lieu d'un message par devis, le questionnaire peut porter un
 * bloc « Vos devis » (numéro, montant TTC, bouton « Voir et signer en ligne ») et le PDF de chaque
 * devis en pièce jointe.
 *
 * Atomicité (le choix) : tout se passe dans UNE transaction, dans l'ordre de `sendDevisAction` :
 *   1. pour chaque devis, `preparerEnvoiDevis` (verrou, gardes, PDF numéroté, lien de signature) ;
 *   2. la mise en file de l'e-mail, DERNIER effet externe ;
 *   3. SEULEMENT si l'e-mail est parti : `marquerDevisEnvoye` pour chaque devis.
 * Un échec avant l'étape 3 annule la transaction (aucun devis « envoyé ») et révoque les liens de
 * signature créés. Un renvoi du même questionnaire ne rejoue pas un devis déjà envoyé : le garde
 * « brouillon seulement » le refuse, sans rien envoyer.
 *
 * L'aperçu et le test ne font AUCUNE écriture en base : lien factice `#apercu`, PDF filigrané
 * « APERÇU », ni jeton, ni numéro de pièce, ni changement de statut.
 */

import { createHash } from "node:crypto";
import * as Sentry from "@sentry/nextjs";

import { MessagePourWill } from "@/features/dossier-client/message-affichable";
import { prisma } from "@/lib/prisma";
import { enteteObjetR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";
import { resoudreMode } from "@/server/email/outbox-service";
import { marquerDevisEnvoye } from "@/server/qualiopi/devis/marquer-devis-envoye";
import {
  EnvoiRefuse,
  preparerEnvoiDevis,
  type EnvoiDevisPrepare,
  type EtatPreparation,
} from "@/server/qualiopi/devis/preparer-envoi-devis";
import { revoquerTokensDocument } from "@/server/qualiopi/documents/signature/token-document";
import { computeTotauxFacture, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import {
  SELECT_DEVIS_POUR_PDF,
  donneesPdfDevis,
  lireContextePdfDevis,
} from "@/server/qualiopi/documents/donnees-pdf-devis";
import { DevisPdf } from "@/server/qualiopi/documents/templates/devis";
import { avecFiligraneApercu } from "@/server/qualiopi/documents/apercu-filigrane";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import type { DevisAffiche } from "@/lib/email/templates/_questionnaire-blocs";

import { LIMITE_PJ_QUESTIONNAIRE_OCTETS } from "./fiches-jointes";

/** Au plus dix devis par e-mail (le gabarit n'en affiche pas davantage). */
export const DEVIS_MAX = 10;
export const LIEN_APERCU = "#apercu";
const GABARIT = "questionnaire-avant-audit";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DevisJoignable {
  readonly id: string;
  readonly numero: string;
  readonly montantHtCents: number;
}

export interface PieceDevis {
  readonly filename: string;
  readonly r2Key: string;
  readonly contentType: "application/pdf";
  readonly taille: number;
}

/** Identifiants valides (UUID), sans doublon, plafonnés : le reste est ignoré. */
export function idsDevisValides(brutes: readonly unknown[]): string[] {
  const vus = new Set<string>();
  for (const b of brutes) if (typeof b === "string" && UUID.test(b)) vus.add(b.toLowerCase());
  return [...vus].slice(0, DEVIS_MAX);
}

/** Les devis du client que Will peut joindre : brouillons (seuls ceux-là peuvent partir en signature). */
export async function devisJoignables(clientId: string | null): Promise<DevisJoignable[]> {
  if (clientId === null || !UUID.test(clientId)) return [];
  const lignes = await prisma.devis.findMany({
    where: { clientId, statut: "brouillon" },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { id: true, numero: true, montantTotalHtCents: true },
  });
  return lignes.map((d) => ({ id: d.id, numero: d.numero, montantHtCents: d.montantTotalHtCents }));
}

export interface DevisPourApercu {
  readonly joignables: readonly DevisJoignable[];
  readonly coches: readonly string[];
  /** Le bloc « Vos devis » de l'aperçu (lien factice) ; vide si rien n'est coché ou en cas de refus. */
  readonly blocs: readonly DevisAffiche[];
  readonly erreur: string | null;
}

const enTableau = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

/** Ce que la page sait des devis (`pa_devis=<id>`). Rien de coché par défaut. */
export async function devisPourApercu(
  sp: Readonly<Record<string, string | string[] | undefined>>,
  clientId: string | null,
): Promise<DevisPourApercu> {
  const joignables = await devisJoignables(clientId);
  const permis = new Set(joignables.map((d) => d.id));
  const coches = idsDevisValides(enTableau(sp["pa_devis"])).filter((id) => permis.has(id));
  if (coches.length === 0 || clientId === null)
    return { joignables, coches, blocs: [], erreur: null };
  try {
    const { blocs } = await blocsDevisApercu(clientId, coches);
    return { joignables, coches, blocs, erreur: null };
  } catch (e) {
    const erreur =
      e instanceof MessagePourWill
        ? e.message
        : "Les devis n'ont pas pu être préparés : décochez-les.";
    return { joignables, coches, blocs: [], erreur };
  }
}

/** Le montant TTC d'un devis, par les fonctions du PDF (jamais recalculé à part). */
function ttcDesDonnees(data: ReturnType<typeof donneesPdfDevis>): number {
  return computeTotauxFacture(
    data.lignes,
    data.regimeTva,
    data.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD,
  ).totalTtcCents;
}

/**
 * Le bloc « Vos devis » de l'APERÇU : lien factice, montants réels. LECTURE SEULE.
 * Un devis qui n'est pas un brouillon de CE client est refusé (jamais un autre client).
 */
export async function blocsDevisApercu(
  clientId: string,
  ids: readonly string[],
): Promise<{ blocs: DevisAffiche[]; rendus: Array<{ numero: string; data: unknown }> }> {
  const blocs: DevisAffiche[] = [];
  const rendus: Array<{ numero: string; data: unknown }> = [];
  if (ids.length === 0) return { blocs, rendus };
  const devis = await prisma.devis.findMany({
    where: { id: { in: [...ids] }, clientId, statut: "brouillon" },
    select: { ...SELECT_DEVIS_POUR_PDF, id: true, clientId: true },
  });
  if (devis.length !== ids.length) {
    throw new MessagePourWill(
      "Un devis coché n'est plus un brouillon de ce client : rechargez la page.",
    );
  }
  const contexte = await lireContextePdfDevis({ clientId });
  for (const id of ids) {
    const d = devis.find((x) => x.id === id);
    if (!d) continue;
    let data: ReturnType<typeof donneesPdfDevis>;
    try {
      data = donneesPdfDevis(d, contexte, new Date());
    } catch {
      throw new MessagePourWill(
        `Le devis ${d.numero} ne peut pas être affiché : corrigez-le ou décochez-le.`,
      );
    }
    blocs.push({ numero: d.numero, montantTtcCents: ttcDesDonnees(data), lien: LIEN_APERCU });
    rendus.push({ numero: d.numero, data });
  }
  return { blocs, rendus };
}

/**
 * Les PDF d'APERÇU pour « M'envoyer un test » : filigrane « APERÇU », rendus sans pièce numérotée,
 * puis posés dans R2 sous une clé tirée de leur contenu (aucune écriture en base).
 */
export async function pdfApercuDevis(
  rendus: ReadonlyArray<{ numero: string; data: unknown }>,
): Promise<PieceDevis[]> {
  if (rendus.length === 0) return [];
  if (!isR2Configured()) {
    throw new MessagePourWill(
      "Le stockage des fichiers n'est pas configuré ici : les devis ne peuvent pas être joints. Décochez-les pour envoyer sans devis.",
    );
  }
  const pieces: PieceDevis[] = [];
  for (const r of rendus) {
    const element = avecFiligraneApercu(
      DevisPdf({ data: r.data as Parameters<typeof DevisPdf>[0]["data"] }),
    );
    const { buffer } = await renderPdfToBuffer(element);
    const r2Key = `apercu-devis/v1/${createHash("sha256").update(buffer).digest("hex")}.pdf`;
    await uploadToR2(r2Key, buffer, "application/pdf");
    pieces.push({
      filename: `apercu-devis-${r.numero}.pdf`,
      r2Key,
      contentType: "application/pdf",
      taille: buffer.byteLength,
    });
  }
  return pieces;
}

export interface ResultatEnfilage {
  readonly enqueued?: boolean;
  readonly garePourValidation?: boolean;
  readonly outboxId?: string;
}

/**
 * L'ENVOI RÉEL avec devis. `enfiler` reçoit le bloc et les pièces des devis et met l'e-mail en file
 * (le même appel que sans devis). Rend ce que `enfiler` rend ; tout refus lève `MessagePourWill`.
 */
export async function envoyerAvecDevis<R extends ResultatEnfilage>(args: {
  readonly clientId: string;
  readonly ids: readonly string[];
  /** Octets déjà pris par les fiches jointes (la limite totale est partagée). */
  readonly octetsFiches: number;
  readonly enfiler: (devis: DevisAffiche[], pieces: PieceDevis[]) => Promise<R>;
}): Promise<{ resultat: R; envoyes: EnvoiDevisPrepare[] }> {
  const { clientId, ids } = args;
  // Un devis à signer ne part pas dans un e-mail garé à valider : il porterait des liens vivants
  // dans une corbeille. Refus avant toute écriture.
  if ((await resoudreMode(GABARIT, clientId)) === "validation") {
    throw new MessagePourWill(
      "Le questionnaire est réglé « à valider » avant envoi : un devis à signer ne peut pas y être joint. Décochez les devis, ou envoyez-les depuis la fiche du devis.",
    );
  }
  const etats: EtatPreparation[] = [];
  let enfile = false;
  let outboxARefuser: string | undefined;
  try {
    return await prisma.$transaction(
      async (tx) => {
        const envoyes: EnvoiDevisPrepare[] = [];
        for (const id of ids) {
          const etat: EtatPreparation = {
            documentGenereId: null,
            fichierPdfUrl: null,
            jetonCree: false,
            numeroDevis: "",
          };
          etats.push(etat);
          envoyes.push(
            await preparerEnvoiDevis(tx, id, etat, {
              controleContenu: (d) => {
                if (d.clientId !== clientId) {
                  throw new EnvoiRefuse(
                    "Ce devis n'est pas celui de ce client : rien n'est parti.",
                    "autre_client",
                  );
                }
              },
            }),
          );
        }
        // Limite de taille TOTALE (fiches + devis), AVANT l'e-mail.
        const pieces: PieceDevis[] = [];
        for (const e of envoyes) {
          const tete = await enteteObjetR2(e.pdf.r2Key);
          if (tete === null || tete.taille <= 0) {
            throw new EnvoiRefuse(
              `Le PDF du devis ${e.numero} est introuvable : rien n'est parti.`,
              "pdf_introuvable",
            );
          }
          pieces.push({
            filename: e.pdf.nom,
            r2Key: e.pdf.r2Key,
            contentType: "application/pdf",
            taille: tete.taille,
          });
        }
        const total = args.octetsFiches + pieces.reduce((s, p) => s + p.taille, 0);
        if (total > LIMITE_PJ_QUESTIONNAIRE_OCTETS) {
          throw new EnvoiRefuse(
            `Les pièces jointes pèsent ${(total / 1_048_576).toFixed(1).replace(".", ",")} Mo : au plus ${LIMITE_PJ_QUESTIONNAIRE_OCTETS / 1_048_576} Mo sont acceptés. Décochez une fiche ou un devis. Rien n'est parti.`,
            "pj_trop_lourdes",
          );
        }
        // DERNIER effet externe, AVANT toute écriture « envoyé ».
        const affiches: DevisAffiche[] = envoyes.map((e) => ({
          numero: e.numero,
          montantTtcCents: e.montantTtcCents,
          lien: e.lienSignature,
        }));
        const resultat = await args.enfiler(affiches, pieces);
        if (resultat.garePourValidation === true) {
          outboxARefuser = resultat.outboxId;
          throw new EnvoiRefuse(
            "L'e-mail a été retenu pour validation : les devis n'ont pas été envoyés. Rien n'est parti.",
            "regle_changee",
          );
        }
        if (resultat.enqueued !== true) {
          throw new EnvoiRefuse(
            "L'e-mail n'est pas parti : les devis n'ont pas été envoyés.",
            "non_parti",
          );
        }
        enfile = true;
        // Parti : SEULEMENT maintenant, les devis passent « envoyé ».
        for (const e of envoyes) {
          await marquerDevisEnvoye(tx, {
            devisId: e.devisId,
            clientId,
            numero: e.numero,
            updatedAt: e.devis.updatedAt,
            pdfCle: e.pdfCle,
            documentGenereId: e.pieceId,
            replacesDevisId: e.devis.replacesDevisId,
            replacesDevis: e.devis.replacesDevis,
          });
        }
        return { resultat, envoyes };
      },
      { maxWait: 5_000, timeout: 120_000 },
    );
  } catch (err) {
    if (enfile) {
      // L'e-mail est déjà en file : on ne révoque rien (le client a ses liens), on alerte. Aucun lien ni adresse.
      Sentry.captureMessage(
        "Questionnaire : e-mail avec devis enfilé mais devis non marqués envoyés : vérifier les devis du client.",
        { level: "error", tags: { action: "questionnaire.devis.apres_courriel" } },
      );
      throw new MessagePourWill(
        "L'e-mail est parti, mais les devis n'ont pas pu être marqués envoyés. Ne renvoyez pas : prévenez le support technique.",
      );
    }
    // Rien n'est parti : les liens de signature créés (hors transaction) sont révoqués.
    if (outboxARefuser !== undefined) {
      try {
        await prisma.emailOutbox.updateMany({
          where: { id: outboxARefuser, statut: "a_valider" },
          data: {
            statut: "refuse",
            refuseAt: new Date(),
            refuseMotif: "Devis non envoyés (questionnaire retenu pour validation)",
          },
        });
      } catch (e) {
        Sentry.captureException(e, { tags: { action: "questionnaire.devis.refus_corbeille" } });
      }
    }
    for (const etat of etats) {
      if (!etat.jetonCree || etat.documentGenereId === null) continue;
      try {
        await revoquerTokensDocument({
          documentGenereId: etat.documentGenereId,
          motif: "Envoi annulé : rien n'est parti",
        });
      } catch (e) {
        Sentry.captureException(e, { tags: { action: "questionnaire.devis.revocation" } });
      }
    }
    if (err instanceof EnvoiRefuse) throw new MessagePourWill(err.message);
    throw err;
  }
}
