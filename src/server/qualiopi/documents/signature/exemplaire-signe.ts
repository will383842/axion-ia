/**
 * Exemplaire SIGNÉ d'une pièce — générique, rendu à la demande, jamais persisté.
 *
 * ## Le défaut que ce module ferme, et il était systémique
 *
 * 🔴 Le socle `DocumentSignature` (PR 411/413/415) écrit la preuve en base, et
 * **aucun template du dépôt ne la rendait**. Vérifié sur les onze qui appellent
 * `SignatureZone` : aucun ne passait de prop `signature`. `SignatureApposee` —
 * avec tout son raisonnement sur les trois modalités, la purge RGPD et
 * l'empreinte affichée en entier — n'était atteignable que depuis son test.
 *
 * Conséquence : le signataire signait, la preuve entrait au registre, la console
 * l'affichait — et la PIÈCE qu'on lui remettait, celle qu'un auditeur regarde,
 * continuait de montrer des cadres vides. C'est le défaut que ce chantier retire
 * partout, à l'envers : le document sous-déclarait la réalité.
 *
 * ## 🔴 Pourquoi on ne RÉGÉNÈRE jamais la pièce
 *
 * `document_signatures.document_hash_sha256` scelle l'empreinte du PDF EXACT qui
 * a été signé. Réécrire `documents_generes.pdf_url` / `hash_sha256` avec un
 * rendu portant les signatures ferait diverger l'empreinte scellée de la pièce
 * stockée, et tout vérificateur conclurait « ce document a été modifié après
 * signature » — sur une opération parfaitement légitime.
 *
 * ➡️ L'exemplaire signé est un rendu DÉRIVÉ, produit à la volée, jamais persisté
 * et jamais renuméroté. La pièce scellée reste l'original.
 *
 * ## Pourquoi un INSTANTANÉ, et pas une reconstruction par type
 *
 * `generateDocument` snapshote les données de rendu dans `metadata.renderData`.
 * On rejoue donc EXACTEMENT ce que le template avait sous les yeux, en y
 * injectant les preuves.
 *
 * Reconstruire depuis les entités vivantes aurait produit un document dérivé du
 * PRÉSENT : un prix révisé, un contact renommé, une session replanifiée, et
 * l'exemplaire « signé » ne correspondrait plus à ce qui a été signé. C'est la
 * raison pour laquelle ce module ne connaît AUCUNE requête métier — il ne lit
 * que la pièce et ses signatures.
 *
 * ⚠️ Les pièces générées AVANT l'introduction de l'instantané n'en ont pas :
 * elles rendent `instantane_absent`, et le dire vaut mieux qu'un PDF reconstruit
 * dont personne ne pourrait garantir la fidélité.
 *
 * ## Devis à formules (2026-11-07)
 *
 * L'exemplaire signé d'un devis à formules imprime aussi le CHOIX scellé du client (formule,
 * automatisations, totaux, récurrent, empreinte). Il est relu sur le `choixOffre` de la ligne
 * client (sceau V4) et revérifié contre l'offre figée (`choix-exemplaire.ts`) : jamais sur
 * `devis.choixRetenu`, qui n'est rempli qu'à l'acceptation, après la contresignature. Sceau
 * absent ou incohérent : rien n'est imprimé et un avertissement part, le rendu continue.
 *
 * Node runtime (Prisma + R2 + react-pdf). Stub-aware.
 */

