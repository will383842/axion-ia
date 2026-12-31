// @vitest-environment node

/**
 * Lot P4 — pièces « attestations » en charte v2 (refonte 2027).
 *
 * Ce que la refonte promet, et que ce test tient pièce par pièce, variante par variante :
 *  1. le TEXTE est celui de la pièce actuelle (outil `texte-identique` de P0), mêmes données ;
 *  2. les mentions légales sont là : L.6313-7 (attestations), R.6332-26 (certificat), heures en
 *     centièmes, QR de vérification, filigrane COPIE ;
 *  3. le rendu réel (`renderPdfToBuffer`) aboutit, QR compris ;
 *  4. aucun bleu, aucune couleur hors `charte/v2`, aucun texte sous 8 pt ;
 *  5. les nombres attendus sont calculés depuis les fixtures, jamais recopiés en dur.
 *
 * Ces pièces ne sont émises nulle part : aucun import de production ne les atteint.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it } from "vitest";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { CHARTE2_COULEURS, TAILLE_MINIMALE_PT } from "@/server/qualiopi/documents/charte/v2";
import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";
import { LEGAL_MENTIONS, formatHeuresCentiemes } from "@/server/qualiopi/legal/legal-mentions";
import { heuresMinutesFr } from "@/server/qualiopi/evaluations/heures-suivies";
import { lirePositionnement } from "@/server/qualiopi/positionnement/lecture-positionnement";
// Ces brouillons reprennent le texte de la v2, archivée depuis le dessin v3 (REFONTE-483).
import { AttestationPdf } from "../../archives/attestation.v2";
import { AttestationPartiellePdf } from "../../archives/attestation-partielle.v2";
import { CertificatRealisationPdf } from "../../archives/certificat-realisation.v2";
import { ReleveConnexionPdf } from "../../releve-connexion";
import { EvaluationRealiseePdf } from "../../evaluation-realisee";
import { SatisfactionRempliePdf } from "../../satisfaction-remplie";
import { PositionnementRempliPdf } from "../../positionnement-rempli";
import type { AttestationData } from "../attestation";
import type { AttestationPartielleData } from "../attestation-partielle";
import type { CertificatRealisationData } from "../certificat-realisation";
import type { ReleveConnexionData } from "../releve-connexion";
import type { EvaluationRealiseeData } from "../evaluation-realisee";
import type { SatisfactionRemplieData } from "../satisfaction-remplie";
import type { PositionnementRempliData } from "../positionnement-rempli";
import { AttestationPdf2027 } from "../attestation";
import { AttestationPartiellePdf2027 } from "../attestation-partielle";
import { CertificatRealisationPdf2027 } from "../certificat-realisation";
import { ReleveConnexionPdf2027 } from "../releve-connexion";
import { EvaluationRealiseePdf2027 } from "../evaluation-realisee";
import { SatisfactionRempliePdf2027 } from "../satisfaction-remplie";
import { PositionnementRempliPdf2027 } from "../positionnement-rempli";
import { comparerTexteIdentique, exigerTexteIdentique } from "./texte-identique";

// ============================================================
// Fixtures (formes des gabarits actuels ; aucune valeur commerciale)
// ============================================================

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "84691234567",
  qualiopi: "FR-2024-001",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 75001 Paris",
  adresseExercice: "1 rue de la Paix, 75001 Paris",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://www.axion-ia.fr",
  referentHandicapEmail: "handicap@axion-ia.fr",
  dpoEmail: "dpo@axion-ia.fr",
};

/** PNG 1×1 : un QR de substitution que le moteur sait embarquer. */
const QR_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const QR_TOKEN = "jeton-de-test";

