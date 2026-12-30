// @vitest-environment node

/**
 * P6b — évaluations, audit et kits financeurs en charte v2 (refonte 2027).
 *
 * Onze pièces : grille d'évaluation, positionnement, satisfaction, procédure de sous-traitance,
 * registre, CV formateur, liste des formateurs, inventaire des moyens, kits CPF, France Travail et OPCO.
 *
 * Ce que ce fichier garde (plan PDF § 6) :
 *  - le TEXTE du corps est identique à celui de la pièce actuelle, sur les mêmes données (outil
 *    `texte-identique.ts` de P0) ; le cadre de page (en-tête, pied) est retiré des deux côtés, puis
 *    contrôlé à part : aucune mention d'identité n'est perdue ;
 *  - le rendu réel (`renderPdfToBuffer`) passe pour chaque pièce et chaque variante ;
 *  - aucun bleu, aucun hexadécimal, aucun montant écrit en dur (les montants viennent de `pricing.ts`) ;
 *  - l'interrupteur de la famille reste « ancienne » : rien n'est émis.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { QualiopiPage as QualiopiPageV1 } from "@/server/qualiopi/documents/base-layout";
import { PageCharte as PageCharteV1 } from "@/server/qualiopi/documents/charte/v1";
import { PageCharte as PageCharteV2 } from "@/server/qualiopi/documents/charte/v2";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { GrilleEvaluationPdf as GrilleV1 } from "../../grille-evaluation";
import { PositionnementPdf as PositionnementV1 } from "../../positionnement";
import { SatisfactionPdf as SatisfactionV1 } from "../../satisfaction";
import { ProcedureSousTraitancePdf as ProcedureV1 } from "../../procedure-sous-traitance";
import { RegistrePdf as RegistreV1 } from "../../registre";
import { CvFormateurPdf as CvV1 } from "../../cv-formateur";
import { ListeFormateursPdf as ListeV1 } from "../../liste-formateurs";
import { InventaireMoyensPdf as InventaireV1 } from "../../inventaire-moyens";
import { KitCpfPdf as KitCpfV1 } from "../../kit-cpf";
import { KitFranceTravailPdf as KitFtV1 } from "../../kit-france-travail";
import { KitOpcoPdf as KitOpcoV1 } from "../../kit-opco";
import { IDENTITE } from "../../__tests__/fixtures-documents-formation";
import { GrilleEvaluationPdf as GrilleV2 } from "../grille-evaluation";
import { PositionnementPdf as PositionnementV2 } from "../positionnement";
import { SatisfactionPdf as SatisfactionV2 } from "../satisfaction";
import { ProcedureSousTraitancePdf as ProcedureV2 } from "../procedure-sous-traitance";
import { RegistrePdf as RegistreV2 } from "../registre";
import { CvFormateurPdf as CvV2 } from "../cv-formateur";
import { ListeFormateursPdf as ListeV2 } from "../liste-formateurs";
import { InventaireMoyensPdf as InventaireV2 } from "../inventaire-moyens";
import { KitCpfPdf as KitCpfV2 } from "../kit-cpf";
import { KitFranceTravailPdf as KitFtV2 } from "../kit-france-travail";
import { KitOpcoPdf as KitOpcoV2 } from "../kit-opco";
import { QualiopiPage as QualiopiPageV2 } from "../cadre-v2-evaluations";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";
import { PageCharte as PageCharte2027 } from "../page-2027";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

// ============================================================
// Données (fictives, figées ; les montants dérivent de `pricing.ts`, jamais d'un nombre écrit ici)
// ============================================================

const IDENTITE_QUALIOPI: OrganismeIdentite = { ...IDENTITE, qualiopi: "FR-2026-TEST-001" };
const IDENTITE_SANS_NDA: OrganismeIdentite = { ...IDENTITE, nda: "" };
const IDENTITE_AVEC_TVA: OrganismeIdentite = {
  ...IDENTITE,
  mentionTvaRegime: "Mention de régime de TVA de test, lue dans l'identité.",
};

/** Prix de référence en centimes, lu dans le référentiel des prix. */
const TOTAL_CENTS = Math.round((JOURNEE_IA_TIER.priceFlat ?? 0) * 100);
const PART_FINANCEUR_CENTS = Math.floor(TOTAL_CENTS / 2);
const RESTE_CENTS = TOTAL_CENTS - PART_FINANCEUR_CENTS;