import React from "react";
import { capturerMessage } from "@/lib/observability/sentry-capture";
import { prisma } from "@/lib/prisma";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { getSignedUrlR2 } from "@/lib/r2-storage";
import { mentionPapierV1 } from "./mentions-papier";
import type { PreuveSignature, PreuvesParPartie } from "@/server/qualiopi/documents/base-layout";
import { DevisPdf } from "@/server/qualiopi/documents/templates/devis";
import { ConventionPdf } from "@/server/qualiopi/documents/templates/convention";
import { ConventionTripartitePdf } from "@/server/qualiopi/documents/templates/convention-tripartite";
import { ContratFormationPdf } from "@/server/qualiopi/documents/templates/contrat-formation";
import { ContratSousTraitancePdf } from "@/server/qualiopi/documents/templates/contrat-sous-traitance";
import { ContratTravailPdf } from "@/server/qualiopi/documents/templates/contrat-travail";
import { ReleveConnexionPdf } from "@/server/qualiopi/documents/templates/releve-connexion";
import { LettreMissionPdf } from "@/server/qualiopi/documents/templates/lettre-mission";
import { MandatOpcoPdf } from "@/server/qualiopi/documents/templates/mandat-opco";
import { AutorisationCaptationPdf } from "@/server/qualiopi/documents/templates/autorisation-captation";
import { nomFichierDocument } from "@/server/qualiopi/documents/nom-fichier";
import { choixImprimable, type ChoixImprimable } from "@/server/qualiopi/devis/choix-exemplaire";
import { allumageExemplaireCaptation } from "./interrupteur-captation";
import {
  typeGabarit,
  versionGabaritCourante,
  versionGabaritInstantane,
} from "@/server/qualiopi/documents/templates/gabarit-versions";
import {
  gabaritArchive,
  type ComposantPiece,
} from "@/server/qualiopi/documents/templates/archives";
import { composantVersionArretee } from "@/server/qualiopi/documents/templates/versions-arretees";

/**
 * Type de pièce → composant de rendu.
 *
 * 🔴 Table EXPLICITE, et non un `import()` dynamique sur le nom du type : un
 * type absent doit être un refus lisible, pas un module introuvable au runtime.
 *
 * ⚠️ Les HUIT circuits du SSOT y figurent depuis le 2026-07-30. Ajouter une
 * entrée sans câbler la prop `signatures` du template rendrait un exemplaire
 * IDENTIQUE à l'original — ce qui se lirait « pas signé ». Le test
 * `preuves-rendues.spec.tsx` vérifie que la sortie diffère réellement.
 */
const COMPOSANTS: Readonly<Record<string, ComposantPiece>> = {
  devis: DevisPdf as unknown as ComposantPiece,
  convention: ConventionPdf as unknown as ComposantPiece,
  convention_tripartite: ConventionTripartitePdf as unknown as ComposantPiece,
  contrat: ContratFormationPdf as unknown as ComposantPiece,
  contrat_sous_traitance: ContratSousTraitancePdf as unknown as ComposantPiece,
  contrat_travail: ContratTravailPdf as unknown as ComposantPiece,
  // 2026-08-10 (décision Will) : `protocole_afest` retiré — le circuit et son
  // template ont disparu avec le module AFEST 1-to-1. Une vieille pièce de ce
  // type rendrait `type_non_rendu`, la preuve reste consultable au registre.
  releve_connexion: ReleveConnexionPdf as unknown as ComposantPiece,
  // v4 émise par défaut (v1 archivée) ; les v2 et v3 (lettre d'une page) sont des versions
  // ARRÊTÉES, rejouées par `versions-arretees.ts`, comme le contrat-cadre v3.
  lettre_mission: LettreMissionPdf as unknown as ComposantPiece,
  mandat_opco: MandatOpcoPdf as unknown as ComposantPiece,
  // S6a (f) — le consentement du stagiaire est un circuit du SSOT depuis
  // l'origine, et son template rend la preuve (`data.signatures.beneficiaire`).
  // Il manquait ICI : sa remise rendait `type_non_rendu`, et la personne qui
  // consentait ne recevait jamais l'exemplaire de son propre consentement.
  // 🔴 Commandé par `signature.exemplaire_captation` (cf. `rendreExemplaireSigne`) :
  // coupé, il rend toujours `type_non_rendu`, comme sur `main`.
  autorisation_captation: AutorisationCaptationPdf as unknown as ComposantPiece,
};

/**
 * Composant qui rend une pièce de ce type SOUS CETTE VERSION de gabarit, ou
 * `null` si ce texte n'existe plus.
 *
 * 🔴 2026-09-30 — avant, seule la version COURANTE se rendait ; une pièce
 * signée sous une version antérieure était refusée (`gabarit_modifie`). Corriger
 * une citation fausse rendait donc irreproductible l'exemplaire de toutes les
 * pièces déjà signées. Les versions remplacées sont désormais archivées
 * (`templates/archives/`) et rendues telles qu'elles ont été signées.
 *
 * Un type non versionné (hors `GABARIT_VERSIONS`) se rend avec le composant
 * courant : la question de la version ne se pose pas pour lui.
 */