const ATTESTATION: AttestationData = {
  numero: "AXI-ATT-2026-001",
  dateEmission: "06/06/2026",
  identite: IDENTITE,
  dirigeant: "Alice Dupont",
  beneficiaire: { nom: "Martin", prenom: "Jean", entreprise: "Acme SAS", fonction: "Directeur" },
  formation: {
    intitule: "IA appliquée",
    objectifs: "Maîtriser l'IA générative",
    dureeHeures: 14,
    dateDebut: "01/06/2026",
    dateFin: "02/06/2026",
    modalite: "Présentiel",
    formateur: "Bob",
  },
  resultats: {
    heuresSuivies: 13.5,
    heuresTotales: 14,
    evaluationObtenue: "Validée — score 88 %",
    competencesAcquises: "Prompt engineering",
    competencesReserves: "Partiellement acquis : automatisation",
  },
  qrToken: QR_TOKEN,
  qrDataUrl: QR_DATA_URL,
};

const PARTIELLE: AttestationPartielleData = {
  numero: "AXI-ATT-2026-002",
  dateEmission: "06/06/2026",
  identite: IDENTITE,
  dirigeant: "Alice Dupont",
  beneficiaire: { nom: "Bernard", prenom: "Sophie" },
  formation: {
    intitule: "IA appliquée",
    objectifs: "Maîtriser l'IA générative",
    dureeHeures: 14,
    dateDebut: "01/06/2026",
    dateFin: "02/06/2026",
    modalite: "Distanciel",
    formateur: "Bob",
    natureAction: "action_formation",
  },
  resultats: {
    heuresSuivies: 10.25,
    heuresTotales: 14,
    evaluationObtenue: "Non validée — score 40 %",
    competencesPartiellesValidees: "Modules 1-3",
  },
  qrToken: QR_TOKEN,
  qrDataUrl: QR_DATA_URL,
};

const CERTIFICAT: CertificatRealisationData = {
  numero: "AXI-CERT-2026-001",
  dateEmission: "06/06/2026",
  identite: IDENTITE,
  dirigeant: "Alice Dupont",
  entreprise: {
    raisonSociale: "Acme SAS",
    siret: "98765432100011",
    adresse: "2 rue Neuve, 69001 Lyon",
  },
  stagiaire: { nom: "Leroy", prenom: "Pierre", fonction: "Responsable RH" },
  intituleAction: "IA appliquée",
  dateDebut: "01/06/2026",
  dateFin: "02/06/2026",
  dureeHeures: 7.5,
  natureAction: "action_formation",
  modalite: "hybride",
  qrToken: QR_TOKEN,
  qrDataUrl: QR_DATA_URL,
};

const PREUVE: PreuveSignature = {
  signataireNom: "Sophie Martin",
  signataireQualite: "Formatrice",
  signeAtLisible: "10/06/2026 17:05",
  empreinte: "a".repeat(64),
  methode: "trace",
  imageSrc: QR_DATA_URL,
};

const RELEVE: ReleveConnexionData = {
  numero: "RELCO-2026-001",
  intituleFormation: "IA Générative pour professionnels",
  plateforme: "Zoom",
  idReunion: "123 456 789",
  date: "10 juin 2026",
  horairesSession: "09h00–17h00",
  nomFormateur: "Sophie Martin",
  dureeMinimaleRequisePercent: 80,
  participants: [
    {
      nomPrenom: "Jean Dupont",
      heureConnexion: "09h01",
      heureDeconnexion: "17h02",
      dureeEffective: "7h01",
      presenceValidee: true,
    },
    {
      nomPrenom: "Marie Lefebvre",
      heureConnexion: "09h05",
      heureDeconnexion: "16h30",
      dureeEffective: "6h25",
      presenceValidee: false,
    },
  ],
};

const EVALUATION: EvaluationRealiseeData = {
  reference: "EVA-9a8b7c6d",
  nomStagiaire: "Camille Martin",
  intituleFormation: "IA générative pour l'immobilier",
  evalueeLe: "12 septembre 2026 à 16:30",
  tireeLe: "30 septembre 2026 à 00:53",
  scoreObtenu: 8,
  scoreMax: 9,
  scorePct: 89,
  niveauGlobal: "acquis",
  reussite: true,
  competences: [
    { libelle: "Rédiger un prompt", note: 3, observations: "Autonome" },
    { libelle: "Vérifier une réponse" },
  ],
  recommandations: null,
};