const el = (C: unknown, props: Record<string, unknown>): React.ReactElement =>
  React.createElement(C as React.ComponentType<Record<string, unknown>>, props);

interface Cas {
  readonly nom: string;
  readonly ancien: (identite: OrganismeIdentite) => React.ReactElement;
  readonly nouveau: (identite: OrganismeIdentite) => React.ReactElement;
  readonly identites?: readonly OrganismeIdentite[];
}

/** Un cas dont l'ancien et le nouveau composant reçoivent les mêmes propriétés. */
function cas(
  nom: string,
  V1: unknown,
  V2: unknown,
  props: (i: OrganismeIdentite) => Record<string, unknown>,
  identites?: readonly OrganismeIdentite[],
): Cas {
  return {
    nom,
    ancien: (i) => el(V1, props(i)),
    nouveau: (i) => el(V2, props(i)),
    ...(identites ? { identites } : {}),
  };
}

const GRILLE = {
  numero: "AXI-DOC-2026-019",
  intituleFormation: "IA générative pour les entreprises",
  dateEvaluation: "11/06/2026",
  typeEvaluation: "finale" as const,
  nomFormateur: "Williams Jullin",
  nomStagiaire: "Camille Martin",
  competences: [
    { libelle: "Rédiger un prompt", note: 3 as const, observations: "Autonome" },
    { libelle: "Vérifier une réponse", note: 2 as const },
    { libelle: "Choisir un outil", note: 1 as const, observations: "À reprendre" },
  ],
  recommandations: "Refaire l'atelier de vérification.",
};

const POSITIONNEMENT = {
  numero: "AXI-DOC-2026-020",
  intituleFormation: "IA générative pour les entreprises",
  dateSession: "10/06/2026",
  nomStagiaire: "Camille Martin",
  entreprise: "ACME",
};

const SATISFACTION = {
  numero: "AXI-DOC-2026-021",
  intituleFormation: "IA générative pour les entreprises",
  dateSession: "10/06/2026",
  nomStagiaire: "Camille Martin",
};

const PROCEDURE = {
  numero: "AXI-DOC-2026-099",
  version: "1.0",
  applicableLe: "03/08/2026",
  signataireNom: "Williams Jullin",
  signataireQualite: "Président",
};

const PREUVE = {
  signataireNom: "Williams Jullin",
  signataireQualite: "Président",
  signeAtLisible: "03/08/2026 à 10:12",
  empreinte: "0123456789abcdef0123456789abcdef",
  methode: "trace" as const,
};

const REGISTRE = {
  titre: "Registre des réclamations",
  sousTitre: "Période de test",
  colonnes: ["Date", "Objet", "Statut"],
  lignes: [
    ["01/06/2026", "Salle trop froide", "Clôturée"],
    ["05/06/2026", "Support illisible", "En cours"],
  ],
  sections: [
    {
      titre: "Analyse des risques",
      texte: "Constat de la période.",
      colonnes: ["Risque", "Action"],
      lignes: [["Retard", "Relance"]],
    },
  ],
  mentionBasDePage: "Export d'état à la date d'édition.",
  dateEdition: "02/08/2026",
};