export function composantGabarit(type: string, version: number): ComposantPiece | null {
  const courant = COMPOSANTS[type];
  if (courant === undefined) return null;
  const gabarit = typeGabarit(type);
  const versionCourante = versionGabaritCourante(type);
  if (gabarit === null || versionCourante === null || version === versionCourante) return courant;
  // L7a — une version arrêtée EN AVANCE (contrat-cadre v3) se rejoue avec son
  // propre composant, jamais avec la version émise par défaut.
  if (version > versionCourante) return composantVersionArretee(gabarit, version);
  // REFONTE-525 — une version arrêtée peut rester SOUS la courante (lettre d'une page v2 et v3,
  // sous la lettre v4) : elle se rejoue avec son propre composant.
  return gabaritArchive(gabarit, version) ?? composantVersionArretee(gabarit, version);
}

export type RefusExemplaire =
  | "introuvable"
  | "aucune_signature"
  | "type_non_rendu"
  | "instantane_absent"
  | "gabarit_modifie"
  | "indisponible";

export type ResultatExemplaire =
  | { ok: true; buffer: Buffer; nomFichier: string }
  | { ok: false; raison: RefusExemplaire; message: string };

const MESSAGES: Record<RefusExemplaire, string> = {
  introuvable: "Pièce introuvable.",
  aucune_signature:
    "Cette pièce ne porte aucune signature : il n'y a pas d'exemplaire signé à produire.",
  type_non_rendu:
    "Ce type de pièce ne sait pas encore rendre ses signatures dans le document. La preuve reste consultable au registre.",
  instantane_absent:
    "Cette pièce a été générée avant l'enregistrement de son instantané de rendu : l'exemplaire signé ne peut pas être reproduit fidèlement. Régénérez la pièce avant de la faire signer.",
  // 🔴 Le pendant du précédent, sur l'axe du GABARIT et non des données.
  // Le message dit ce qui s'est passé ET ce qui reste vrai : la signature n'est
  // pas invalidée, c'est sa REPRODUCTION à l'identique qui ne l'est plus. Sans
  // cette précision, un lecteur conclurait que la pièce est caduque.
  gabarit_modifie:
    "Le modèle de cette pièce a évolué depuis sa signature : l'exemplaire signé ne peut pas être reproduit à l'identique, et le reconstituer avec le modèle actuel afficherait des clauses que le signataire n'a jamais lues. La signature reste valable et consultable au registre, avec l'empreinte du document exact qui a été signé.",
  indisponible: "Indisponible.",
};