const SATISFACTION: SatisfactionRemplieData = {
  reference: "SAT-5e6f7a8b",
  moment: "chaud",
  nomStagiaire: "Camille Martin",
  intituleFormation: "IA générative pour l'immobilier",
  debutSession: "11 septembre 2026 à 09:00",
  finSession: "12 septembre 2026 à 17:00",
  reponduLe: "12 septembre 2026 à 17:20",
  tireeLe: "30 septembre 2026 à 00:53",
  saisieOrganisme: false,
  noteGlobale: 4,
  commentaire: "Très concret",
  objectifsAtteints: null,
  pointsForts: "Les exercices",
  axesAmelioration: null,
};

const POSITIONNEMENT: PositionnementRempliData = {
  reference: "POS-1a2b3c4d",
  nomStagiaire: "Camille Martin",
  intituleFormation: "IA générative pour l'immobilier",
  debutSession: "5 septembre 2026 à 09:00",
  reponduLe: "4 septembre 2026 à 23:12",
  chronologie: "avant le début de la session",
  reponduAvantDebut: true,
  tireeLe: "14 septembre 2026 à 14:30",
  positionnement: {
    fonction: "Assistante de direction",
    secteur: "Immobilier",
    outilsUtilises: null,
    frequenceUsage: "Jamais",
    attentes: "Gagner du temps sur les annonces",
    tacheVisee: "Les comptes rendus de visite",
    niveaux: [{ objectif: "Rédiger des annonces", niveau: 2, libelle: "Quelques notions" }],
    besoinAdaptation: true,
    precisionDansLaReponse: true,
    saisieAdmin: false,
    saisieOrganisme: {
      objectifsAtteints: null,
      pointsForts: null,
      axesAmelioration: null,
      commentaire: null,
    },
  },
};

// ============================================================
// Les variantes : deux rendus (ancien, v2027) des MÊMES données
// ============================================================

interface Cas {
  readonly nom: string;
  readonly ancien: React.ReactElement;
  readonly nouveau: React.ReactElement;
  /** `true` : l'en-tête et le pied de l'ancienne pièce sont ceux de la charte v1 (comparaison du document entier). */
  readonly pageCharteV1: boolean;
}

const e = React.createElement;

/** Copie sans les clés données (`exactOptionalPropertyTypes` : jamais `undefined` posé à la main). */
function sans<T extends object, K extends keyof T>(objet: T, ...cles: K[]): Omit<T, K> {
  const copie = { ...objet };
  for (const c of cles) delete copie[c];
  return copie;
}
const SAISIE = lirePositionnement({ saisie_admin: true, commentaire: "Saisi par la console" });