const CV = {
  dateEdition: "02/08/2026",
  nom: "Lambert",
  prenom: "Sophie",
  email: "sophie@axion-ia.fr",
  telephone: "+33 1 00 00 00 01",
  statut: "sous_traitant",
  dateEmbauche: "01/01/2025",
  domainesCompetences: [
    { domaine: "IA générative", niveauMaitrise: "Expert", verifiedAt: "15/01/2026" },
    { domaine: "Automatisation", niveauMaitrise: "Avancé", verifiedAt: "" },
  ],
  formationsHabilitees: ["IA pour bien commencer", "Agents et automatisations"],
  cvJoint: true,
  pieceCompetences: "cv_televerse" as const,
  actionsDeveloppement: [
    { date: "10/03/2026", type: "Entretien professionnel", description: "Bilan annuel" },
    { date: "11/04/2026", type: "Formation suivie", description: "" },
  ],
  sousTraitantNda: "84421234567",
  sousTraitantVerifieAt: "20/01/2026",
};

const LISTE = {
  numero: "AXI-DOC-2026-030",
  dateEdition: "02/08/2026",
  formateurs: [
    {
      nomPrenom: "Sophie Lambert",
      statut: "sous_traitant",
      domaines: ["IA générative", "Automatisation"],
      nbHabilitations: 2,
      exemplesHabilitations: ["IA pour bien commencer"],
      cvAuDossier: true,
      sousTraitantNda: "84421234567",
      depuis: "01/01/2025",
    },
    {
      nomPrenom: "Williams Jullin",
      statut: "dirigeant",
      domaines: ["IA générative"],
      nbHabilitations: 5,
      exemplesHabilitations: [],
      cvAuDossier: false,
      depuis: "",
    },
  ],
};

const INVENTAIRE = {
  numero: "AXI-DOC-2026-031",
  dateEdition: "02/08/2026",
  moyens: [
    {
      categorie: "salle" as const,
      libelle: "Salle de Saint-Étienne",
      description: "Vingt places",
      localisation: "5 rue des Docks",
      actif: true,
      dateVerification: "01/06/2026",
    },
    {
      categorie: "materiel" as const,
      libelle: "Ordinateurs portables",
      description: "Parc de formation",
      localisation: "",
      actif: true,
      dateVerification: "",
    },
    {
      categorie: "plateforme" as const,
      libelle: "Plateforme de visioconférence",
      description: "Distanciel",
      localisation: "",
      actif: false,
      dateVerification: "02/05/2026",
    },
    {
      categorie: "humain" as const,
      libelle: "Référent handicap",
      description: "",
      localisation: "",
      actif: true,
      dateVerification: "",
    },
  ],
};

const KIT_CPF = {
  numero: "AXI-DOC-2026-040",
  dateEmission: "02/08/2026",
  beneficiaire: { nom: "Dupont", prenom: "Jean", numeroEdof: "EDOF-TEST-1" },
  codeCpf: "RS0000",
  intituleFormation: "IA générative pour les entreprises",
  dateDebut: "10/06/2026",
  dateFin: "11/06/2026",
  montantCpfCents: PART_FINANCEUR_CENTS,
  resteAChargeCents: RESTE_CENTS,
  coutTotalCents: TOTAL_CENTS,
};

const KIT_FT = {
  numero: "AXI-DOC-2026-041",
  dateEmission: "02/08/2026",
  beneficiaire: { nom: "Dupont", prenom: "Jean", identifiantPoleEmploi: "ID-TEST-1" },
  intituleFormation: "IA générative pour les entreprises",
  dateDebut: "10/06/2026",
  dateFin: "11/06/2026",
  numeroDossierFranceTravail: "FT-TEST-1",
  entreprisePoei: {
    raisonSociale: "Entreprise d'accueil",
    siret: "12345678901234",
    offreEmploiReference: "OFFRE-TEST-1",
  },
  montants: {
    montantAideFranceTravailCents: PART_FINANCEUR_CENTS,
    resteAChargeCents: RESTE_CENTS,
    coutTotalCents: TOTAL_CENTS,
  },
};

