/**
 * Accusé de réception du formulaire de contact — la charge utile, et l'envoi
 * DIFFÉRÉ quand la demande annonce des pièces jointes (2026-10-15).
 *
 * Sans pièce jointe, rien ne change : l'action envoie l'accusé tout de suite.
 *
 * Avec pièces jointes, les fichiers partent du navigateur vers R2 APRÈS la
 * demande : l'accusé, qui dit « N pièces bien reçues », attend donc qu'elles
 * soient contrôlées. Deux chemins le déclenchent, et un seul suffit :
 *   - la fin de l'envoi, par le navigateur (`finaliserPiecesJointesAction`) ;
 *   - le nettoyage horaire, si la personne a fermé l'onglet en route
 *     (`nettoyerPiecesJointesContact`).
 * La clé d'idempotence (`accuse-contact-<id>`) garantit qu'il ne part qu'une fois.
 *
 * Le gabarit est celui que l'action a choisi (`emailTemplateFor`), rangé dans
 * `details.accuseDiffere` à l'écriture de la demande : le différé ne re-décide
 * rien. Les données viennent de la demande en base (déchiffrées ici), jamais
 * du navigateur — sinon n'importe qui ferait partir notre accusé vers
 * n'importe quelle adresse.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { ENTITE_MESSAGE, GABARITS_ACCUSE_MESSAGE } from "@/lib/contact/accuse-attendu";
import { lireIdentiteDetails } from "@/server/contact/identite-contact";
import { enqueueEmail } from "@/server/queue/queues";
import type { EmailJobName } from "@/server/queue/types";
import { accordDe } from "@/lib/equipe/depuis-membre";
import { depuisEmailEquipe } from "@/server/equipe/demandes/depuis";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { instantRappelAxion, jourRappelEmail } from "@/lib/equipe/jour-rappel";
import { instantRappelRegimeAppel } from "./jour-rappel-regime-appel";
import { REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";

/** Clé de `Submission.details` qui porte le gabarit d'un accusé différé. */
export const CLE_ACCUSE_DIFFERE = "accuseDiffere";

/** [E2] Ce que l'accusé fusionné sait de la page d'où vient la demande (aucune coordonnée). */
export interface EquipeAccuse {
  readonly prenom: string;
  readonly accord?: "f" | "m";
  readonly informe: boolean;
  readonly rappelSouhaite: boolean;
  /** Chaîne complète, ex. `equipe-marie-lyon-email`. */
  readonly depuis: string;
  /** [DEM-1h] Jour de Paris où Axion-IA.com rappelle, ex. `lundi 7 décembre` ; absent = texte actuel. */
  readonly rappelLe?: string;
}

export interface DonneesAccuseContact {
  readonly nom: string;
  readonly submissionId: string;
  readonly companyName?: string | null | undefined;
  readonly type: string;
  readonly subType?: string | null | undefined;
  readonly size?: string | null | undefined;
  readonly industry?: string | null | undefined;
  readonly piecesJointesRecues?: number | undefined;
  /** Salutation : facultatifs (ancienne demande, ancien formulaire). */
  readonly civilite?: string | null | undefined;
  readonly prenom?: string | null | undefined;
  readonly nomFamille?: string | null | undefined;
  /** [E2] Demande venue de la page d'un collaborateur. */
  readonly equipe?: EquipeAccuse | undefined;
}

/** La charge utile de l'accusé — UNE forme, pour l'envoi immédiat et le différé. */
export function payloadAccuseContact(d: DonneesAccuseContact): Record<string, unknown> {
  return {
    // Reste dans la charge : l'ancien worker (déployé avant l'app) en a besoin.
    // Les gabarits ne s'en servent plus pour saluer.
    contactName: d.nom,
    ...(d.civilite ? { civilite: d.civilite } : {}),
    ...(d.prenom ? { prenom: d.prenom } : {}),
    ...(d.nomFamille ? { nomFamille: d.nomFamille } : {}),
    submissionId: d.submissionId,
    // `quote-request-received` s'en sert dans sa phrase d'accroche. Sans
    // lui, le gabarit affichait « votre demande de devis pour undefined ».
    ...(d.companyName ? { companyName: d.companyName } : {}),
    type: d.type,
    subType: d.subType ?? undefined,
    // Champs hérités utilisés par les templates existants (audit-confirmed,
    // implementation-confirmed, contact-confirmed) — non bloquant si absent.
    size: d.size ?? undefined,
    industry: d.industry ?? undefined,
    auditType: d.subType ?? undefined,
    // « N pièce(s) jointe(s) bien reçue(s) » dans l'accusé (2026-10-15).
    ...(d.piecesJointesRecues && d.piecesJointesRecues > 0
      ? { piecesJointesRecues: d.piecesJointesRecues }
      : {}),
    // Un ancien worker ignore ce champ et envoie le texte actuel : rien de faux.
    ...(d.equipe ? { equipe: d.equipe } : {}),
  };
}