const CAS: readonly Cas[] = [
  {
    nom: "attestation complète (QR, réserves)",
    ancien: e(AttestationPdf, { data: ATTESTATION }),
    nouveau: e(AttestationPdf2027, { data: ATTESTATION }),
    pageCharteV1: true,
  },
  {
    nom: "attestation complète (sans QR, sans dirigeant, COPIE)",
    ancien: e(AttestationPdf, {
      data: { ...sans(ATTESTATION, "qrToken", "qrDataUrl", "dirigeant"), estCopie: true },
    }),
    nouveau: e(AttestationPdf2027, {
      data: { ...sans(ATTESTATION, "qrToken", "qrDataUrl", "dirigeant"), estCopie: true },
    }),
    pageCharteV1: true,
  },
  {
    nom: "attestation partielle",
    ancien: e(AttestationPartiellePdf, { data: PARTIELLE }),
    nouveau: e(AttestationPartiellePdf2027, { data: PARTIELLE }),
    pageCharteV1: true,
  },
  {
    nom: "attestation partielle (aucune heure suivie, COPIE)",
    ancien: e(AttestationPartiellePdf, {
      data: {
        ...PARTIELLE,
        resultats: { ...PARTIELLE.resultats, heuresSuivies: 0 },
        estCopie: true,
      },
    }),
    nouveau: e(AttestationPartiellePdf2027, {
      data: {
        ...PARTIELLE,
        resultats: { ...PARTIELLE.resultats, heuresSuivies: 0 },
        estCopie: true,
      },
    }),
    pageCharteV1: true,
  },
  {
    nom: "certificat de réalisation",
    ancien: e(CertificatRealisationPdf, { data: CERTIFICAT }),
    nouveau: e(CertificatRealisationPdf2027, { data: CERTIFICAT }),
    pageCharteV1: true,
  },
  {
    nom: "certificat de réalisation (sans QR ni option, NDA absent, COPIE)",
    ancien: e(CertificatRealisationPdf, {
      data: {
        ...sans(CERTIFICAT, "qrToken", "modalite", "natureAction"),
        estCopie: true,
        identite: { ...IDENTITE, nda: "", qualiopi: "" },
      },
    }),
    nouveau: e(CertificatRealisationPdf2027, {
      data: {
        ...sans(CERTIFICAT, "qrToken", "modalite", "natureAction"),
        estCopie: true,
        identite: { ...IDENTITE, nda: "", qualiopi: "" },
      },
    }),
    pageCharteV1: true,
  },
  {
    nom: "relevé de connexion (cadres vides)",
    ancien: e(ReleveConnexionPdf, { data: RELEVE, identite: IDENTITE }),
    nouveau: e(ReleveConnexionPdf2027, { data: RELEVE, identite: IDENTITE }),
    pageCharteV1: false,
  },
  {
    nom: "relevé de connexion (preuves apposées, COPIE)",
    ancien: e(ReleveConnexionPdf, {
      data: {
        ...RELEVE,
        estCopie: true,
        signatures: {
          formateur: PREUVE,
          responsable_pedagogique: {
            ...PREUVE,
            imageSrc: null,
            methode: "confirmation_accessible",
          },
        },
      },
      identite: IDENTITE,
    }),
    nouveau: e(ReleveConnexionPdf2027, {
      data: {
        ...RELEVE,
        estCopie: true,
        signatures: {
          formateur: PREUVE,
          responsable_pedagogique: {
            ...PREUVE,
            imageSrc: null,
            methode: "confirmation_accessible",
          },
        },
      },
      identite: IDENTITE,
    }),
    pageCharteV1: false,
  },
  {
    nom: "évaluation réalisée",
    ancien: e(EvaluationRealiseePdf, { data: EVALUATION, identite: IDENTITE }),
    nouveau: e(EvaluationRealiseePdf2027, { data: EVALUATION, identite: IDENTITE }),
    pageCharteV1: false,
  },
  {
    nom: "satisfaction remplie",
    ancien: e(SatisfactionRempliePdf, { data: SATISFACTION, identite: IDENTITE }),
    nouveau: e(SatisfactionRempliePdf2027, { data: SATISFACTION, identite: IDENTITE }),
    pageCharteV1: false,
  },
  {
    nom: "satisfaction remplie (saisie par l'organisme, à froid)",
    ancien: e(SatisfactionRempliePdf, {
      data: { ...SATISFACTION, moment: "froid", saisieOrganisme: true, noteGlobale: null },
      identite: IDENTITE,
    }),
    nouveau: e(SatisfactionRempliePdf2027, {
      data: { ...SATISFACTION, moment: "froid", saisieOrganisme: true, noteGlobale: null },
      identite: IDENTITE,
    }),
    pageCharteV1: false,
  },
  {
    nom: "positionnement rempli",
    ancien: e(PositionnementRempliPdf, { data: POSITIONNEMENT, identite: IDENTITE }),
    nouveau: e(PositionnementRempliPdf2027, { data: POSITIONNEMENT, identite: IDENTITE }),
    pageCharteV1: false,
  },
  {
    nom: "positionnement rempli (saisie par l'organisme)",
    ancien: e(PositionnementRempliPdf, {
      data: { ...POSITIONNEMENT, positionnement: SAISIE },
      identite: IDENTITE,
    }),
    nouveau: e(PositionnementRempliPdf2027, {
      data: { ...POSITIONNEMENT, positionnement: SAISIE },
      identite: IDENTITE,
    }),
    pageCharteV1: false,
  },
  {
    nom: "positionnement rempli (aucun niveau déclaré, pas de précision)",
    ancien: e(PositionnementRempliPdf, {
      data: {
        ...POSITIONNEMENT,
        positionnement: {
          ...POSITIONNEMENT.positionnement,
          niveaux: [],
          precisionDansLaReponse: false,
        },
      },
      identite: IDENTITE,
    }),
    nouveau: e(PositionnementRempliPdf2027, {
      data: {
        ...POSITIONNEMENT,
        positionnement: {
          ...POSITIONNEMENT.positionnement,
          niveaux: [],
          precisionDansLaReponse: false,
        },
      },
      identite: IDENTITE,
    }),
    pageCharteV1: false,
  },
];

