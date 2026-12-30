/**
 * Avenant 2.8 (PR 2512, lot S2) — l'ACCEPTATION dans l'espace apporteur.
 *
 * La fonction SERVEUR `deciderAvenant`, calquée sur la signature du contrat (`signature.ts`) :
 *
 *   1. le lien (jeton) et un dossier SIGNÉ (ni retiré, ni résilié) ;
 *   2. un avenant pour cet apporteur, encore « propose » (refus sinon : rien à accepter,
 *      ou statut déjà final) ;
 *   3. pour « accepte » : les 2 cases de l'article 7 de l'avenant, l'empreinte du texte lu
 *      (le texte stocké doit aussi être intègre : `texteAvenantSha256` = SHA-256 du
 *      `texteAvenant`), et celle du texte 2.8 (`texteContratSha256` = SHA-256 du contrat
 *      déployé : si le contrat a changé depuis la proposition, on refuse) ;
 *   4. le PDF de l'avenant avec son certificat de preuve, posé sur R2 ;
 *   5. l'écriture en base (statut `accepte` ou `decline`), conditionnée au statut lu : deux
 *      décisions simultanées n'en écrivent qu'une (`changerStatut`), et un double clic est
 *      idempotent. `enregistreAt` (date d'effet) n'est JAMAIS fixé ici : c'est l'enregistrement
 *      par Will en console (lot S3).
 *
 * « decline » n'a AUCUNE conséquence et arrête les relances ; aucun e-mail n'est envoyé ici.
 */

import "server-only";

import { timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { resumerNavigateur } from "@/lib/navigateur";
import { uploadToR2 } from "@/lib/r2-storage";
import { STATUTS_JURIDIQUES } from "@/lib/statut-juridique";

import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import { CONTRAT_V2_11_MARKDOWN, CONTRAT_VERSION_2_11 } from "../contrat-v2-11";
import { CONTRAT_V2_12_MARKDOWN, CONTRAT_VERSION_2_12 } from "../contrat-v2-12";
import { contrat2_11Actif } from "../interrupteur-contrat-2-11";
import { contrat2_12Actif } from "../interrupteur-contrat-2-12";
import { CONTRAT_V2_13_MARKDOWN, CONTRAT_VERSION_2_13 } from "../contrat-v2-13";
import { contrat2_13Actif } from "../interrupteur-contrat-2-13";
import { empreinte, texteDuContrat } from "../contrat-pdf";
import { lireDossierParLien } from "../donnees";
import { JETON_EMPRUNT } from "../emprunt/jeton-emprunt";
import { MESSAGE_SIGNATURE_EMPRUNT } from "../emprunt/message-signature";
import { dateFrancaise, etatDeLaPage, valeursDuContrat } from "../signature-regles";
import { entrepriseApporteurBloquee } from "../registre-apporteur-actif";
import { AvenantErreur, changerStatut } from "./depot";
import { rendreAvenantPdf } from "./acceptation-pdf";
import { signalerErreurReseau } from "../signaler";
import { alerterAvenantAccepte } from "../alerte-telegram";
import { adminPath } from "@/lib/admin-path";
import { SITE_URL } from "@/lib/site-url";
import { poserContratAccepte } from "./pieces";
import { remplirTexteAvenant2_8, sha256Texte, type ValeursAvenant2_8 } from "./console-texte";
import {
  casesCompletesAvenant,
  casesConnuesAvenant,
  casesConnuesDe,
  cleAvenantApporteur,
  detailDesCases,
  LIBELLE_REFUS_AVENANT,
  obligatoiresCochees,
  type PreuveAvenant,
} from "./acceptation-regles";
import {
  CASES_AVENANT_2_11,
  VERSIONS_SIGNEES_AVENANT_2_11,
  remplirTexteAvenant2_11,
} from "./texte-avenant-2-11";
import {
  CASES_AVENANT_2_12,
  VERSIONS_SIGNEES_AVENANT_2_12,
  remplirTexteAvenant2_12,
} from "./texte-avenant-2-12";
import {
  VERSIONS_SIGNEES_AVENANT_2_13,
  casesAvenant2_13,
  remplirTexteAvenant2_13,
} from "./texte-avenant-2-13";
import { numeroDeVersionCible } from "./noms-pieces";
import { ficheEnService } from "./fiche-acceptee";

export type DecisionAvenant = "accepte" | "decline";

export type ResultatDecision =
  | { ok: true; statut: "accepte" | "decline" }
  | { ok: false; raison: "introuvable" | "refus" | "panne"; message: string };

const INTROUVABLE = "Ce lien ne fonctionne plus.";

/** Égalité de deux empreintes hexadécimales (vide ou de longueur différente : jamais égales). */
function empreintesEgales(lue: string, calculee: string): boolean {
  if (!lue || lue.length !== calculee.length) return false;
  return timingSafeEqual(Buffer.from(lue, "utf8"), Buffer.from(calculee, "utf8"));
}

/** Le libellé contractuel du statut (« SAS », « Entrepreneur individuel »…), comme au contrat. */
function libelleStatut(valeur: string): string {
  return STATUTS_JURIDIQUES.find((s) => s.valeur === valeur)?.libelle ?? valeur;
}

/** Ce qu'il faut du dossier pour remplir l'avenant (les valeurs du contrat y suffisent). */
type DossierAvenant = {
  prenom: string;
  nom: string;
  statutJuridique: string | null;
  siren: string | null;
  siret?: string | null;
  adresse: string | null;
  denomination?: string | null;
  signeParSocieteAt: Date | null;
  contratSigneSha256?: string | null;
};

/**
 * Le texte de l'avenant REMPLI au nom de l'apporteur, figé au moment du clic : date
 * d'acceptation réelle, valeurs du dossier et empreinte du contrat signé. Le modèle stocké
 * en base (`ApporteurAvenant.texteAvenant`) reste, lui, non rempli et garde son empreinte.
 */
export function remplirAvenantAccepte(
  dossier: DossierAvenant,
  avenant: {
    texteAvenant: string;
    versionDepart: string;
    texteContratSha256: string;
    /**
     * « 2.11 » : avenant n° 2 (`remplirTexteAvenant2_11`) ; « 2.12 » : n° 3 (`remplirTexteAvenant2_12`) ; « 2.13 » :
     * n° 4 (`remplirTexteAvenant2_13`). Absent ou autre : avenant n° 1, comme avant.
     */
    versionCible?: string;
    /**
     * Avenant n° 2 d'un apporteur dont l'avenant n° 1 est en vigueur : sa ligne enregistrée (version signée d'alors, date
     * d'enregistrement). Absent : l'avenant n° 1 n'est pas en vigueur, rendu inchangé.
     */
    avenantUn?: { versionDepart: string; enregistreAt: Date } | null;
    /**
     * Avenant n° 3 d'un apporteur passé en 2.11 par l'avenant n° 2 : la version SIGNÉE et la date
     * d'enregistrement du n° 2. Absent : signataire direct de la 2.11.
     */
    avenantDeux?: {
      versionSignee: string;
      enregistreAt: Date;
      /** Passé aussi par l'avenant n° 1 avant le n° 2 : sa version et sa date d'enregistrement. */
      avenantUn?: { versionCible: string; enregistreAt: Date } | null;
    } | null;
    /**
     * Avenant n° 4 d'un apporteur passé par des avenants antérieurs : la version SIGNÉE et chaque avenant enregistré,
     * dans l'ordre. Absent : contrat signé dans la version de départ.
     */
    chemin?: CheminDesAvenants | null;
  },
  maintenant: Date,
  /**
   * Lecture seulement (écran de l'avenant n° 2) : ce qui tient lieu de date d'acceptation avant le clic, par exemple
   * « date de votre acceptation ». Absent : la date de `maintenant`, comme toujours. Le texte figé dans la preuve
   * est rempli SANS ce paramètre, au clic ; le modèle stocké et son empreinte ne bougent pas.
   */
  dateAcceptationAffichee?: string,
): { texte: string; sha256: string } {
  const v = valeursDuContrat(dossier, maintenant);
  const identite = v.identite;
  const portee =
    avenant.versionCible === CONTRAT_VERSION_2_11 &&
    avenant.avenantUn &&
    avenant.avenantUn.versionDepart !== avenant.versionDepart
      ? avenant.avenantUn
      : null;
  // Avenant n° 3 : passé en 2.11 par le n° 2, le texte dit la version signée ET la portée.
  const porteeDeux =
    avenant.versionCible === CONTRAT_VERSION_2_12 && avenant.avenantDeux
      ? avenant.avenantDeux
      : null;
  // Avenant n° 1 avant le n° 2 : cité lui aussi, dans l'ordre.
  const parUn = porteeDeux?.avenantUn
    ? `à la version ${porteeDeux.avenantUn.versionCible} par l'avenant n° 1 ayant pris effet le ${dateFrancaise(porteeDeux.avenantUn.enregistreAt)}, puis `
    : "";
  const valeurs: ValeursAvenant2_8 = {
    apporteurPartie: v.denomination ?? identite,
    apporteurStatut: libelleStatut(v.statutJuridique),
    apporteurSiren: v.siren,
    apporteurEtablissement: v.siret
      ? `SIRET de l'établissement ${v.siret}, dont l'établissement est situé ${v.siege}`
      : `dont l'adresse est ${v.siege}`,
    // Un entrepreneur individuel est partie en son nom propre : pas de représentant.
    apporteurRepresentant: v.denomination ? `, représentée par ${identite}` : "",
    // Signé avant la 2.8 puis porté à la version en vigueur par l'avenant n° 1 : le texte dit les deux, avec la date
    // d'effet du n° 1 ; la date de contresignature et l'empreinte restent celles du contrat SIGNÉ.
    versionSignee: porteeDeux
      ? `${porteeDeux.versionSignee}, portée ${parUn}à la version ${avenant.versionDepart} par l'avenant n° 2 ayant pris effet le ${dateFrancaise(porteeDeux.enregistreAt)}`
      : portee
        ? `${portee.versionDepart}, portée à la version ${avenant.versionDepart} par l'avenant n° 1 ayant pris effet le ${dateFrancaise(portee.enregistreAt)}`
        : avenant.versionDepart,
    dateContresignature: dateFrancaise(dossier.signeParSocieteAt ?? maintenant),
    // La preuve cite l'empreinte du contrat signé. Un dossier sans contresignature archivée
    // (donnée ancienne) garde une mention explicite plutôt qu'un champ vide.
    contratSigneSha256: dossier.contratSigneSha256 ?? "empreinte non disponible",
    apporteurSignataire: v.denomination
      ? `${v.denomination}, représentée par ${identite}`
      : identite,
    dateAcceptation: dateAcceptationAffichee ?? dateFrancaise(maintenant),
    contrat2_8Sha256: avenant.texteContratSha256,
  };
  if (avenant.versionCible === CONTRAT_VERSION_2_13) {
    if (!VERSIONS_SIGNEES_AVENANT_2_13.includes(avenant.versionDepart))
      throw new Error("Avenant n° 4 réservé aux contrats en version 2.6, 2.8, 2.9 ou 2.11");
    const { contrat2_8Sha256, versionSignee, ...reste } = valeurs;
    const texte4 = remplirTexteAvenant2_13(
      {
        ...reste,
        versionSignee: avenant.chemin ? phraseDuChemin(avenant.chemin) : versionSignee,
        contrat2_13Sha256: contrat2_8Sha256,
      },
      avenant.texteAvenant,
    );
    return { texte: texte4, sha256: sha256Texte(texte4) };
  }
  // On remplit le texte STOCKÉ (le modèle de la proposition), pas un modèle global : le texte
  // figé dans la preuve reste exactement celui que l'apporteur a lu.
  if (avenant.versionCible === CONTRAT_VERSION_2_11) {
    const { contrat2_8Sha256, ...reste } = valeurs;
    if (portee) {
      // La phrase de la version signée n'est pas une version : le contrôle des versions admises porte sur la version
      // EN VIGUEUR (même contrôle que `remplirTexteAvenant2_11`), et le modèle se remplit par le même moteur.
      if (!VERSIONS_SIGNEES_AVENANT_2_11.includes(avenant.versionDepart))
        throw new Error("Avenant n° 2 réservé aux contrats en version 2.8 ou 2.9");
      const texteP = remplirTexteAvenant2_8(
        valeurs,
        avenant.texteAvenant.replace("{{CONTRAT_JOINT_SHA256}}", "{{CONTRAT_2_8_SHA256}}"),
      );
      return { texte: texteP, sha256: sha256Texte(texteP) };
    }
    const texte2 = remplirTexteAvenant2_11(
      { ...reste, contrat2_11Sha256: contrat2_8Sha256 },
      avenant.texteAvenant,
    );
    return { texte: texte2, sha256: sha256Texte(texte2) };
  }
  if (avenant.versionCible === CONTRAT_VERSION_2_12) {
    const { contrat2_8Sha256, ...reste } = valeurs;
    if (porteeDeux) {
      // Même contrôle que `remplirTexteAvenant2_12`, sur la version EN VIGUEUR.
      if (!VERSIONS_SIGNEES_AVENANT_2_12.includes(avenant.versionDepart))
        throw new Error("Avenant n° 3 réservé aux contrats en version 2.11");
      const texteP = remplirTexteAvenant2_8(
        valeurs,
        avenant.texteAvenant.replace("{{CONTRAT_JOINT_SHA256}}", "{{CONTRAT_2_8_SHA256}}"),
      );
      return { texte: texteP, sha256: sha256Texte(texteP) };
    }
    const texte3 = remplirTexteAvenant2_12(
      { ...reste, contrat2_12Sha256: contrat2_8Sha256 },
      avenant.texteAvenant,
    );
    return { texte: texte3, sha256: sha256Texte(texte3) };
  }
  const texte = remplirTexteAvenant2_8(valeurs, avenant.texteAvenant);
  return { texte, sha256: sha256Texte(texte) };
}

export interface CheminDesAvenants {
  versionSignee: string;
  etapes: readonly { versionCible: string; enregistreAt: Date }[];
}

/** « 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le …, puis à la version … ». */
function phraseDuChemin({ versionSignee, etapes }: CheminDesAvenants): string {
  const suite = etapes.map(
    (x) =>
      `à la version ${x.versionCible} par l'avenant n° ${numeroDeVersionCible(x.versionCible)} ayant pris effet le ${dateFrancaise(x.enregistreAt)}`,
  );
  return `${versionSignee}, portée ${suite.join(", puis ")}`;
}

/** Les avenants ENREGISTRÉS de l'apporteur avant le n° 4, ou `null` s'il n'y en a aucun. */
export async function lireCheminDesAvenants(
  apporteurId: string,
): Promise<CheminDesAvenants | null> {
  const lignes = await prisma.apporteurAvenant.findMany({
    where: { apporteurId, statut: "enregistre" },
    orderBy: { numero: "asc" },
    select: { versionDepart: true, versionCible: true, enregistreAt: true },
  });
  const etapes = lignes.flatMap((l) =>
    l.enregistreAt ? [{ versionCible: l.versionCible, enregistreAt: l.enregistreAt }] : [],
  );
  return etapes.length > 0 ? { versionSignee: lignes[0]!.versionDepart, etapes } : null;
}

/** La ligne de l'avenant n° 1 ENREGISTRÉ de l'apporteur (en vigueur), ou `null` : sa version de départ et sa date. */
export async function lireAvenantUnEnVigueur(apporteurId: string) {
  const ligne = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId, versionCible: "2.8", statut: "enregistre" },
    orderBy: { numero: "desc" },
    select: { versionDepart: true, enregistreAt: true },
  });
  return ligne?.enregistreAt
    ? { versionDepart: ligne.versionDepart, enregistreAt: ligne.enregistreAt }
    : null;
}