const KIT_OPCO = {
  numero: "AXI-DOC-2026-042",
  dateEmission: "02/08/2026",
  nomOpco: "Akto",
  numeroDossier: "DOS-TEST-1",
  intituleFormation: "IA générative pour les entreprises",
  dateDebut: "10/06/2026",
  dateFin: "11/06/2026",
  ventilation: [
    {
      nomParticipant: "Alice Dupont",
      heuresRealisees: 14,
      baremePrisEnChargeHeureCents: Math.floor(PART_FINANCEUR_CENTS / 14),
      montantPrisEnChargeCents: PART_FINANCEUR_CENTS,
      resteAChargeCents: RESTE_CENTS,
    },
  ],
  totalPrisEnChargeCents: PART_FINANCEUR_CENTS,
  totalResteAChargeCents: RESTE_CENTS,
};

const ENCART = {
  titre: "Comment déposer la demande de prise en charge",
  qui: "Dépôt par l'entreprise, auprès de son OPCO",
  portail: "Portail de l'OPCO",
  portailUrl: null,
  delai: "Avant le début de l'action",
  dateLimite: "01/06/2026",
  regime: "Régime de test",
  etatFonds: "Fonds disponibles",
};

const CAS: readonly Cas[] = [
  cas("grille d'évaluation", GrilleV1, GrilleV2, (identite) => ({ data: GRILLE, identite }), [
    IDENTITE,
    IDENTITE_QUALIOPI,
    IDENTITE_SANS_NDA,
  ]),
  cas("grille d'évaluation, vierge, copie", GrilleV1, GrilleV2, (identite) => ({
    data: {
      ...GRILLE,
      estCopie: true,
      typeEvaluation: "initiale",
      competences: GRILLE.competences.map(({ libelle }) => ({ libelle })),
      recommandations: undefined,
    },
    identite,
  })),
  cas("positionnement", PositionnementV1, PositionnementV2, (identite) => ({
    data: POSITIONNEMENT,
    identite,
  })),
  cas("positionnement, anonyme, copie", PositionnementV1, PositionnementV2, (identite) => ({
    data: {
      numero: "AXI-DOC-2026-022",
      intituleFormation: "IA",
      dateSession: "10/06/2026",
      estCopie: true,
    },
    identite,
  })),
  cas("satisfaction", SatisfactionV1, SatisfactionV2, (identite) => ({
    data: SATISFACTION,
    identite,
  })),
  cas("satisfaction, anonyme, copie", SatisfactionV1, SatisfactionV2, (identite) => ({
    data: {
      numero: "AXI-DOC-2026-023",
      intituleFormation: "IA",
      dateSession: "10/06/2026",
      estCopie: true,
    },
    identite,
  })),
  cas(
    "procédure de sous-traitance",
    ProcedureV1,
    ProcedureV2,
    (identite) => ({ data: PROCEDURE, identite }),
    [IDENTITE, IDENTITE_SANS_NDA],
  ),
  cas("procédure de sous-traitance, signée", ProcedureV1, ProcedureV2, (identite) => ({
    data: { ...PROCEDURE, signature: PREUVE },
    identite,
  })),
  cas("registre", RegistreV1, RegistreV2, (identite) => ({ data: REGISTRE, identite })),
  cas("registre, sans section", RegistreV1, RegistreV2, (identite) => ({
    data: { ...REGISTRE, sections: undefined, sousTitre: undefined, mentionBasDePage: undefined },
    identite,
  })),
  cas("CV formateur", CvV1, CvV2, (identite) => ({ data: CV, identite })),
  cas("CV formateur, fiche de l'organisme, sans action", CvV1, CvV2, (identite) => ({
    data: {
      ...CV,
      statut: "salarie",
      pieceCompetences: "fiche_organisme",
      actionsDeveloppement: [],
      sousTraitantNda: "",
      sousTraitantVerifieAt: "",
    },
    identite,
  })),
  cas("CV formateur, aucune pièce, actions non chargées", CvV1, CvV2, (identite) => ({
    data: {
      ...CV,
      statut: "dirigeant",
      cvJoint: false,
      pieceCompetences: "aucune",
      actionsDeveloppement: undefined,
      domainesCompetences: [],
      formationsHabilitees: [],
    },
    identite,
  })),
  cas("liste des formateurs", ListeV1, ListeV2, (identite) => ({ data: LISTE, identite })),
  cas("liste des formateurs, spécimen, copie", ListeV1, ListeV2, (identite) => ({
    data: { ...LISTE, estCopie: true, estSpecimen: true, specimenMotif: "Essai de mise en page" },
    identite,
  })),
  cas("inventaire des moyens", InventaireV1, InventaireV2, (identite) => ({
    data: INVENTAIRE,
    identite,
  })),
  cas("inventaire des moyens, vide, copie", InventaireV1, InventaireV2, (identite) => ({
    data: { ...INVENTAIRE, moyens: [], estCopie: true },
    identite,
  })),
  cas("kit CPF", KitCpfV1, KitCpfV2, (identite) => ({ data: { ...KIT_CPF, identite } }), [
    IDENTITE,
    IDENTITE_QUALIOPI,
    IDENTITE_AVEC_TVA,
  ]),
  cas("kit CPF, copie, sans numéro EDOF", KitCpfV1, KitCpfV2, (identite) => ({
    data: {
      ...KIT_CPF,
      identite,
      estCopie: true,
      beneficiaire: { nom: "Dupont", prenom: "Jean" },
    },
  })),
  ...(["AIF", "POEI", "CSP"] as const).map((dispositif) =>
    cas(
      `kit France Travail ${dispositif}`,
      KitFtV1,
      KitFtV2,
      (identite) => ({
        data: {
          ...KIT_FT,
          identite,
          dispositif,
          ...(dispositif === "POEI" ? {} : { entreprisePoei: undefined }),
        },
      }),
      [IDENTITE, IDENTITE_AVEC_TVA],
    ),
  ),
  cas(
    "kit OPCO, liste fixe",
    KitOpcoV1,
    KitOpcoV2,
    (identite) => ({
      data: { ...KIT_OPCO, identite },
    }),
    [IDENTITE, IDENTITE_AVEC_TVA],
  ),
  cas(
    "kit OPCO, pièces du registre et encart de dépôt, copie",
    KitOpcoV1,
    KitOpcoV2,
    (identite) => ({
      data: {
        ...KIT_OPCO,
        identite,
        estCopie: true,
        pieces: [
          { libelle: "Convention", presente: true, detail: "AXI-DOC-1" },
          { libelle: "Programme", presente: false, detail: "Non encore produit" },
        ],
        encartDepot: ENCART,
      },
    }),
  ),
  cas("kit OPCO, sans participant", KitOpcoV1, KitOpcoV2, (identite) => ({
    data: {
      ...KIT_OPCO,
      identite,
      ventilation: [],
      totalPrisEnChargeCents: 0,
      totalResteAChargeCents: 0,
    },
  })),
];