// ============================================================
// Outils d'arbre
// ============================================================

type Noeud = React.ReactElement<Record<string, unknown>>;

/** Appelle les composants-fonctions purs (comme `collectPdfText`) et rend l'arbre d'hôtes @react-pdf. */
function deplier(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return node.map(deplier);
  if (!React.isValidElement(node)) return node;
  const el = node as Noeud;
  if (typeof el.type === "function") {
    return deplier((el.type as (p: unknown) => React.ReactNode)(el.props));
  }
  return {
    ...el,
    props: { ...el.props, children: deplier(el.props["children"] as React.ReactNode) },
  };
}

/** L'unique page d'un `<Document>` : ses propriétés (titre, numéro, COPIE) et son corps. */
function page(doc: React.ReactElement): { props: Record<string, unknown>; corps: React.ReactNode } {
  const racine = doc as Noeud;
  const document =
    typeof racine.type === "function"
      ? (racine.type as (p: unknown) => Noeud)(racine.props)
      : racine;
  const p = document.props["children"] as Noeud;
  return { props: p.props, corps: p.props["children"] as React.ReactNode };
}

function toutesLesValeursDeStyle(
  node: React.ReactNode,
  cle: string,
  sortie: unknown[] = [],
): unknown[] {
  if (Array.isArray(node)) {
    node.forEach((n) => toutesLesValeursDeStyle(n, cle, sortie));
    return sortie;
  }
  if (!React.isValidElement(node)) return sortie;
  const el = node as Noeud;
  const aplatir = (st: unknown): void => {
    if (Array.isArray(st)) st.forEach(aplatir);
    else if (st && typeof st === "object" && cle in (st as object)) {
      sortie.push((st as Record<string, unknown>)[cle]);
    }
  };
  aplatir(el.props["style"]);
  toutesLesValeursDeStyle(el.props["children"] as React.ReactNode, cle, sortie);
  return sortie;
}

const texte = (n: React.ReactNode): string => collectPdfTextNormalized(n);

// ============================================================
// 1. Le texte est celui de la pièce actuelle
// ============================================================

describe("texte identique ancien / v2027 (mêmes données)", () => {
  for (const cas of CAS) {
    it(`${cas.nom} : corps de page identique, titre et numéro identiques`, () => {
      const a = page(cas.ancien);
      const n = page(cas.nouveau);
      expect(n.props["docTitle"]).toBe(a.props["docTitle"]);
      expect(n.props["docNumber"]).toBe(a.props["docNumber"]);
      expect(n.props["identite"]).toStrictEqual(a.props["identite"]);
      // Le filigrane COPIE suit la donnée, des deux côtés.
      expect(n.props["estCopie"]).toBe(a.props["estCopie"]);
      exigerTexteIdentique(a.corps, n.corps);
    });
  }

  for (const cas of CAS.filter((c) => c.pageCharteV1)) {
    it(`${cas.nom} : document ENTIER identique (en-tête et pied v1 = v2, hors pagination)`, () => {
      // REFONTE-438 : seul écart, le grand titre de la page 1 (le nom et le numéro de l'en-tête).
      const { docTitle, docNumber } = page(cas.nouveau).props as Record<string, string>;
      const grandTitre = `${docTitle} N° ${docNumber}`;
      const nouveau = texte(cas.nouveau);
      expect(nouveau).toContain(grandTitre);
      exigerTexteIdentique(
        e("TEXT", null, texte(cas.ancien)),
        e("TEXT", null, nouveau.replace(`${grandTitre} ${grandTitre}`, grandTitre)),
      );
    });
  }

  it("l'outil voit une vraie différence (garde contre un test qui passerait à vide)", () => {
    const a = page(CAS[0]!.ancien).corps;
    const faux = e(AttestationPdf2027, {
      data: { ...ATTESTATION, formation: { ...ATTESTATION.formation, intitule: "Autre intitulé" } },
    });
    expect(comparerTexteIdentique(a, page(faux).corps).identique).toBe(false);
  });
});