/**
 * L'avenant n° 2 (2.11) par lequel l'apporteur est passé en 2.11, ou `null` (signataire direct). Lit le DERNIER
 * avenant enregistré (celui qui porte la 2.11) et le PREMIER, dont la version de départ est la version signée.
 * `avenantUn` : l'avenant n° 1 (2.8) enregistré avant lui, s'il y en a un.
 */
export async function lireAvenantDeuxEnVigueur(apporteurId: string) {
  const lignes = await prisma.apporteurAvenant.findMany({
    where: { apporteurId, statut: "enregistre" },
    orderBy: { numero: "asc" },
    select: { versionDepart: true, versionCible: true, enregistreAt: true },
  });
  const dernier = lignes.at(-1);
  if (!dernier?.enregistreAt || dernier.versionCible !== CONTRAT_VERSION_2_11) return null;
  const un = lignes.find((l) => l.versionCible === "2.8");
  return {
    versionSignee: lignes[0]!.versionDepart,
    enregistreAt: dernier.enregistreAt,
    ...(un?.enregistreAt
      ? { avenantUn: { versionCible: un.versionCible, enregistreAt: un.enregistreAt } }
      : {}),
  };
}

/** Alerte interne. Jamais bloquante : l'acceptation est déjà écrite. */
async function prevenirEquipe(apporteurId: string, avenantId: string): Promise<void> {
  try {
    await alerterAvenantAccepte({
      avenantId,
      lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${apporteurId}?onglet=contrat`)}`,
    });
  } catch (err) {
    signalerErreurReseau("avenant : alerte à l'équipe", err);
  }
}