// ============================================================
// Texte du corps, hors cadre de page
// ============================================================

const TYPES_PAGE: ReadonlySet<unknown> = new Set([
  PageCharte2027,
  QualiopiPageV1,
  PageCharteV1,
  QualiopiPageV2,
  PageCharteV2,
]);

/** Propriétés de chaque page de la pièce (les composants-fonctions purs sont invoqués). */
function proprietesDesPages(node: React.ReactNode, sortie: Record<string, unknown>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => proprietesDesPages(n, sortie));
  else if (React.isValidElement(node)) {
    const e = node as React.ReactElement<Record<string, unknown>>;
    if (TYPES_PAGE.has(e.type)) sortie.push({ type: e.type, ...e.props });
    else if (typeof e.type === "function") {
      proprietesDesPages((e.type as (p: unknown) => React.ReactNode)(e.props), sortie);
    } else proprietesDesPages(e.props.children as React.ReactNode, sortie);
  }
  return sortie;
}

const MARQUEUR = "§§CORPS§§";

/** Texte de la pièce sans l'en-tête ni le pied de ses pages ; les puces « • » et « ✓ » (décor, dessiné en v2) sont retirées. */
function texteCorps(doc: React.ReactElement): string {
  const pages = proprietesDesPages(doc);
  expect(pages.length, "au moins une page").toBeGreaterThanOrEqual(1);
  let texte = collectPdfText(doc);
  for (const { type, children: _enfants, ...props } of pages) {
    const cadre = collectPdfText(
      React.createElement(type as React.ComponentType<Record<string, unknown>>, props, MARQUEUR),
    );
    const [entete = "", pied = ""] = cadre.split(MARQUEUR);
    const debut = texte.indexOf(entete);
    expect(debut, "en-tête de page retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, debut) + texte.slice(debut + entete.length);
    if (pied.trim() !== "") {
      const fin = texte.lastIndexOf(pied);
      expect(fin, "pied de page retrouvé").toBeGreaterThanOrEqual(0);
      texte = texte.slice(0, fin) + texte.slice(fin + pied.length);
    }
  }
  return texte.replace(/[•✓]/g, " ");
}

// ============================================================
// Tests
// ============================================================

describe("P6b : le texte du corps est celui de la pièce actuelle", () => {
  for (const c of CAS) {
    for (const identite of c.identites ?? [IDENTITE]) {
      it(`${c.nom} (NDA ${identite.nda ? "présent" : "absent"}, Qualiopi ${identite.qualiopi ? "oui" : "non"}, TVA ${identite.mentionTvaRegime ? "mentionnée" : "sans mention"})`, () => {
        const ancien = texteCorps(c.ancien(identite));
        const nouveau = texteCorps(c.nouveau(identite));
        expect(ancien.replace(/\s+/g, " ").trim().length).toBeGreaterThan(60);
        exigerTexteIdentique(ancien, nouveau);
        // Les propriétés de page (docTitle, docNumber, estCopie, estSpecimen, eyebrow…) sont celles de l'original.
        const sansTypeNiEnfants = (doc: React.ReactElement) =>
          proprietesDesPages(doc).map(({ type: _t, children: _c, suite: _s, ...reste }) => reste);
        expect(sansTypeNiEnfants(c.nouveau(identite))).toEqual(
          sansTypeNiEnfants(c.ancien(identite)),
        );
        // L'en-tête complet rendu : un seul « N° » devant un vrai numéro, jamais devant « Édité le ».
        const complet = collectPdfText(c.nouveau(identite));
        expect(complet).not.toMatch(/N°\s*N°/);
        expect(complet).not.toMatch(/N°\s*Édit/);
      });
    }
  }
});

describe("P6b : le cadre de page v2 garde l'identité de l'organisme", () => {
  it("adresse, SIRET, NDA, contact et mention d'absence de NDA sont imprimés", () => {
    for (const c of CAS) {
      const complet = collectPdfText(c.nouveau(IDENTITE));
      for (const v of [IDENTITE.adresseSiege, IDENTITE.siret, IDENTITE.nda, IDENTITE.email]) {
        expect(complet, `${c.nom} : ${v}`).toContain(v);
      }
      if (c.identites?.includes(IDENTITE_SANS_NDA)) {
        const sansNda = collectPdfText(c.nouveau(IDENTITE_SANS_NDA));
        expect(sansNda, c.nom).toContain("Déclaration d'activité non encore enregistrée");
      }
    }
  });

  it("COPIE est posé par la page", () => {
    const page = collectPdfText(
      React.createElement(
        QualiopiPageV2 as never,
        { docTitle: "T", docNumber: "AXI-DOC-2026-001", identite: IDENTITE, estCopie: true },
        null,
      ),
    );
    expect(page).toContain("COPIE");
  });
});

describe("P6b : les montants et la mention de TVA viennent des données, pas du gabarit", () => {
  it("le référentiel des prix fournit un montant strictement positif", () => {
    expect(TOTAL_CENTS).toBeGreaterThan(0);
    expect(PART_FINANCEUR_CENTS + RESTE_CENTS).toBe(TOTAL_CENTS);
  });

  it("la mention de TVA n'apparaît que si l'identité la porte", () => {
    for (const nom of ["kit CPF", "kit France Travail AIF", "kit OPCO, liste fixe"]) {
      const c = CAS.find((x) => x.nom === nom);
      expect(c, nom).toBeDefined();
      const sans = collectPdfText(c!.nouveau(IDENTITE));
      const avec = collectPdfText(c!.nouveau(IDENTITE_AVEC_TVA));
      expect(sans, nom).not.toContain(IDENTITE_AVEC_TVA.mentionTvaRegime as string);
      expect(avec, nom).toContain(IDENTITE_AVEC_TVA.mentionTvaRegime as string);
    }
  });

  it("les kits impriment les montants formatés des données", async () => {
    const { formatEurosFromCents } = await import("../cadre-v2-evaluations");
    for (const nom of ["kit CPF", "kit France Travail AIF", "kit OPCO, liste fixe"]) {
      const texte = collectPdfText(CAS.find((x) => x.nom === nom)!.nouveau(IDENTITE));
      // Le montant formaté ENTIER (espaces normalisées), pas seulement son premier mot.
      const normalise = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, " ");
      // Chaque kit imprime au moins l'un des montants issus des données (coût total, part financeur, reste).
      const imprimes = [TOTAL_CENTS, PART_FINANCEUR_CENTS, RESTE_CENTS].filter((c) =>
        normalise(texte).includes(normalise(formatEurosFromCents(c))),
      );
      expect(imprimes.length, nom).toBeGreaterThan(0);
    }
  });
});