/** Accord de la personne (réponse « collaboratrice / collaborateur »), ou rien. */
export async function accordDuMembre(memberId: string): Promise<"f" | "m" | undefined> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { id: memberId },
      select: { categoryAnswers: true },
    });
    const a = m ? accordDe({ categoryAnswers: m.categoryAnswers }) : "n";
    return a === "f" || a === "m" ? a : undefined;
  } catch {
    return undefined;
  }
}

/**
 * [E2] Reconstruit `equipe` depuis la demande en base (accusé différé). Ligne absente ou erreur :
 * `undefined`, donc le texte actuel.
 */
async function equipeDepuisLaDemande(
  submissionId: string,
  recueAt: Date,
): Promise<EquipeAccuse | undefined> {
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { submissionId },
      select: {
        memberId: true,
        rappelSouhaite: true,
        transmiseAt: true,
        informe: true,
        regime: true,
        promesseClientAt: true,
      },
    });
    if (!d) return undefined;
    const m = await prisma.teamMember.findUnique({
      where: { id: d.memberId },
      select: { firstName: true, slug: true, categoryAnswers: true },
    });
    if (!m || !m.firstName) return undefined;
    const a = accordDe({ categoryAnswers: m.categoryAnswers });
    const informe = d.transmiseAt !== null;
    // [DEM-1h] Le jour promis part de la réception de la demande, pas de l'envoi différé. La fenêtre
    // de 4 h compte pour une demande AVEC coordonnées, transmise ou pas encore (jamais pour #17).
    // [D10] Sous le régime « garde + appel », le jour vient de l'heure annoncée au client, écrite sur la ligne ;
    // sans elle, aucun jour. Régime ancien : calcul inchangé.
    let rappelLe: string | undefined;
    if (d.rappelSouhaite && (await fenetreRappelAllumee())) {
      if (d.regime === REGIME_APPEL_V4) {
        rappelLe = d.promesseClientAt
          ? jourRappelEmail(instantRappelRegimeAppel(d.promesseClientAt))
          : undefined;
      } else {
        rappelLe = jourRappelEmail(instantRappelAxion(recueAt, d.informe === "avec_coordonnees"));
      }
    }
    return {
      prenom: m.firstName,
      ...(a === "f" || a === "m" ? { accord: a } : {}),
      informe,
      // Sans coordonnées, l'apporteur ne voit pas le souhait de rappel : l'accusé ne dit pas qu'il en est informé.
      rappelSouhaite: d.rappelSouhaite && d.informe === "avec_coordonnees",
      depuis: depuisEmailEquipe(m.slug),
      ...(rappelLe ? { rappelLe } : {}),
    };
  } catch {
    return undefined;
  }
}

/** `equipe.fenetre_rappel` : illisible = éteint. */
export async function fenetreRappelAllumee(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif("equipe.fenetre_rappel");
  } catch {
    return false;
  }
}

function texte(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/**
 * Envoie l'accusé différé d'une demande, avec le nombre de pièces REÇUES.
 * Rend `false` (et n'envoie rien) si la demande n'attendait pas d'accusé
 * différé, est à la corbeille, ou n'a plus d'adresse lisible.
 */
export async function envoyerAccuseDiffere(submissionId: string): Promise<boolean> {
  const sub = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: {
      contactName: true,
      contactEmail: true,
      locale: true,
      companyName: true,
      sector: true,
      employeesCount: true,
      details: true,
      deletedAt: true,
      submittedAt: true,
    },
  });
  if (!sub || sub.deletedAt) return false;
  const details =
    sub.details && typeof sub.details === "object" && !Array.isArray(sub.details)
      ? (sub.details as Record<string, unknown>)
      : {};
  const gabarit = texte(details[CLE_ACCUSE_DIFFERE]);
  if (!gabarit || !(GABARITS_ACCUSE_MESSAGE as readonly string[]).includes(gabarit)) return false;

  const email = decryptPii(sub.contactEmail);
  if (!isDecryptedEmailUsable(email)) return false;

  const recues = await prisma.submissionAttachment.count({
    where: { submissionId, statut: { in: ["recue", "quarantaine"] } },
  });
  const type = texte(details["unifiedType"]) ?? "autre";
  const identite = lireIdentiteDetails(details);
  const equipe = details["equipe"]
    ? await equipeDepuisLaDemande(submissionId, sub.submittedAt ?? new Date())
    : undefined;
  const res = await enqueueEmail(
    gabarit as EmailJobName,
    email,
    sub.locale === "en" ? "en" : "fr",
    payloadAccuseContact({
      nom: decryptPii(sub.contactName) ?? "",
      submissionId,
      companyName: sub.companyName && sub.companyName !== "—" ? sub.companyName : null,
      type,
      subType: texte(details["subType"]),
      size: sub.employeesCount,
      industry: sub.sector,
      piecesJointesRecues: recues,
      civilite: identite.civilite,
      prenom: identite.prenom,
      nomFamille: identite.nomFamille,
      equipe,
    }),
    {
      entityType: ENTITE_MESSAGE,
      entityId: submissionId,
      // Idempotence : la fin d'envoi ET le nettoyage peuvent l'appeler.
      jobId: `accuse-contact-${submissionId}`,
    },
  );
  return res.enqueued;
}