/** Ce qui distingue les avenants n° 2, 3 et 4 à l'acceptation ; `null` : avenant n° 1. */
function choixDe(versionCible: string | undefined, versionDepart = "") {
  if (versionCible === CONTRAT_VERSION_2_13) {
    const cases = casesAvenant2_13(versionDepart);
    return {
      contrat: CONTRAT_V2_13_MARKDOWN,
      cases,
      actif: contrat2_13Actif,
      messageCases:
        cases.length > 2 ? LIBELLE_REFUS_AVENANT.cases_2_11 : LIBELLE_REFUS_AVENANT.cases,
      avecAvenantPrecedent: async (a: { apporteurId: string }) => ({
        chemin: await lireCheminDesAvenants(a.apporteurId),
      }),
    };
  }
  if (versionCible === CONTRAT_VERSION_2_11) {
    return {
      contrat: CONTRAT_V2_11_MARKDOWN,
      cases: CASES_AVENANT_2_11,
      actif: contrat2_11Actif,
      messageCases: LIBELLE_REFUS_AVENANT.cases_2_11,
      avecAvenantPrecedent: async (a: { apporteurId: string }) => ({
        avenantUn: await lireAvenantUnEnVigueur(a.apporteurId),
      }),
    };
  }
  if (versionCible === CONTRAT_VERSION_2_12) {
    return {
      contrat: CONTRAT_V2_12_MARKDOWN,
      cases: CASES_AVENANT_2_12,
      actif: contrat2_12Actif,
      messageCases: LIBELLE_REFUS_AVENANT.cases,
      avecAvenantPrecedent: async (a: { apporteurId: string }) => ({
        avenantDeux: await lireAvenantDeuxEnVigueur(a.apporteurId),
      }),
    };
  }
  return null;
}