// ============================================================
// 2. Mentions légales, centièmes, QR, COPIE
// ============================================================

describe("mentions légales et données réglementaires", () => {
  it("attestation : mention du dernier alinéa de L.6313-7, lue dans legal-mentions", () => {
    expect(LEGAL_MENTIONS.attestation).toContain("L.6313-7");
    expect(texte(e(AttestationPdf2027, { data: ATTESTATION }))).toContain(
      LEGAL_MENTIONS.attestation,
    );
  });

  it("attestation partielle : même mention L.6313-7, partialité portée par la présence seule", () => {
    const t = texte(e(AttestationPartiellePdf2027, { data: PARTIELLE }));
    expect(t).toContain(LEGAL_MENTIONS.attestation);
    expect(t).toContain("a partiellement suivi la formation");
    // Les résultats de l'évaluation sont imprimés tels quels, jamais « partiellement validés ».
    expect(t).toContain(PARTIELLE.resultats.evaluationObtenue!);
  });

  it("attestation partielle à 0 minute : jamais « a (partiellement) suivi »", () => {
    const t = texte(
      e(AttestationPartiellePdf2027, {
        data: { ...PARTIELLE, resultats: { ...PARTIELLE.resultats, heuresSuivies: 0 } },
      }),
    );
    expect(t).toContain("n'a suivi aucune heure de la formation");
    expect(t).not.toContain("a partiellement suivi");
    expect(t).toContain("Aucune heure suivie");
  });

  it("certificat : mention R.6332-26 et arrêté du 21/12/2018, lue dans legal-mentions", () => {
    expect(LEGAL_MENTIONS.certificatRealisation).toContain("R.6332-26");
    const t = texte(e(CertificatRealisationPdf2027, { data: CERTIFICAT }));
    expect(t).toContain(LEGAL_MENTIONS.certificatRealisation);
    expect(t).toContain("arrêté du 21 décembre 2018");
  });

  it("certificat : durée en CENTIÈMES, calculée depuis la fixture, jamais au format « 7h00 »", () => {
    const t = texte(e(CertificatRealisationPdf2027, { data: CERTIFICAT }));
    const centiemes = formatHeuresCentiemes(CERTIFICAT.dureeHeures);
    expect(centiemes).toMatch(/^\d+,\d{2}$/);
    expect(t).toContain(`${centiemes} heures (${heuresMinutesFr(CERTIFICAT.dureeHeures)})`);
    expect(t).not.toMatch(/\b\d+h\d{2}\b/);
    expect(t).toContain("format centièmes obligatoire");
  });

  it("certificat : engagement de conservation du modèle du ministère, mot pour mot", () => {
    const t = texte(e(CertificatRealisationPdf2027, { data: CERTIFICAT }));
    expect(t).toContain("je m'engage à conserver l'ensemble des pièces justificatives");
    expect(t).toContain(
      "pendant une durée de 3 ans à compter de la fin de l'année du dernier paiement",
    );
  });

  it("certificat sans numéro NDA ni Qualiopi : les lignes disparaissent, rien n'est inventé", () => {
    const t = texte(
      e(CertificatRealisationPdf2027, {
        data: { ...CERTIFICAT, identite: { ...IDENTITE, nda: "", qualiopi: "" } },
      }),
    );
    expect(t).not.toContain("N° déclaration activité (NDA)");
    expect(t).not.toContain("Certification Qualiopi");
  });

  it.each([
    ["attestation", e(AttestationPdf2027, { data: ATTESTATION })],
    ["attestation partielle", e(AttestationPartiellePdf2027, { data: PARTIELLE })],
    ["certificat", e(CertificatRealisationPdf2027, { data: CERTIFICAT })],
  ])("%s : QR de vérification (jeton, adresse de vérification, image embarquée)", (_nom, doc) => {
    const t = texte(doc);
    expect(t).toContain(`Token : ${QR_TOKEN}`);
    expect(t).toContain(`${IDENTITE.site}/fr/verifier-attestation/${QR_TOKEN}`);
    expect(t).toContain("Vérification d'authenticité");
    const images = JSON.stringify(toutesLesValeursDeStyle(deplier(doc), "width"));
    expect(images).toContain("90"); // cadre du QR : 90 × 90 pt
  });

  it("sans jeton, aucun bloc de vérification n'est imprimé", () => {
    const t = texte(e(AttestationPdf2027, { data: sans(ATTESTATION, "qrToken", "qrDataUrl") }));
    expect(t).not.toContain("Vérification d'authenticité");
  });

  it("COPIE : la propriété suit la donnée et le filigrane est tracé au rendu", () => {
    expect(page(e(AttestationPdf2027, { data: ATTESTATION })).props["estCopie"]).toBeUndefined();
    expect(
      page(e(AttestationPdf2027, { data: { ...ATTESTATION, estCopie: true } })).props["estCopie"],
    ).toBe(true);
    expect(
      page(e(ReleveConnexionPdf2027, { data: { ...RELEVE, estCopie: true }, identite: IDENTITE }))
        .props["estCopie"],
    ).toBe(true);
    const copie = texte(
      deplier(e(AttestationPdf2027, { data: { ...ATTESTATION, estCopie: true } })),
    );
    expect(copie).toContain("COPIE");
    expect(texte(deplier(e(AttestationPdf2027, { data: ATTESTATION })))).not.toMatch(/\bCOPIE\b/);
  });

  it("relevé : conservation et cadres de signature, avec preuves apposées dites pour ce qu'elles sont", () => {
    const vide = texte(e(ReleveConnexionPdf2027, { data: RELEVE, identite: IDENTITE }));
    expect(vide).toContain("Lu et approuvé");
    expect(vide).toContain("Stagiaires conformes : 1 / 2");
    const signe = texte(
      e(ReleveConnexionPdf2027, {
        data: { ...RELEVE, signatures: { formateur: PREUVE } },
        identite: IDENTITE,
      }),
    );
    expect(signe).toContain(`Signé le ${PREUVE.signeAtLisible}`);
    expect(signe).toContain(`Empreinte : ${PREUVE.empreinte}`);
  });

  it("positionnement : la précision d'un besoin d'adaptation (donnée de santé) n'est jamais reproduite", () => {
    const t = texte(e(PositionnementRempliPdf2027, { data: POSITIONNEMENT, identite: IDENTITE }));
    expect(t).toContain("Précision fournie dans la réponse — non reproduite ici (donnée de santé)");
    const sans = texte(
      e(PositionnementRempliPdf2027, {
        data: {
          ...POSITIONNEMENT,
          positionnement: { ...POSITIONNEMENT.positionnement, precisionDansLaReponse: false },
        },
        identite: IDENTITE,
      }),
    );
    expect(sans).not.toContain("Précision");
  });
});