/** Horodatage en heure de PARIS — jamais UTC brut sous les yeux d'un signataire. */
function heureParis(d: Date): string {
  return d.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Convertit une ligne de preuve en ce que le PDF doit rendre.
 *
 * 🔴 L'image est relue depuis R2 et inlinée en data-URL : `@react-pdf/renderer`
 * ne suit pas de façon fiable une URL signée à expiration courte au moment du
 * rendu, et un tracé absent ferait rendre « Image de signature indisponible »
 * sur une signature parfaitement valide.
 *
 * ⚠️ `imagePurgee` est distingué de « pas d'image » : une image effacée au titre
 * de l'art. 17 doit le DIRE. Un blanc silencieux se lirait « pas signé », et
 * transformerait un droit exercé en apparence de manquement.
 */
async function versPreuve(ligne: {
  signataireNom: string;
  signataireQualite: string | null;
  signeAt: Date;
  selfHash: string;
  methode: string;
  provider?: string;
  signatureKey: string | null;
  imagePurgeeAt: Date | null;
  mimeType?: string | null;
  signatureSha256?: string | null;
  /** Nom de la personne de l'organisme qui a versé un scan papier (lot I3). */
  verseParNom?: string | null;
}): Promise<PreuveSignature> {
  let imageSrc: string | null = null;
  // Lot I3 : le scan d'un devis signé sur papier est un PDF. `Image` de @react-pdf ne sait pas
  // l'afficher : on ne télécharge RIEN, et la mention papier dit ce qui a été versé. Un mime
  // absent (lignes antérieures) reste traité comme une image.
  const estImage =
    ligne.mimeType === undefined ||
    ligne.mimeType === null ||
    ligne.mimeType === "image/png" ||
    ligne.mimeType === "image/jpeg";
  if (
    estImage &&
    ligne.imagePurgeeAt === null &&
    ligne.signatureKey !== null &&
    ligne.signatureKey !== ""
  ) {
    try {
      const url = await getSignedUrlR2(ligne.signatureKey, 120);
      const rep = await fetch(url);
      if (rep.ok) {
        const buf = Buffer.from(await rep.arrayBuffer());
        const mime = rep.headers.get("content-type") ?? "image/png";
        imageSrc = `data:${mime};base64,${buf.toString("base64")}`;
      }
    } catch {
      // Une image illisible ne doit pas faire échouer tout l'exemplaire : la
      // ligne de preuve, l'horodatage et l'empreinte restent rendus, et
      // `SignatureApposee` dit explicitement que l'image est indisponible.
      imageSrc = null;
    }
  }

  return {
    signataireNom: ligne.signataireNom,
    signataireQualite: ligne.signataireQualite,
    signeAtLisible: heureParis(ligne.signeAt),
    empreinte: ligne.selfHash,
    methode: ligne.methode as PreuveSignature["methode"],
    ...(ligne.provider !== undefined
      ? { provider: ligne.provider as NonNullable<PreuveSignature["provider"]> }
      : {}),
    imageSrc,
    imagePurgee: ligne.imagePurgeeAt !== null,
    // Lot I3 — libellé du scan papier. Absent hors scan PDF : le rendu d'avant est inchangé.
    ...(!estImage && ligne.methode === "papier_scanne" && ligne.signatureSha256 != null
      ? {
          mentionPapier: mentionPapierV1({
            verseLeLisible: heureParis(ligne.signeAt),
            verseParNom: ligne.verseParNom ?? "un membre de l'organisme",
            empreinteScanSha256: ligne.signatureSha256,
          }),
        }
      : {}),
  };
}

import { instantane } from "./instantane";
export { instantane } from "./instantane";

/**
 * Rend l'exemplaire signé d'une pièce, quelle qu'elle soit.
 *
 * `aucune_signature` plutôt qu'un PDF : proposer « exemplaire signé » sur une
 * pièce que personne n'a signée produirait un document indistinguable de
 * l'original, et laisserait croire à une signature.
 */
export async function rendreExemplaireSigne(documentGenereId: string): Promise<ResultatExemplaire> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { ok: false, raison: "indisponible", message: MESSAGES.indisponible };
  }

  const piece = await prisma.documentGenere.findUnique({
    where: { id: documentGenereId },
    select: {
      numero: true,
      type: true,
      metadata: true,
      // Contexte du nom de fichier : « AXI-DOC-2026-009-signe.pdf » ne disait ni
      // le type de pièce ni le client — illisible dans un dossier de déclaration.
      client: { select: { raisonSociale: true } },
      session: { select: { titreSession: true } },
    },
  });
  if (piece === null) {
    return { ok: false, raison: "introuvable", message: MESSAGES.introuvable };
  }

  if (COMPOSANTS[piece.type] === undefined) {
    return { ok: false, raison: "type_non_rendu", message: MESSAGES.type_non_rendu };
  }
  // 🔴 Rendre le consentement, c'est l'envoyer : remise nominale ET rattrapage
  // horaire. Interrupteur coupé (ou illisible) = comportement de `main`.
  if (piece.type === "autorisation_captation" && (await allumageExemplaireCaptation()) === null) {
    return { ok: false, raison: "type_non_rendu", message: MESSAGES.type_non_rendu };
  }

  const snap = instantane(piece.metadata);
  if (snap === null) {
    return { ok: false, raison: "instantane_absent", message: MESSAGES.instantane_absent };
  }

  // ── 🔴 LE GABARIT A-T-IL CHANGÉ DEPUIS LA SIGNATURE ? ─────────────────────
  //
  // L'instantané ci-dessus garantit la fidélité des DONNÉES. Il ne disait rien
  // du TEXTE : on rejouait de vieilles données à travers le composant
  // d'aujourd'hui. Retoucher une convention réécrivait donc rétroactivement
  // l'exemplaire signé de toutes celles déjà signées — des clauses jamais lues
  // par le signataire, sous un document présenté comme sa copie, et dont
  // l'empreinte scellée ne correspond plus.
  //
  // La règle de l'en-tête vaut pour les deux axes : « le dire vaut mieux qu'un
  // PDF reconstruit dont personne ne pourrait garantir la fidélité ».
  //
  // 🔑 2026-09-30 — le gabarit de la version SIGNÉE est rendu s'il a été
  // archivé (`templates/archives/`) ; seul un texte non conservé est refusé.
  const Composant = composantGabarit(piece.type, versionGabaritInstantane(snap));
  if (Composant === null) {
    return { ok: false, raison: "gabarit_modifie", message: MESSAGES.gabarit_modifie };
  }

  const lignes = await prisma.documentSignature.findMany({
    where: { documentGenereId, revokedAt: null },
    select: {
      partie: true,
      signataireNom: true,
      signataireQualite: true,
      signeAt: true,
      selfHash: true,
      methode: true,
      provider: true,
      signatureKey: true,
      imagePurgeeAt: true,
      mimeType: true,
      signatureSha256: true,
      recueilliParAdminId: true,
      // Sceau V4 du devis à formules : le choix imprimé sur l'exemplaire.
      hashVersion: true,
      choixOffre: true,
      choixOffreSha256: true,
    },
    // ⚠️ Même tri que la chaîne (`createdAt`, puis `id`) : trier sur `signeAt`
    // rendrait un ordre pouvant différer de celui du chaînage.
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (lignes.length === 0) {
    return { ok: false, raison: "aucune_signature", message: MESSAGES.aucune_signature };
  }

  // Lot I3 : nom de la personne qui a versé un scan papier. Lu seulement s'il y en a un ; une
  // panne ne bloque pas le rendu (la mention retombe sur un libellé neutre).
  const verseurs = new Map<string, string>();
  const idsVerseurs = [
    ...new Set(
      lignes
        .filter((l) => l.methode === "papier_scanne" && l.recueilliParAdminId != null)
        .map((l) => l.recueilliParAdminId as string),
    ),
  ];
  if (idsVerseurs.length > 0) {
    try {
      const admins = await prisma.adminUser.findMany({
        where: { id: { in: idsVerseurs } },
        select: { id: true, name: true },
      });
      for (const a of admins) verseurs.set(a.id, a.name);
    } catch {
      // libellé neutre
    }
  }

  const signatures: PreuvesParPartie = {};
  for (const l of lignes) {
    signatures[l.partie] = await versPreuve({
      ...l,
      verseParNom:
        l.recueilliParAdminId == null ? null : (verseurs.get(l.recueilliParAdminId) ?? null),
    });
  }

  // 🔴 Devis à formules : le choix SCELLÉ du client s'imprime à côté des signatures. Source =
  // `choixOffre` de la ligne client (sceau V4), JAMAIS `devis.choixRetenu` (vide tant que
  // l'acceptation n'a pas eu lieu, c'est-à-dire à la contresignature). Incohérence : rien n'est
  // imprimé, un avertissement part, le rendu n'est pas bloqué.
  let choixRetenu: ChoixImprimable | null = null;
  if (piece.type === "devis") {
    const ligneClient = lignes.find((l) => l.partie === "client" && l.choixOffre != null);
    if (ligneClient !== undefined) {
      const devis = await prisma.devis.findFirst({
        where: { documentGenereId, offreSha256: { not: null } },
        select: { numero: true, offre: true, offreSha256: true },
      });
      if (devis !== null && devis.offreSha256 !== null) {
        const r = choixImprimable(
          { offre: devis.offre, offreSha256: devis.offreSha256, numero: devis.numero },
          ligneClient,
        );
        if (r.ok) {
          choixRetenu = r.choix;
        } else {
          capturerMessage("Choix scellé non imprimé sur l'exemplaire signé", {
            level: "warning",
            tags: { action: "exemplaireSigne:choix", motif: r.motif },
            extra: { documentGenereId },
          });
        }
      }
    }
  }

  // 🔴 L'instantané est rejoué TEL QUEL, seules les signatures (et le choix scellé) sont
  // injectés. Écraser un autre champ ici ferait diverger l'exemplaire de la pièce signée.
  const rendu = await renderPdfToBuffer(
    React.createElement(Composant, {
      data: {
        ...snap.data,
        signatures,
        ...(choixRetenu !== null ? { choixRetenu } : {}),
      } as never,
      ...(snap.identite !== undefined ? { identite: snap.identite as never } : {}),
    }),
  );

  return {
    ok: true,
    buffer: rendu.buffer,
    nomFichier: nomFichierDocument({
      type: piece.type,
      numero: piece.numero,
      contexte: piece.client?.raisonSociale ?? piece.session?.titreSession ?? null,
      suffixe: "signee",
    }),
  };
}