describe("P6b : rendu réel sans erreur", () => {
  for (const c of CAS) {
    it(
      c.nom,
      async () => {
        for (const identite of c.identites ?? [IDENTITE]) {
          const { buffer } = await renderPdfToBuffer(c.nouveau(identite) as never);
          expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
          expect(buffer.byteLength).toBeGreaterThan(1000);
          const pages = (buffer.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
          expect(pages).toBeGreaterThanOrEqual(1);
        }
      },
      60_000,
    );
  }
});

describe("P6b : sources v2027", () => {
  const dossier = path.resolve(__dirname, "..");
  const PIECES = [
    "grille-evaluation",
    "positionnement",
    "satisfaction",
    "procedure-sous-traitance",
    "registre",
    "cv-formateur",
    "liste-formateurs",
    "inventaire-moyens",
    "kit-cpf",
    "kit-france-travail",
    "kit-opco",
    "cadre-v2-evaluations",
  ];

  it("les onze pièces et le cadre sont présents", () => {
    for (const f of PIECES) {
      expect(fs.existsSync(path.join(dossier, `${f}.tsx`)), f).toBe(true);
    }
  });

  it("le registre est celui de templates/, pas celui du porte-qualité", () => {
    const src = fs.readFileSync(path.join(dossier, "registre.tsx"), "utf8");
    expect(src).toContain("RegistrePdf");
    expect(src).not.toMatch(/porte-qualite|content-gen/);
  });

  it("aucun bleu, aucune charte v1, aucun hexadécimal en dur, aucun montant en dur", () => {
    for (const f of PIECES) {
      const src = fs.readFileSync(path.join(dossier, `${f}.tsx`), "utf8");
      const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code, `${f} : bleu`).not.toMatch(
        /bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i,
      );
      expect(code, `${f} : charte v1`).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)/);
      expect(code, `${f} : hexadécimal`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code, `${f} : montant`).not.toMatch(/€/);
    }
  });

  it("n'émet rien : aucun fichier hors v2027 n'importe ces gabarits, interrupteur éteint", () => {
    expect(PDF_V2027.evaluations).toBe("ancienne");
    const racine = path.resolve(dossier, "../../..");
    const consommateurs = fs
      .readdirSync(path.join(racine, "documents/templates"))
      .filter((f) => f.endsWith(".tsx") && !f.endsWith(".spec.tsx"));
    for (const f of consommateurs) {
      const src = fs.readFileSync(path.join(racine, "documents/templates", f), "utf8");
      expect(src, f).not.toMatch(/v2027\/(?!composition-pieces)/);
    }
  });
});