export async function deciderAvenant(e: {
  apporteurId: string;
  jeton: string;
  decision: DecisionAvenant;
  cases: readonly string[];
  ipHash: string | null;
  userAgent: string | null;
  /** SHA-256 du texte de l'avenant AFFICHÉ (exigé pour « accepte » comme pour « decline »). */
  empreinteLue: string;
  /** Avenant n° 4 : SHA-256 de la fiche jointe que la page montrait. Exigé pour « accepte ». */
  ficheLue?: string;
  maintenant?: Date;
}): Promise<ResultatDecision> {
  // « Voir en tant que » sur un apporteur RÉEL : aucune réponse à un avenant, même en « Agir comme
  // lui » (décision de Will, N1). Contrôlé AVANT toute lecture ; import paresseux, rien sinon.
  if (e.jeton === JETON_EMPRUNT) {
    const { signatureInterditeEnEmprunt } = await import("../emprunt/verification");
    if (await signatureInterditeEnEmprunt(e.apporteurId, "avenant")) {
      return { ok: false, raison: "refus", message: MESSAGE_SIGNATURE_EMPRUNT };
    }
  }
  const dossier = await lireDossierParLien(e.apporteurId, e.jeton);
  // Mode restreint (retiré du réseau) : aucune acceptation (résilié : plus de lien).
  if (!dossier || dossier.restreint) {
    return { ok: false, raison: "introuvable", message: INTROUVABLE };
  }
  if (etatDeLaPage(dossier.statut) !== "signe") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.non_signe };
  }

  const avenant = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId: dossier.id },
    orderBy: { numero: "desc" },
  });
  // Aucun avenant, ou un avenant retiré : rien à accepter. Avenant n° 2 ou n° 3 alors que l'interrupteur de son
  // contrat est éteint : rien à accepter non plus (aucune réponse n'est écrite).
  const choix = choixDe(avenant?.versionCible, avenant?.versionDepart);
  if (!avenant || avenant.statut === "retire" || (choix && !choix.actif())) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.rien_a_accepter };
  }
  // Idempotence : un double clic ne réécrit jamais (le statut est déjà la décision).
  if (avenant.statut === e.decision) return { ok: true, statut: e.decision };
  // Statut déjà final (enregistre, decline pour une acceptation, accepte pour un refus…) : refus.
  if (avenant.statut !== "propose") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.statut_final };
  }

  // Course perdue (double clic, deux onglets) : le statut a changé entre la lecture et
  // l'écriture. Si la décision est déjà actée, c'est idempotent ; sinon, refus.
  const rattraperCourse = async (
    decision: DecisionAvenant,
    err: unknown,
  ): Promise<ResultatDecision> => {
    if (err instanceof AvenantErreur) {
      const relu = await prisma.apporteurAvenant.findUnique({ where: { id: avenant.id } });
      if (relu?.statut === decision) return { ok: true, statut: decision };
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.statut_final };
    }
    throw err;
  };

  const maintenant = e.maintenant ?? new Date();

  if (e.decision === "accepte") {
    // Avenants n° 2 et n° 3 : les cases de leur article 5 (seules les obligatoires comptent). Contrôle refait ICI,
    // jamais confié au navigateur.
    const cases = choix
      ? casesConnuesDe(choix.cases, [...e.cases])
      : casesConnuesAvenant([...e.cases]);
    if (choix ? !obligatoiresCochees(choix.cases, cases) : !casesCompletesAvenant(cases)) {
      return {
        ok: false,
        raison: "refus",
        message: choix ? choix.messageCases : LIBELLE_REFUS_AVENANT.cases,
      };
    }
    // Aucun contrat ni commission sans SIREN actif : entreprise fermée au registre (sans justificatif récent)
    // ou lecture en panne : refus, rien n'est écrit. « Refuser » reste toujours permis.
    let entrepriseBloquee = true;
    try {
      entrepriseBloquee = await entrepriseApporteurBloquee(prisma, dossier.id, maintenant);
    } catch (err) {
      signalerErreurReseau("avenant : lecture du registre de l'entreprise", err);
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT.entreprise_inactive };
    }
    if (entrepriseBloquee) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.entreprise_inactive };
    }
    // Le texte stocké doit être intègre, et la personne doit avoir LU ce texte exact.
    if (!empreintesEgales(avenant.texteAvenantSha256, empreinte(avenant.texteAvenant))) {
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }
    if (!empreintesEgales(e.empreinteLue, avenant.texteAvenantSha256)) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }
    // Le texte du contrat proposé est figé par son empreinte : si le contrat déployé a changé
    // depuis la proposition, l'apporteur accepterait un autre texte que celui annoncé.
    const contratDeploye = choix ? choix.contrat : CONTRAT_V2_MARKDOWN;
    if (!empreintesEgales(avenant.texteContratSha256, empreinte(contratDeploye))) {
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }

    // Avenant n° 4 : la fiche jointe fait partie de ce qui est accepté (« annexes comprises »). Absente : rien.
    const fiche =
      avenant.versionCible === CONTRAT_VERSION_2_13 ? await ficheEnService() : undefined;
    if (fiche === null) {
      signalerErreurReseau(
        "avenant : fiche des commissions absente à l'acceptation",
        new Error("aucune version en service de la fiche des commissions"),
      );
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT.fiche_absente };
    }

    // Une autre fiche déposée depuis l'affichage : la personne ne l'a pas lue.
    if (fiche && !empreintesEgales(e.ficheLue ?? "", fiche.sha256)) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }

    // Le texte ACCEPTÉ est le texte rempli (date du clic comprise) : on le fige dans la
    // preuve JSON, à côté de l'empreinte du modèle déjà stockée en base.
    let rempli: { texte: string; sha256: string };
    let contratRempli: { texte: string; sha256: string } | null = null;
    try {
      rempli = remplirAvenantAccepte(
        dossier,
        choix
          ? { ...avenant, ...(await choix.avecAvenantPrecedent({ apporteurId: dossier.id })) }
          : avenant,
        maintenant,
      );
      // Avenants n° 2 et n° 3 : le contrat joint est LISIBLE (sans champ `{{…}}`) ; son texte rempli est figé dans la
      // preuve, à côté de l'empreinte du modèle (celle que la personne a vue et que l'on vérifie plus haut).
      if (choix) {
        const texte = texteDuContrat(
          valeursDuContrat(dossier, maintenant),
          avenant.versionCible,
          choix.contrat,
        );
        if (texte.includes("{{"))
          throw new Error(`Contrat ${avenant.versionCible} : champ non rempli`);
        contratRempli = { texte, sha256: sha256Texte(texte) };
      }
    } catch (err) {
      // Dossier incomplet (champ manquant) : refus clair, rien n'est écrit, l'équipe est prévenue (même moyen que
      // les pièces de l'e-mail d'enregistrement). Le message de l'erreur ne porte que le nom d'un champ.
      signalerErreurReseau("avenant : texte rempli au clic", err);
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.dossier_incomplet };
    }
    const preuve: PreuveAvenant = {
      cases,
      ...(choix ? { casesDetail: detailDesCases(choix.cases, cases) } : {}),
      ipHash: e.ipHash,
      navigateur: resumerNavigateur(e.userAgent),
      accepteAt: maintenant.toISOString(),
      texteAvenantSha256: avenant.texteAvenantSha256,
      texteRempli: rempli.texte,
      texteRempliSha256: rempli.sha256,
      texteContratSha256: avenant.texteContratSha256,
      ...(contratRempli
        ? { contratRempli: contratRempli.texte, contratRempliSha256: contratRempli.sha256 }
        : {}),
      ...(fiche ? { ficheCommissions: fiche } : {}),
      versionDepart: avenant.versionDepart,
      versionCible: avenant.versionCible,
    };

    const pdf = await rendreAvenantPdf({
      texteAvenant: rempli.texte,
      versionDepart: avenant.versionDepart,
      versionCible: avenant.versionCible,
      preuve,
    });
    const pdfCle = choix
      ? cleAvenantApporteur(
          dossier.id,
          avenant.texteAvenantSha256,
          maintenant,
          avenant.versionCible,
        )
      : cleAvenantApporteur(dossier.id, avenant.texteAvenantSha256, maintenant);
    await uploadToR2(pdfCle, pdf, "application/pdf", {
      sha256: avenant.texteAvenantSha256,
      apporteurId: dossier.id,
    });

    // Le contrat 2.8 accepté est conservé tout de suite : une correction déployée plus tard ne
    // doit pas rendre l'enregistrement en console impossible.
    // Sans contrat rempli (avenant n° 1) : l'appel d'avant, à trois arguments.
    if (contratRempli) {
      await poserContratAccepte(
        dossier.id,
        avenant.texteContratSha256,
        avenant.versionCible,
        contratRempli,
      );
    } else {
      await poserContratAccepte(dossier.id, avenant.texteContratSha256, avenant.versionCible);
    }

    try {
      await changerStatut(avenant.id, "accepte", { preuve, accepteAt: maintenant, pdfCle });
      await prevenirEquipe(dossier.id, avenant.id);
      return { ok: true, statut: "accepte" };
    } catch (err) {
      return rattraperCourse("accepte", err);
    }
  }

  // Un onglet resté sur un ANCIEN avenant ne refuse pas le nouveau.
  if (!empreintesEgales(e.empreinteLue, avenant.texteAvenantSha256)) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.texte_modifie };
  }

  try {
    // Avenant n° 4 : un refus a une conséquence (article 8.3). Sa date et le texte refusé sont gardés.
    await changerStatut(
      avenant.id,
      "decline",
      avenant.versionCible === CONTRAT_VERSION_2_13
        ? {
            preuve: {
              refuseAt: maintenant.toISOString(),
              ipHash: e.ipHash,
              navigateur: resumerNavigateur(e.userAgent),
              empreinteTexte: avenant.texteAvenantSha256,
              versionDepart: avenant.versionDepart,
              versionCible: avenant.versionCible,
            },
          }
        : {},
    );
    return { ok: true, statut: "decline" };
  } catch (err) {
    return rattraperCourse("decline", err);
  }
}
