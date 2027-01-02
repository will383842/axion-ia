// @vitest-environment node

/**
 * P6a — documents de formation en charte v2 (refonte 2027).
 *
 * Dix pièces : convocation, programme, livret d'accueil, règlement intérieur, émargement, organisation
 * de l'action, fiche d'adaptation, autorisation de captation, supports de formation, et la pièce
 * composée `charte-documents-formation` (sans `<Document>` propre).
 *
 * Ce que ce fichier garde (plan PDF § 6) :
 *  - le TEXTE du corps est identique à celui de la pièce actuelle, sur les mêmes données (outil
 *    `texte-identique.ts` de P0) ; le cadre de page (en-tête, pied) est retiré des deux côtés, puis
 *    contrôlé à part : aucune mention d'identité n'est perdue ;
 *  - le rendu réel (`renderPdfToBuffer`) passe pour chaque pièce et chaque variante ;
 *  - aucun bleu, aucun montant écrit en dur, rien de `charte/v1` ni de `base-layout` pour le style ;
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
import { construireSupport, titreSupport } from "@/server/qualiopi/supports/support-builder";
import type { FormationInput } from "@/server/qualiopi/supports/types";
import { SupportPdf as SupportPdfV1 } from "@/server/qualiopi/supports/templates/support-pdf";
// Depuis le dessin v3 (REFONTE-493, REFONTE-511), ces brouillons se comparent aux versions remplacées.
import { ConvocationPdf as ConvocationV1 } from "../../archives/convocation.v3";
import { ProgrammeFormationPdf as ProgrammeV1 } from "../../archives/programme-formation.v2";
import { LivretAccueilPdf as LivretV1 } from "../../__tests__/temoins-493/livret-accueil";
import { ReglementInterieurPdf as ReglementV1 } from "../../__tests__/temoins-511/reglement-interieur";
import { EmargementPdf as EmargementV1 } from "../../archives/emargement.v1";
import { OrganisationActionPdf as OrganisationV1 } from "../../__tests__/temoins-511/organisation-action";
import { FicheAdaptationPdf as FicheV1 } from "../../__tests__/temoins-513/fiche-adaptation";
import { AutorisationCaptationPdf as AutorisationV1 } from "../../archives/autorisation-captation.v1";
import * as charteFormationV1 from "../../charte-documents-formation";
import { CAS_DOCUMENTS, IDENTITE } from "../../__tests__/fixtures-documents-formation";
import { ConvocationPdf as ConvocationV2 } from "../convocation";
import { ProgrammeFormationPdf as ProgrammeV2 } from "../programme-formation";
import { LivretAccueilPdf as LivretV2 } from "../livret-accueil";
import { ReglementInterieurPdf as ReglementV2 } from "../reglement-interieur";
import { EmargementPdf as EmargementV2 } from "../emargement";
import { OrganisationActionPdf as OrganisationV2 } from "../organisation-action";
import { FicheAdaptationPdf as FicheV2 } from "../fiche-adaptation";
import { AutorisationCaptationPdf as AutorisationV2 } from "../autorisation-captation";
import { SupportPdf as SupportPdfV2 } from "../support-pdf";
import * as charteFormationV2 from "../charte-documents-formation";
import { QualiopiPage as QualiopiPageV2 } from "../cadre-v2";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

// ============================================================
// Données (fictives, figées ; aucune ne vient d'un montant : ces pièces n'en portent pas)
// ============================================================

const IDENTITE_QUALIOPI: OrganismeIdentite = { ...IDENTITE, qualiopi: "FR-2026-TEST-001" };
const IDENTITE_SANS_NDA: OrganismeIdentite = { ...IDENTITE, nda: "" };

const FORMATION: FormationInput = {
  titre: "IA générative pour les entreprises",
  objectifsPedagogiques: [
    "Maîtriser les outils d'IA générative",
    "Automatiser des tâches répétitives",
    "Créer des prompts efficaces",
  ],
  programmeDetaille: [
    {
      moduleId: "M1",
      titre: "Panorama de l'IA générative",
      dureeMin: 60,
      sequences: [
        { titre: "Les modèles de langage", dureeMin: 20, description: "Principes et limites" },
        { titre: "Démonstration en direct", dureeMin: 40 },
      ],
    },
    {
      moduleId: "M2",
      titre: "Rédiger des consignes efficaces",
      dureeMin: 90,
      sequences: [
        { titre: "Techniques de base", dureeMin: 45 },
        { titre: "Atelier pratique", dureeMin: 45 },
      ],
    },
  ],
  methodesPedagogiques: ["Exposé interactif", "Exercices pratiques"],
  moyensTechniques: ["Ordinateur avec navigateur récent", "Connexion Internet"],
  ressourcesPedagogiques: ["Fiche mémo PDF"],
  dureeHeures: 7,
};

const TYPES_SUPPORT = [
  "slides_formateur",
  "slides_stagiaire",
  "livret_stagiaire",
  "memo",
  "guide_animation",
  "exercices",
  "grille_eval",
] as const;

interface Cas {
  readonly nom: string;
  readonly ancien: (identite: OrganismeIdentite) => React.ReactElement;
  readonly nouveau: (identite: OrganismeIdentite) => React.ReactElement;
  readonly identites?: readonly OrganismeIdentite[];
}

type Composant = React.ComponentType<never>;
const el = (C: unknown, props: Record<string, unknown>): React.ReactElement =>
  React.createElement(C as React.ComponentType<Record<string, unknown>>, props);

const casFixtures = (gabarit: "programme" | "convocation", V1: unknown, V2: unknown): Cas[] =>
  CAS_DOCUMENTS.filter((c) => c.gabarit === gabarit).map((c) => ({
    nom: c.nom,
    ancien: () => c.rendre(V1 as Composant),
    nouveau: () => c.rendre(V2 as Composant),
  }));

const LIVRET = {
  numero: "LA-2026-001",
  contactPedagogique: {
    nomPrenom: "Sophie Lambert",
    email: "sophie@axion-ia.fr",
    telephone: "+33 1 00 00 00 01",
  },
  contactAdministratif: { nomPrenom: "Marc Leblanc", email: "admin@axion-ia.fr" },
  dateVersion: "01/01/2026",
};

const JOURNEE = {
  dateLisible: "mercredi 10 juin 2026",
  horaires: "09:00–17:00",
  formateurNom: "Williams Jullin",
  modules: ["Module 1", "Module 2"],
  entetes: ["Matin", "Après-midi"],
  lignes: [
    { nom: "Alice Dupont", entreprise: "ACME", cases: ["09:12", "14:03"], ancrage: "abc123" },
    { nom: "Bruno Martin", entreprise: "", cases: ["09:15", ""], ancrage: "def456" },
  ],
  contresignatures: ["Matin — signé à 12:35", "Après-midi — signé à 17:04"],
  contresignaturesManquantes: [] as string[],
};

const EMARGEMENT = {
  numero: "AXI-DOC-2026-001",
  intituleFormation: "IA pour bien commencer",
  numeroSession: "AXI-SESS-2026-001",
  lieu: "Paris",
  nda: "84421234567",
  journees: [
    JOURNEE,
    {
      ...JOURNEE,
      dateLisible: "jeudi 11 juin 2026",
      contresignatures: [],
      contresignaturesManquantes: ["Matin"],
    },
  ],
  totalSignatures: 6,
};

const ORGANISATION = {
  numero: "AXI-DOC-2026-099",
  intitule: "IA appliquée — Acme (Lyon)",
  numeroSession: "AXI-SESS-2026-042",
  dateEdition: "02/08/2026",
  dureeHeures: 14,
  modalite: "Présentiel",
  lieu: "Sur site — 10 avenue du Client, 69001 Lyon",
  effectifPrevu: 5,
  jours: [
    {
      date: "01/06/2026",
      heureDebut: "09:00",
      heureFin: "17:00",
      formateur: "",
      horairesConfirmes: true,
    },
    {
      date: "02/06/2026",
      heureDebut: "09:00",
      heureFin: "17:00",
      formateur: "Paul Remplaçant",
      horairesConfirmes: false,
    },
  ],
  rythme: "2 journées consécutives, du 01/06/2026 au 02/06/2026.",
  formateurPrincipal: "Jeanne Formatrice",
};

const FICHE = {
  dateEdition: "13/07/2026",
  nomStagiaire: "Dupont",
  prenomStagiaire: "Jean",
  intituleSession: "IA générative — session juin 2026",
  datesSession: "10/06/2026 – 11/06/2026",
  adaptationsRealisees: "Supports en grands caractères, pauses supplémentaires.",
  referentHandicapNom: "Camille Référent",
  referentHandicapEmail: "handicap@axion-ia.com",
  referentHandicapTelephone: "+33 4 00 00 00 01",
  referentHandicapDelaiReponseH: 48,
};

const AUTORISATION = {
  numero: "AXI-DOC-2026-120",
  personne: { nomPrenom: "Jean Dupont", qualite: "Stagiaire", entreprise: "ACME" },
  intitule: "IA pour bien commencer",
  dateAction: "10/06/2026",
  lieu: "Paris",
  dateEdition: "01/06/2026",
  finalites: ["Illustrer la page de la formation sur le site", "Un message interne à l'entreprise"],
  supports: ["Site Axion-IA.com", "Réseaux sociaux de l'organisme"],
  dureeAnnees: 2,
};

const CAS: readonly Cas[] = [
  ...casFixtures("convocation", ConvocationV1, ConvocationV2),
  ...casFixtures("programme", ProgrammeV1, ProgrammeV2),
  {
    nom: "livret d'accueil",
    ancien: (i) => el(LivretV1, { data: LIVRET, identite: i }),
    nouveau: (i) => el(LivretV2, { data: LIVRET, identite: i }),
    identites: [IDENTITE, IDENTITE_QUALIOPI, IDENTITE_SANS_NDA],
  },
  {
    nom: "livret d'accueil v2 du texte, séminaire, réclamations",
    ancien: (i) =>
      el(LivretV1, {
        data: { ...LIVRET, versionTexte: 2, seminaire: true, formulaireReclamationActif: true },
        identite: i,
      }),
    nouveau: (i) =>
      el(LivretV2, {
        data: { ...LIVRET, versionTexte: 2, seminaire: true, formulaireReclamationActif: true },
        identite: i,
      }),
  },
  {
    nom: "règlement intérieur",
    ancien: (i) =>
      el(ReglementV1, {
        data: { numero: "AXI-RI-2026-001", dateVersion: "2 octobre 2026" },
        identite: i,
      }),
    nouveau: (i) =>
      el(ReglementV2, {
        data: { numero: "AXI-RI-2026-001", dateVersion: "2 octobre 2026" },
        identite: i,
      }),
    identites: [IDENTITE, IDENTITE_SANS_NDA],
  },
  {
    nom: "émargement",
    ancien: (i) => el(EmargementV1, { data: EMARGEMENT, identite: i }),
    nouveau: (i) => el(EmargementV2, { data: EMARGEMENT, identite: i }),
  },
  {
    nom: "émargement, tirage à jour et copie",
    ancien: (i) =>
      el(EmargementV1, {
        data: { ...EMARGEMENT, estCopie: true, reimpression: "Réimpression à jour du 12/06/2026" },
        identite: i,
      }),
    nouveau: (i) =>
      el(EmargementV2, {
        data: { ...EMARGEMENT, estCopie: true, reimpression: "Réimpression à jour du 12/06/2026" },
        identite: i,
      }),
  },
  {
    nom: "organisation de l'action",
    ancien: (i) => el(OrganisationV1, { data: ORGANISATION, identite: i }),
    nouveau: (i) => el(OrganisationV2, { data: ORGANISATION, identite: i }),
  },
  {
    nom: "fiche d'adaptation",
    ancien: (i) => el(FicheV1, { data: FICHE, identite: i }),
    nouveau: (i) => el(FicheV2, { data: FICHE, identite: i }),
  },
  {
    nom: "autorisation de captation",
    ancien: (i) => el(AutorisationV1, { data: AUTORISATION, identite: i }),
    nouveau: (i) => el(AutorisationV2, { data: AUTORISATION, identite: i }),
  },
  {
    nom: "autorisation de captation, copie",
    ancien: (i) => el(AutorisationV1, { data: { ...AUTORISATION, estCopie: true }, identite: i }),
    nouveau: (i) => el(AutorisationV2, { data: { ...AUTORISATION, estCopie: true }, identite: i }),
  },
  ...TYPES_SUPPORT.map((type): Cas => {
    const data = {
      type,
      titre: titreSupport(type, FORMATION.titre),
      contenu: construireSupport(type, FORMATION),
      version: 1,
    };
    return {
      nom: `support ${type}`,
      ancien: (i) => el(SupportPdfV1, { data, identite: i }),
      nouveau: (i) => el(SupportPdfV2, { data, identite: i }),
    };
  }),
];

// ============================================================
// Texte du corps, hors cadre de page
// ============================================================

const TYPES_PAGE: ReadonlySet<unknown> = new Set([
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

/** Texte de la pièce sans l'en-tête ni le pied de ses pages ; la puce « • » (décor en v2) est retirée. */
function texteCorps(doc: React.ReactElement): string {
  const pages = proprietesDesPages(doc);
  expect(pages.length, "au moins une page").toBeGreaterThanOrEqual(1);
  let texte = collectPdfText(doc);
  for (const { type, children: _enfants, ...props } of pages) {
    const cadre = collectPdfText(
      React.createElement(type as React.ComponentType<Record<string, unknown>>, props, MARQUEUR),
    );
    const [entete = "", pied = ""] = cadre.split(MARQUEUR);
    // Une couverture peut précéder la page de contenu : on cherche le cadre, on ne l'exige pas en tête.
    const debut = texte.indexOf(entete);
    expect(debut, "en-tête de page retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, debut) + texte.slice(debut + entete.length);
    if (pied.trim() !== "") {
      const fin = texte.lastIndexOf(pied);
      expect(fin, "pied de page retrouvé").toBeGreaterThanOrEqual(0);
      texte = texte.slice(0, fin) + texte.slice(fin + pied.length);
    }
  }
  return texte.replace(/•/g, " ");
}

// ============================================================
// Tests
// ============================================================

describe("P6a : le texte du corps est celui de la pièce actuelle", () => {
  for (const cas of CAS) {
    for (const identite of cas.identites ?? [IDENTITE]) {
      it(`${cas.nom} (NDA ${identite.nda ? "présent" : "absent"}, Qualiopi ${identite.qualiopi ? "oui" : "non"})`, () => {
        const ancien = texteCorps(cas.ancien(identite));
        const nouveau = texteCorps(cas.nouveau(identite));
        expect(ancien.replace(/\s+/g, " ").trim().length).toBeGreaterThan(100);
        exigerTexteIdentique(ancien, nouveau);
        // Le cadre retiré du texte ne doit pas masquer une dérive : mêmes propriétés de page
        // (docTitle, docNumber, estCopie, estSpecimen…), hors type de composant et enfants.
        const sansTypeNiEnfants = (doc: React.ReactElement) =>
          proprietesDesPages(doc).map(({ type: _t, children: _c, ...reste }) => reste);
        expect(sansTypeNiEnfants(cas.nouveau(identite))).toEqual(
          sansTypeNiEnfants(cas.ancien(identite)),
        );
      });
    }
  }
});

describe("P6a : le cadre de page v2 garde l'identité de l'organisme", () => {
  it("adresse, SIRET, NDA, contact et mention d'absence de NDA sont imprimés", () => {
    for (const cas of CAS) {
      const complet = collectPdfText(cas.nouveau(IDENTITE));
      for (const v of [IDENTITE.adresseSiege, IDENTITE.siret, IDENTITE.nda, IDENTITE.email]) {
        expect(complet, `${cas.nom} : ${v}`).toContain(v);
      }
      if (cas.identites?.includes(IDENTITE_SANS_NDA)) {
        const sansNda = collectPdfText(cas.nouveau(IDENTITE_SANS_NDA));
        expect(sansNda, cas.nom).toContain("Déclaration d'activité non encore enregistrée");
      }
    }
  });

  it("COPIE, SPÉCIMEN et ESSAI sont posés par la page", () => {
    const identite = IDENTITE;
    const page = (props: Record<string, unknown>) =>
      collectPdfText(
        React.createElement(
          QualiopiPageV2 as never,
          { docTitle: "T", docNumber: "AXI-DOC-2026-001", identite, ...props },
          null,
        ),
      );
    expect(page({ estCopie: true })).toContain("COPIE");
    expect(page({ estSpecimen: true })).toContain("SPÉCIMEN");
    expect(page({ docNumber: "AXI-ESSAI-2026-001" })).toContain("ESSAI");
  });
});

describe("P6a : rendu réel sans erreur", () => {
  for (const cas of CAS) {
    it(
      cas.nom,
      async () => {
        for (const identite of cas.identites ?? [IDENTITE]) {
          const { buffer } = await renderPdfToBuffer(cas.nouveau(identite) as never);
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

describe("P6a : pièce composée charte-documents-formation", () => {
  it("expose les mêmes blocs que la pièce actuelle", () => {
    expect(Object.keys(charteFormationV2).sort()).toEqual(Object.keys(charteFormationV1).sort());
  });

  it("rend ses blocs sans erreur et avec le même texte", async () => {
    const { Document, Page } = await import("@react-pdf/renderer");
    const blocs = (m: typeof charteFormationV1 | typeof charteFormationV2) => (
      <Document>
        <Page size="A4">
          <m.Paragraphe gras>Un paragraphe</m.Paragraphe>
          <m.NoteLegale>Une note</m.NoteLegale>
          <m.CartePhrase phrase="Une phrase" note="Sa note" grande />
          <m.LigneResultat libelle="Libellé" valeur="Valeur" />
          <m.BlocVerification
            qrToken="jeton-test"
            url="https://axion-ia.com/v"
            explication="Texte"
          />
          <m.CarteSignatureCachet lignes={["Fait à", "Le"]} />
          <m.EncadreAvertissement titre="Titre">Corps</m.EncadreAvertissement>
          <m.BlocDuree libelle="Durée" valeur="7 heures" note="Note" />
        </Page>
      </Document>
    );
    exigerTexteIdentique(
      collectPdfText(blocs(charteFormationV1)),
      collectPdfText(blocs(charteFormationV2)),
    );
    const { buffer } = await renderPdfToBuffer(blocs(charteFormationV2) as never);
    expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
  }, 60_000);
});

describe("P6a : sources v2027", () => {
  const PIECES_P6A = new Set([
    "convocation.tsx",
    "programme-formation.tsx",
    "livret-accueil.tsx",
    "reglement-interieur.tsx",
    "emargement.tsx",
    "organisation-action.tsx",
    "fiche-adaptation.tsx",
    "autorisation-captation.tsx",
    "charte-documents-formation.tsx",
    "support-pdf.tsx",
    "cadre-v2.tsx",
    "blocs-formation.tsx",
  ]);
  const dossier = path.resolve(__dirname, "..");
  const fichiers = fs
    .readdirSync(dossier)
    .filter((f) => f.endsWith(".tsx") && f !== "specimens.tsx");

  it("les dix pièces et le cadre sont présents", () => {
    for (const f of [
      "convocation",
      "programme-formation",
      "livret-accueil",
      "reglement-interieur",
      "emargement",
      "organisation-action",
      "fiche-adaptation",
      "autorisation-captation",
      "charte-documents-formation",
      "support-pdf",
      "cadre-v2",
    ]) {
      expect(fichiers, f).toContain(`${f}.tsx`);
    }
  });

  it("aucun bleu, aucune charte v1, aucun hexadécimal en dur, aucun montant en dur", () => {
    for (const f of fichiers) {
      const src = fs.readFileSync(path.join(dossier, f), "utf8");
      // Les commentaires peuvent nommer ce qu'ils écartent : on ne contrôle que le code.
      const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code, `${f} : bleu`).not.toMatch(
        /bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i,
      );
      expect(code, `${f} : charte v1`).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)/);
      expect(code, `${f} : hexadécimal`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      // Le contrôle « montant » ne vise que les pièces de P6a : les lots suivants (conventions, devis,
      // factures…) portent des mentions légales chiffrées (ex. indemnité de recouvrement de 40 €).
      if (PIECES_P6A.has(f)) expect(code, `${f} : montant`).not.toMatch(/€/);
    }
  });

  it("n'émet rien : aucun fichier hors v2027 n'importe ces gabarits, interrupteur éteint", () => {
    expect(PDF_V2027.formation).toBe("ancienne");
    const racine = path.resolve(dossier, "../../..");
    const consommateurs = fs
      .readdirSync(path.join(racine, "documents/templates"))
      .filter((f) => f.endsWith(".tsx") && !f.endsWith(".spec.tsx"));
    for (const f of consommateurs) {
      const src = fs.readFileSync(path.join(racine, "documents/templates", f), "utf8");
      // Devis et facture (basculés, REFONTE-436) et autofacture (REFONTE-484) n'en lisent que la
      // composition « sans mot coupé ».
      const lu = ["devis.tsx", "facture.tsx", "autofacture-honoraires.tsx"].includes(f)
        ? src.replace('from "./v2027/composition-pieces"', "")
        : src;
      expect(lu, f).not.toMatch(/v2027\//);
    }
  });
});
