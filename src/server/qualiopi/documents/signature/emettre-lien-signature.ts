/**
 * Émission d'un lien de signature — le SERVICE (lot S6a, b).
 *
 * L'action `emettreLienSignatureAction` (console) n'en est plus qu'une
 * enveloppe : elle authentifie, garde le rôle, puis appelle ce service avec
 * l'ACTEUR identifié. Toute autre porte (campagne de relance, parcours
 * formateur) passera par ici, avec ses gardes — rôle excepté, qui est
 * l'affaire de l'appelant — plutôt que de les recopier.
 *
 * 🔴 L'identité du signataire est résolue ICI, depuis la BASE, et figée dans
 * la ligne de jeton. Aucune identité n'est acceptée en argument, et il ne faut
 * pas en ajouter : laisser saisir le nom et l'adresse du signataire reviendrait
 * à sceller « ce que l'organisme a bien voulu déclarer ». Quand l'identité
 * n'est pas résolvable, on REFUSE en disant ce qui manque.
 *
 * | Partie | Source |
 * | --- | --- |
 * | `client` | `Client.contactNom/Email/Fonction` |
 * | `beneficiaire` | `Trainee.prenom/nom/email/fonction` |
 * | `financeur` | `DossierFinancement.financeurContact*` (grain du DOSSIER) |
 * | `sous_traitant` (organisme) | `SousTraitant.contact*` |
 * | `sous_traitant` (formateur indépendant, S6a j) | `Trainer` au statut `sous_traitant` |
 *
 * Node runtime (Prisma, en-têtes de requête).
 */