// ============================================================
// 3. Rendu réel
// ============================================================

describe("rendu réel (renderPdfToBuffer)", () => {
  for (const cas of CAS) {
    it(`${cas.nom} : PDF produit sans erreur`, async () => {
      const { buffer, sizeBytes } = await renderPdfToBuffer(cas.nouveau);
      expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
      expect(sizeBytes).toBeGreaterThan(1500);
    }, 30_000);
  }
});

// ============================================================
// 4. Sobriété : socle seul, aucun bleu, rien sous 8 pt
// ============================================================

describe("charte v2 seule : aucun bleu, aucune couleur hors socle, aucun texte sous 8 pt", () => {
  const PERMISES = new Set<string>(Object.values(CHARTE2_COULEURS).map((c) => c.toLowerCase()));
  const CLES_COULEUR = [
    "color",
    "backgroundColor",
    "borderColor",
    "borderBottomColor",
    "borderTopColor",
  ];

  for (const cas of CAS) {
    it(`${cas.nom}`, () => {
      const arbre = deplier(cas.nouveau);
      for (const cle of CLES_COULEUR) {
        for (const v of toutesLesValeursDeStyle(arbre, cle)) {
          expect(
            typeof v === "string" && PERMISES.has(v.toLowerCase()),
            `${cle} = ${String(v)}`,
          ).toBe(true);
        }
      }
      for (const v of toutesLesValeursDeStyle(arbre, "fontSize")) {
        expect(Number(v), `fontSize = ${String(v)}`).toBeGreaterThanOrEqual(TAILLE_MINIMALE_PT);
      }
    });
  }

  const DOSSIER = path.resolve(__dirname, "..");
  const FICHIERS = [
    "attestation.tsx",
    "attestation-partielle.tsx",
    "certificat-realisation.tsx",
    "releve-connexion.tsx",
    "evaluation-realisee.tsx",
    "satisfaction-remplie.tsx",
    "positionnement-rempli.tsx",
    "blocs-formation.tsx",
  ];

  it.each(FICHIERS)("%s : ni hexadécimal, ni bleu, ni retour à la charte v1", (f) => {
    const source = fs.readFileSync(path.join(DOSSIER, f), "utf8");
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(code).not.toMatch(/1F5FA8|E8F0FA/i);
    expect(code).not.toMatch(/charte\/v1|CHARTE_COULEURS|brandColor\(/);
    // `base-layout` : le type d'une preuve de signature, jamais un composant ni une feuille de style.
    for (const m of code.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+"[^"]*base-layout"/g)) {
      expect(m[1], `import de base-layout dans ${f}`).toBeTruthy();
    }
  });

  it("aucun bleu dans la palette v2 elle-même (teinte entre 190° et 260° exclue)", () => {
    for (const hex of Object.values(CHARTE2_COULEURS)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(b! > r! + 20 && b! >= g!, `${hex} est bleuâtre`).toBe(false);
    }
  });
});