import {
  PARTIES_DESTINATAIRES_CONVENTION,
  TYPES_CONVENTION,
} from "@/server/qualiopi/recueil/constantes";
import { garderEnvoiConvention } from "@/server/qualiopi/recueil/garde-convention";
import { capturerException } from "@/lib/observability/sentry-capture";
import { headers } from "next/headers";
import { z } from "zod";
import { ipVisiteurOuNull } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { publicUrl } from "@/lib/public-url";
import { hashIp } from "@/lib/security/ip-hash";
import { journaliser } from "@/server/journal/journaliser";
import type { AdminSession } from "@/server/actions/knowledge/_guards";
import { logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import type { PartieSignataire } from "./document-signature-hash";
import { circuitPour } from "./parties-requises";
import { emailDevisEnAttente } from "@/server/qualiopi/devis/email-devis-en-attente";
import { devisDansSaValidite, limiteValiditeDevis } from "@/server/qualiopi/devis/date-validite";
import { prendreVerrouEnvoiDevis } from "@/server/qualiopi/devis/marquer-devis-envoye";
import { MOTIF_LIEN_NON_PARTI, MOTIF_RELANCE_NON_PARTIE } from "./lien-precedent";
import { creerTokenDocument, TokenDocumentError } from "./token-document";

export type ResultatEmission<T> = { data: T } | { error: string };

export const schemaEmissionLien = z.object({
  documentGenereId: z.string().uuid(),
  partie: z.enum([
    "client",
    "financeur",
    "beneficiaire",
    "sous_traitant",
    "tuteur",
    "formateur",
    "responsable_pedagogique",
    "axionia",
  ]),
});

export const MSG_RELANCE_DEVIS_EMAIL_EN_ATTENTE =
  "Un e-mail de ce devis (l'envoi du devis ou une relance) attend dans « E-mails à valider » ou est en cours d'envoi. S'il est encore à valider, approuvez-le ou refusez-le ; s'il est en cours d'envoi, patientez quelques minutes puis rechargez la page ; si rien ne change au bout d'une heure, voyez la page « E-mails envoyés » de la console. Rien n'a été émis ni envoyé.";
export const MSG_RELANCE_DEVIS_ENVOI_EN_COURS =
  "Un envoi de ce devis est déjà en cours : réessayez dans un instant. Rien n'a été émis ni envoyé.";
export const MSG_RELANCE_DEVIS_SANS_DEVIS =
  "Cette pièce ne correspond à aucun devis envoyé (envoi pas encore validé, ou pièce remplacée) : envoyez ou renvoyez le devis depuis sa fiche. Rien n'a été émis ni envoyé.";

export const MSG_RELANCE_DEVIS_PAS_ENVOYE =
  "Ce devis n'est plus au statut envoyé : ouvrez sa fiche. Rien n'a été émis ni envoyé.";
export const MSG_RELANCE_DEVIS_VALIDITE_DEPASSEE =
  "La validité de ce devis est dépassée : ouvrez sa fiche. Rien n'a été émis ni envoyé.";

/** Identité FIGÉE à l'émission. Aucune de ces valeurs ne vient d'un formulaire. */
interface IdentiteResolue {
  nom: string;
  email: string;
  qualite: string | null;
}

/**
 * Identité d'un formateur indépendant, lue sur SA fiche.
 *
 * ⚠️ Refus si la fiche n'est pas au statut `sous_traitant` : un salarié ou le
 * dirigeant ne signe JAMAIS au titre de sous-traitant (ADR 0066 a) — leur
 * faire porter cette qualité démentirait la nature de leur contrat.
 */
async function resoudreFormateurIndependant(
  trainerId: string,
): Promise<{ ok: true; identite: IdentiteResolue } | { ok: false; motif: string }> {
  const t = await prisma.trainer.findUnique({
    where: { id: trainerId },
    select: { statut: true, prenom: true, nom: true, email: true },
  });
  if (t === null) return { ok: false, motif: "Formateur introuvable." };
  if (t.statut !== "sous_traitant") {
    return {
      ok: false,
      motif: "Ce formateur n'est pas un indépendant : il ne signe pas au titre de sous-traitant.",
    };
  }
  const nom = nettoyer(`${t.prenom ?? ""} ${t.nom ?? ""}`);
  const email = nettoyer(t.email);
  if (nom === null || email === null) {
    return {
      ok: false,
      motif:
        "La fiche de ce formateur n'a pas de nom ou d'adresse exploitable : complétez-la, puis réémettez le lien.",
    };
  }
  return { ok: true, identite: { nom, email, qualite: "Formateur indépendant" } };
}

function nettoyer(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  return s === "" ? null : s;
}

/**
 * Résout l'identité d'une partie depuis les entités rattachées à la pièce.
 *
 * Rend un motif EXPLOITABLE en cas d'échec : « il manque l'adresse de contact du
 * client » est actionnable ; « impossible d'émettre le lien » ne l'est pas.
 */
export async function resoudreIdentite(
  partie: PartieSignataire,
  piece: {
    clientId: string | null;
    traineeId: string | null;
    sousTraitantId: string | null;
    sessionId: string | null;
    /** Ancre directe vers une fiche formateur (lettre, contrat-cadre). Facultative. */
    trainerId?: string | null;
  },
): Promise<{ ok: true; identite: IdentiteResolue } | { ok: false; motif: string }> {
  if (partie === "client") {
    if (piece.clientId === null) {
      return { ok: false, motif: "Aucun client n'est rattaché à cette pièce." };
    }
    const c = await prisma.client.findUnique({
      where: { id: piece.clientId },
      select: { raisonSociale: true, contactNom: true, contactEmail: true, contactFonction: true },
    });
    if (c === null) return { ok: false, motif: "Client introuvable." };
    const email = nettoyer(c.contactEmail);
    if (email === null) {
      return {
        ok: false,
        motif:
          "Ce client n'a pas d'adresse de contact : renseignez-la sur sa fiche (Clients → modifier), puis réémettez le lien.",
      };
    }
    return {
      ok: true,
      identite: {
        nom: nettoyer(c.contactNom) ?? c.raisonSociale,
        email,
        // Porte l'opposabilité du POUVOIR de signer : savoir que la personne
        // était DRH au moment de l'engagement est ce qui permet, des années plus
        // tard, de soutenir qu'elle pouvait engager la structure.
        qualite: nettoyer(c.contactFonction),
      },
    };
  }

  if (partie === "beneficiaire") {
    if (piece.traineeId === null) {
      return { ok: false, motif: "Aucun bénéficiaire n'est rattaché à cette pièce." };
    }
    const t = await prisma.trainee.findUnique({
      where: { id: piece.traineeId },
      select: { nom: true, prenom: true, email: true, fonction: true },
    });
    if (t === null) return { ok: false, motif: "Bénéficiaire introuvable." };
    const nom = nettoyer(`${t.prenom} ${t.nom}`);
    const email = nettoyer(t.email);
    if (nom === null || email === null) {
      return {
        ok: false,
        motif: "Ce bénéficiaire n'a pas de nom ou d'adresse exploitable sur sa fiche.",
      };
    }
    return { ok: true, identite: { nom, email, qualite: nettoyer(t.fonction) } };
  }

  if (partie === "sous_traitant") {
    // 🔑 S6a (j) — un formateur INDÉPENDANT signe son contrat-cadre au titre de
    // `sous_traitant`. La branche ORGANISME ci-dessous reste intacte et PRIME :
    // ce chemin ne s'ouvre que pour une pièce sans organisme rattaché.
    if (piece.sousTraitantId === null && (piece.trainerId ?? null) !== null) {
      return resoudreFormateurIndependant(piece.trainerId as string);
    }
    if (piece.sousTraitantId === null) {
      return {
        ok: false,
        motif:
          "Cette pièce n'est rattachée à aucun sous-traitant. Régénérez le contrat : les pièces émises avant le 2026-07-30 ne portaient pas ce rattachement.",
      };
    }
    const st = await prisma.sousTraitant.findUnique({
      where: { id: piece.sousTraitantId },
      select: { nom: true, contactNom: true, contactEmail: true, contactFonction: true },
    });
    if (st === null) return { ok: false, motif: "Sous-traitant introuvable." };
    const email = nettoyer(st.contactEmail);
    if (email === null) {
      return {
        ok: false,
        motif:
          "Ce sous-traitant n'a pas d'adresse de contact : renseignez-la sur sa fiche, puis réémettez le lien.",
      };
    }
    return {
      ok: true,
      identite: {
        // Repli sur la raison sociale : mieux vaut « Prestataire SARL » qu'un
        // refus, dès lors qu'une adresse existe. Mais on ne FABRIQUE rien.
        nom: nettoyer(st.contactNom) ?? st.nom,
        email,
        qualite: nettoyer(st.contactFonction),
      },
    };
  }

  if (partie === "financeur") {
    if (piece.sessionId === null) {
      return {
        ok: false,
        motif:
          "Cette pièce n'est rattachée à aucune session : impossible de retrouver le dossier de financement qui porte le contact du financeur.",
      };
    }
    // 🔴 Le contact vit sur le DOSSIER, pas sur l'OPCO — voir l'en-tête. On prend
    // le dossier le plus récent de la session : c'est celui en cours d'instruction.
    const dossier = await prisma.dossierFinancement.findFirst({
      // 🔴 #1112 — jamais un dossier `clos` : une session revenue en direct puis
      // en OPCO porte un dossier refermé qui n'est plus celui en instruction.
      where: { trainingSessionId: piece.sessionId, statut: { not: "clos" } },
      orderBy: { createdAt: "desc" },
      select: {
        financeurNom: true,
        financeurContactNom: true,
        financeurContactEmail: true,
        financeurContactFonction: true,
      },
    });
    if (dossier === null) {
      return {
        ok: false,
        motif:
          "Aucun dossier de financement n'existe pour cette session : créez-le et renseignez le contact du financeur avant d'émettre le lien.",
      };
    }
    const email = nettoyer(dossier.financeurContactEmail);
    if (email === null) {
      return {
        ok: false,
        motif:
          "Le dossier de financement ne porte pas d'adresse de contact pour le financeur : renseignez-la sur le dossier, puis réémettez le lien.",
      };
    }
    const nom = nettoyer(dossier.financeurContactNom) ?? nettoyer(dossier.financeurNom);
    if (nom === null) {
      return {
        ok: false,
        motif:
          "Le dossier de financement ne nomme ni le financeur ni son contact : une signature sans signataire identifié ne prouve rien.",
      };
    }
    return {
      ok: true,
      identite: { nom, email, qualite: nettoyer(dossier.financeurContactFonction) },
    };
  }

  return {
    ok: false,
    motif:
      "Cette partie signe depuis un espace authentifié, pas par lien public : aucun jeton ne lui est émis.",
  };
}

/**
 * Émet — ou RÉÉMET — le lien de signature d'une partie sur une pièce.
 *
 * ⚠️ Réémettre INVALIDE le lien précédent (un seul jeton vivant par
 * (pièce, partie)). C'est voulu — deux liens en circulation signifieraient qu'en
 * révoquer un donne une fausse impression de sécurité — mais cela veut dire
 * qu'une réémission « pour information » casse le lien en cours. Le message de
 * retour le dit.
 *
 * 🔴 Retourne le lien EN CLAIR, une seule fois. Il n'est ni stocké ni
 * journalisé : seule son empreinte l'est. Un lien vaut signature.
 */
export async function emettreLienSignature(
  input: z.input<typeof schemaEmissionLien> & {
    /**
     * L'administrateur qui émet — son rôle a été gardé par l'appelant — ou le SYSTÈME
     * pour le contrat-cadre signé dans le dossier en ligne du formateur (lot B, M3) :
     * l'identité est figée depuis la fiche comme pour tout lien, le code F17 envoyé à
     * l'adresse de la fiche la confirme, et le lien n'est jamais envoyé.
     */
    readonly acteur: { readonly session: AdminSession } | { readonly systeme: "dossier_formateur" };
  },
): Promise<ResultatEmission<{ url: string; expiresAt: Date; reemission: boolean }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const session = "session" in input.acteur ? input.acteur.session : null;

  const parsed = schemaEmissionLien.safeParse(input);
  if (!parsed.success) return { error: "Entrée invalide." };
  const { documentGenereId, partie } = parsed.data;

  const piece = await prisma.documentGenere.findUnique({
    where: { id: documentGenereId },
    select: {
      id: true,
      type: true,
      numero: true,
      hashSha256: true,
      metadata: true,
      annuleeAt: true,
      remplaceeParNumero: true,
      clientId: true,
      traineeId: true,
      sousTraitantId: true,
      sessionId: true,
      trainerId: true,
      suppressionPrevueAt: true,
    },
  });
  if (piece === null) return { error: "Pièce introuvable." };
  // Le système n'émet que pour le contrat-cadre d'un indépendant, au titre du sous-traitant.
  if (
    session === null &&
    (piece.type !== "contrat_sous_traitance" ||
      partie !== "sous_traitant" ||
      piece.sousTraitantId !== null ||
      piece.trainerId === null)
  ) {
    return { error: "Cette pièce ne se signe pas depuis le dossier." };
  }

  const circuit = circuitPour(piece.type);
  if (circuit === null) return { error: "Cette pièce ne se signe pas." };
  if (!circuit.parties.includes(partie)) {
    return { error: `La ${circuit.libelle} n'appelle pas de signature de cette partie.` };
  }

  // 🔴 Mêmes gardes que `signerDocument`, appliquées AVANT d'envoyer un lien.
  //
  // Sans elles, on adresse à un tiers une invitation à signer une pièce que le
  // service refusera au moment du clic — c'est-à-dire qu'on lui fait perdre son
  // temps sur un défaut que l'organisme pouvait voir.
  // Une pièce annulée ne fait plus foi : `signerDocument` la refuse. Émettre
  // quand même le lien ferait parcourir tout le geste au signataire — ouvrir la
  // page, lire la pièce, tracer sa signature — pour un défaut que l'organisme
  // voyait avant d'envoyer.
  if (piece.annuleeAt !== null) {
    return {
      error: `La pièce ${piece.numero} a été annulée : elle ne fait plus foi et ne peut plus être signée. Émettez le lien sur la pièce qui la remplace.`,
    };
  }

  if (piece.remplaceeParNumero != null) {
    return {
      error: `La pièce ${piece.numero} a été remplacée par ${piece.remplaceeParNumero} : elle ne peut plus être signée. Émettez le lien sur la pièce qui la remplace.`,
    };
  }

  const meta = piece.metadata;
  const estSpecimen =
    typeof meta === "object" && meta !== null && !Array.isArray(meta)
      ? (meta as Record<string, unknown>)["specimen"] === true
      : false;
  if (estSpecimen) {
    return {
      error:
        "Cette pièce est un SPÉCIMEN, sans valeur juridique : l'identité de l'organisme est incomplète. Renseignez-la dans la configuration de l'organisme, régénérez la pièce, puis émettez le lien.",
    };
  }
  if (nettoyer(piece.hashSha256) === null) {
    return {
      error:
        "Cette pièce n'a pas d'empreinte : rien ne permettrait de prouver plus tard quel document a été signé.",
    };
  }

  const dejaSignee = await prisma.documentSignature.count({
    where: { documentGenereId, partie, revokedAt: null },
  });
  if (dejaSignee > 0) {
    return { error: "Cette partie a déjà signé cette pièce." };
  }

  const resolution = await resoudreIdentite(partie, piece);
  if (!resolution.ok) return { error: resolution.motif };

  const actifs = await prisma.documentSignatureToken.count({
    where: { documentGenereId, partie, revokedAt: null },
  });

  // 🔴 QNC L03 — GARDE SERVEUR : aucune convention n'est envoyée au client (ou au
  // financeur) sans « cadrage validé + devis accepté », sauf dérogation motivée.
  // Posée ICI, au point commun du lien copié à la main et du lien envoyé par
  // e-mail. Éteinte (`qualiopi.recueil.actif`), elle ne lit que l'interrupteur.
  if (
    piece.sessionId !== null &&
    TYPES_CONVENTION.includes(piece.type) &&
    PARTIES_DESTINATAIRES_CONVENTION.includes(partie)
  ) {
    const verdict = await garderEnvoiConvention({
      sessionId: piece.sessionId,
      auteurId: session?.userId ?? null,
    });
    if (!verdict.ok) return { error: verdict.message };
  }

  const entetes = await headers();
  // `cf-connecting-ip` n'est cru que si la connexion vient de Cloudflare :
  // lu en direct, il se forgeait en contournant Cloudflare (cf. client-ip-core).
  const ipBrute = ipVisiteurOuNull(entetes);

  try {
    const argsJeton = {
      documentGenereId,
      partie,
      signataireNom: resolution.identite.nom,
      signataireEmail: resolution.identite.email,
      signataireQualite: resolution.identite.qualite,
      // ⚠️ Borne métier : la rétention de la pièce. Une pièce contractuelle n'a
      // pas de « date de validité » comme un devis — mais un lien éternel sur un
      // engagement n'a pas de sens non plus.
      //
      // 🔴 2026-08-19 (`D94-01`) — ces lignes affirmaient que « `creerTokenDocument`
      // applique de toute façon le plafond de scope (90 j) via `signMagicToken` ».
      // C'était FAUX : ce 90 j est un DÉFAUT, écrasé par le `ttlMs` que
      // `creerTokenDocument` passe TOUJOURS. `suppressionPrevueAt` valant
      // `maintenant + 5 ans`, le lien vivait CINQ ANS. Le plafond existe
      // désormais pour de bon dans `calculerExpirationDocument` — mais on ne
      // compte plus dessus en silence : il est nommé ici.
      borneMetier: piece.suppressionPrevueAt,
      createdIpHash: hashIp(ipBrute),
    };
    let cree: { token: string; expiresAt: Date };
    if (piece.type === "devis") {
      // Une relance de devis ne forge jamais un jeton pendant qu'un e-mail du devis attend :
      // il partirait avec un lien révoqué. Mêmes gardes que l'envoi, le renvoi et l'approbation.
      const issue = await prisma.$transaction(
        async (tx): Promise<{ error: string } | { cree: { token: string; expiresAt: Date } }> => {
          const devisLies = await tx.devis.findMany({
            where: { documentGenereId },
            select: { id: true, statut: true, dateValidite: true },
            take: 2,
          });
          if (devisLies.length !== 1) return { error: MSG_RELANCE_DEVIS_SANS_DEVIS };
          const devisLie = devisLies[0]!;
          const devisId = devisLie.id;
          if (devisLie.statut !== "envoye") return { error: MSG_RELANCE_DEVIS_PAS_ENVOYE };
          if (!devisDansSaValidite(devisLie.dateValidite, new Date())) {
            return { error: MSG_RELANCE_DEVIS_VALIDITE_DEPASSEE };
          }
          if (!(await prendreVerrouEnvoiDevis(tx, devisId))) {
            return { error: MSG_RELANCE_DEVIS_ENVOI_EN_COURS };
          }
          if (await emailDevisEnAttente(tx, devisId)) {
            return { error: MSG_RELANCE_DEVIS_EMAIL_EN_ATTENTE };
          }
          // Échéance du lien bornée à la validité du devis, comme tous les autres chemins.
          return {
            cree: await creerTokenDocument({
              ...argsJeton,
              borneMetier: limiteValiditeDevis(devisLie.dateValidite),
            }),
          };
        },
        { maxWait: 5_000, timeout: 60_000 },
      );
      if ("error" in issue) return { error: issue.error };
      cree = issue.cree;
    } else {
      cree = await creerTokenDocument(argsJeton);
    }
    const { token, expiresAt } = cree;

    const entree = {
      action: "qualiopi.piece.lien_signature",
      targetType: "DocumentGenere",
      targetId: documentGenereId,
      // ⚠️ Le LIEN n'est JAMAIS journalisé : il vaut signature.
      changes: { numero: piece.numero, type: piece.type, partie, reemission: actifs > 0 },
    } as const;
    if (session !== null) await logQualiopiActivity({ ...entree, session });
    else {
      await journaliser(prisma, {
        ...entree,
        changes: { ...entree.changes, acteur: "dossier_formateur" },
        session: null,
      });
    }

    return {
      data: {
        url: publicUrl(`/fr/portail/signer/${token}`).toString(),
        expiresAt,
        reemission: actifs > 0,
      },
    };
  } catch (err) {
    if (err instanceof TokenDocumentError) return { error: err.message };
    capturerException(err, { tags: { action: "emettreLienSignatureAction" } });
    return { error: "Le lien n'a pas pu être émis." };
  }
}