// ============================================================
// 5. Rien n'émet ces pièces
// ============================================================

describe("non émises : aucun import de production", () => {
  it("seuls les tests et le dossier v2027 importent les pièces v2027 d'attestations", () => {
    const racine = path.resolve(__dirname, "../../../../../../..");
    const motif =
      /templates\/v2027\/(attestation|attestation-partielle|certificat-realisation|releve-connexion|evaluation-realisee|satisfaction-remplie|positionnement-rempli|blocs-formation)["']/;
    const fautifs: string[] = [];
    const parcourir = (dir: string): void => {
      for (const entree of fs.readdirSync(dir, { withFileTypes: true })) {
        const chemin = path.join(dir, entree.name);
        if (entree.isDirectory()) {
          if (entree.name === "node_modules" || entree.name === ".next") continue;
          parcourir(chemin);
        } else if (/\.(ts|tsx)$/.test(entree.name) && !/\.(spec|test)\.tsx?$/.test(entree.name)) {
          if (chemin.includes(`${path.sep}templates${path.sep}v2027${path.sep}`)) continue;
          if (motif.test(fs.readFileSync(chemin, "utf8")))
            fautifs.push(path.relative(racine, chemin));
        }
      }
    };
    parcourir(path.join(racine, "src"));
    expect(fautifs).toEqual([]);
  });
});