/**
 * Lot C (M16) — émet un lien de signature HORS de toute requête : la relance d'un
 * contrat-cadre (F18, F45) part d'un passage du worker, sans administrateur ni
 * en-têtes. Mêmes gardes que `emettreLienSignature` (pièce vivante, non
 * spécimen, empreinte, pas déjà signée, identité lue en base) ; l'acteur est le
 * système, la trace en témoigne (`session: null`, `systeme: true`). Réémettre
 * INVALIDE le lien précédent.
 *
 * 🔴 Une tâche ne fait que RENOUVELER un lien humain encore vivant. Si le dernier
 * lien de (pièce, partie) a été révoqué — par l'administrateur (`revokedById` :
 * erreur de destinataire, pièce retirée, demande RGPD), par un effacement ou une
 * fin de collaboration — ou s'il n'y en a jamais eu, AUCUN lien n'est émis : une
 * relance ne rouvre jamais ce qu'un humain a fermé. Seule une réémission
 * (`revokedById` à `null`, « Remplacé par un nouveau lien ») laisse un lien plus
 * récent, vivant, que la tâche peut renouveler.
 *
 * Le lien en clair n'est ni stocké ni journalisé.
 */
export async function emettreLienSignatureSystem(
  documentGenereId: string,
  partie: PartieSignataire,
): Promise<ResultatEmission<{ url: string }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const piece = await prisma.documentGenere.findUnique({
    where: { id: documentGenereId },
    select: {
      id: true,
      type: true,
      numero: true,
      hashSha256: true,
      metadata: true,
      annuleeAt: true,
      remplaceeParNumero: true,
      clientId: true,
      traineeId: true,
      sousTraitantId: true,
      sessionId: true,
      trainerId: true,
      suppressionPrevueAt: true,
    },
  });
  if (piece === null) return { error: "Pièce introuvable." };
  if (piece.type === "devis") return { error: "Un lien de devis ne s'émet pas par ce chemin." };
  const circuit = circuitPour(piece.type);
  if (circuit === null || !circuit.parties.includes(partie)) {
    return { error: "Cette pièce n'appelle pas la signature de cette partie." };
  }
  if (piece.annuleeAt !== null) return { error: "Pièce annulée." };
  if (piece.remplaceeParNumero != null) return { error: "Pièce remplacée." };
  const meta = piece.metadata;
  const estSpecimen =
    typeof meta === "object" && meta !== null && !Array.isArray(meta)
      ? (meta as Record<string, unknown>)["specimen"] === true
      : false;
  if (estSpecimen) return { error: "Pièce spécimen." };
  if (nettoyer(piece.hashSha256) === null) return { error: "Pièce sans empreinte." };
  if (
    (await prisma.documentSignature.count({
      where: { documentGenereId, partie, revokedAt: null },
    })) > 0
  ) {
    return { error: "Cette partie a déjà signé cette pièce." };
  }
  // Un lien retiré parce que son e-mail n'est pas parti ne compte pas : le précédent, rendu,
  // reste renouvelable. `revokedMotif: null` est dit à part : en SQL, `NOT IN` le perdrait.
  const dernier = await prisma.documentSignatureToken.findFirst({
    where: {
      documentGenereId,
      partie,
      OR: [
        { revokedMotif: null },
        { revokedMotif: { notIn: [MOTIF_RELANCE_NON_PARTIE, MOTIF_LIEN_NON_PARTI] } },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { revokedAt: true, revokedById: true },
  });
  if (dernier?.revokedById != null) return { error: "Lien révoqué par l'administrateur." };
  if (dernier == null || dernier.revokedAt !== null) {
    return { error: "Aucun lien vivant à renouveler." };
  }
  const resolution = await resoudreIdentite(partie, piece);
  if (!resolution.ok) return { error: resolution.motif };
  try {
    const { token } = await creerTokenDocument({
      documentGenereId,
      partie,
      signataireNom: resolution.identite.nom,
      signataireEmail: resolution.identite.email,
      signataireQualite: resolution.identite.qualite,
      borneMetier: piece.suppressionPrevueAt,
      createdIpHash: null,
      // La garde ci-dessus, rejouée sous transaction : une révocation concurrente
      // par l'administrateur l'emporte (aucun jeton neuf derrière elle).
      exigerVivant: true,
    });
    await journaliser(prisma, {
      action: "qualiopi.piece.lien_signature",
      targetType: "DocumentGenere",
      targetId: documentGenereId,
      // ⚠️ Le LIEN n'est JAMAIS journalisé : il vaut signature.
      changes: { numero: piece.numero, type: piece.type, partie, reemission: true, systeme: true },
      session: null,
    });
    return { data: { url: publicUrl(`/fr/portail/signer/${token}`).toString() } };
  } catch (err) {
    if (err instanceof TokenDocumentError) return { error: err.message };
    capturerException(err, { tags: { action: "emettreLienSignatureSystem" } });
    return { error: "Le lien n'a pas pu être émis." };
  }
}
