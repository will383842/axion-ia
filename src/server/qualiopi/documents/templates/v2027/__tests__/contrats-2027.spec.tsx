// @vitest-environment node

/**
 * P3b — contrats des intervenants en charte v2 (refonte 2027), non émis.
 *
 * Six pièces : contrat-cadre, contrat de sous-traitance, contrat de travail, lettre de mission,
 * lettre de mission v2 (conditions particulières du contrat-cadre) et mandat OPCO.
 *
 * LOT JURIDIQUE : le texte reste IDENTIQUE mot pour mot. Ce fichier le garde pour :
 *  - la version ÉMISE de chaque pièce (`GABARIT_VERSIONS`) ;
 *  - chaque version ARRÊTÉE (`VERSIONS_ARRETEES` : contrat-cadre v3 et v4, lettre de mission v2 et v3),
 *    comparée au composant que le registre rendrait, pas à un fichier supposé ;
 *  - les propriétés de page (docTitle, docNumber, estCopie, estSpecimen, eyebrow…).
 * Il garde aussi : rendu réel sans erreur, aucun bleu, aucun montant ni hexadécimal nouveau,
 * interrupteur « ancienne », aucun consommateur hors v2027.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  QualiopiPage as QualiopiPageV1,
  type PreuveSignature,
} from "@/server/qualiopi/documents/base-layout";
import { PageCharte as PageCharteV1 } from "@/server/qualiopi/documents/charte/v1";
import { PageCharte as PageCharteV2 } from "@/server/qualiopi/documents/charte/v2";
import {
  TARIF_JOURNEE_HT_CENTS,
  honorairesLettre,
} from "@/server/qualiopi/formateurs-independants/lettre-mission-v2-calcul";
import { GABARIT_VERSIONS } from "../../gabarit-versions";
import { VERSIONS_ARRETEES } from "../../versions-arretees";
import { ContratCadrePdf as CadreV1, type ContratCadreData } from "../../contrat-cadre";
import { ContratSousTraitancePdf as SousTraitanceV1 } from "../../contrat-sous-traitance";
import { ContratTravailPdf as TravailV1, type ContratTravailData } from "../../contrat-travail";
import { LettreMissionPdf as LettreV1, type LettreMissionData } from "../../lettre-mission";
import {
  LettreMissionV2Pdf as LettreV2V1,
  type LettreMissionV2Data,
} from "../../lettre-mission-v2";
import { MandatOpcoPdf as MandatV1, type MandatOpcoData } from "../../mandat-opco";
import { ContratCadrePdf as CadreV2 } from "../contrat-cadre";
import { ContratCadrePdf as CadreArreteeV3V2 } from "../contrat-cadre-arretee-v3";
import { ContratSousTraitancePdf as SousTraitanceV2 } from "../contrat-sous-traitance";
import { ContratTravailPdf as TravailV2 } from "../contrat-travail";
import { LettreMissionPdf as LettreV2 } from "../lettre-mission";
import { LettreMissionV2Pdf as LettreV2V2 } from "../lettre-mission-v2";
import { LettreMissionV2Pdf as LettreArreteeV2V2 } from "../lettre-mission-v2-arretee-v2";
import { MandatOpcoPdf as MandatV2 } from "../mandat-opco";
import { QualiopiPage as QualiopiPageV2 } from "../cadre-v2-contrats";
import { PDF_V2027 } from "../interrupteur";
import { exigerTexteIdentique } from "./texte-identique";
import { PageCharte as PageCharte2027 } from "../page-2027";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

// ============================================================
// Données fictives figées (les montants viennent du calcul de la lettre v2, jamais écrits ici)
// ============================================================

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "XX00000000000",
  qualiopi: "FR-2024-00000",
  siret: "12345678900000",
  adresseSiege: "1 rue de la Formation, 75001 Paris",
  adresseExercice: "1 rue de la Formation, 75001 Paris",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://axion-ia.fr",
};
const IDENTITE_SANS_NDA: OrganismeIdentite = { ...IDENTITE, nda: "" };
const IDENTITE_SANS_QUALIOPI: OrganismeIdentite = { ...IDENTITE, qualiopi: "" };

const PREUVE: PreuveSignature = {
  signataireNom: "Jeanne Exemple",
  signataireQualite: "Présidente",
  signeAtLisible: "12/10/2026 à 09:41",
  empreinte: "a1b2c3d4e5f60718",
  methode: "trace",
};

const CADRE_BASE: ContratCadreData = {
  numero: "AXI-FORM-2026-010",
  nature: "independant",
  cocontractant: {
    prenomNom: "Jean Dupont",
    siret: "11122233344400",
    adresse: "5 chemin du Formateur, 44000 Nantes",
    numeroDeclaration: null,
    tvaIntracom: null,
    email: "jean.dupont@formateur.fr",
  },
  mandatAutofacturation: true,
  axion: {
    regionDeclaration: "Auvergne-Rhône-Alpes",
    certificateur: "Certificateur Exemple",
    adresseFormateurs: "formateurs@axion-ia.fr",
  },
  dateContrat: "14/10/2026",
};

const CADRE_ORGANISME: ContratCadreData = {
  ...CADRE_BASE,
  nature: "organisme",
  cocontractant: {
    prenomNom: "Marie Martin",
    societe: { denomination: "Formations Exemple SAS", forme: "SAS", capital: "1 000" },
    qualiteRepresentant: "Présidente",
    siret: "55566677788800",
    adresse: "10 rue des Écoles, 69001 Lyon",
    numeroDeclaration: "84691234569",
    regionDeclaration: "Auvergne-Rhône-Alpes",
    tvaIntracom: "FR00555666777",
    email: "contact@formations-exemple.fr",
  },
  mandatAutofacturation: false,
};

const SOUS_TRAITANCE_BASE = {
  numero: "AXI-FORM-2026-050",
  sousTraitant: {
    nom: "Jean Dupont — Consultant IA",
    siret: "11122233344400",
    nda: "44000000044",
    adresse: "5 chemin du Formateur, 44000 Nantes",
    email: "jean.dupont@formateur.fr",
  },
  missions: [
    "Animer les modules « IA générative » du catalogue AXI-034.",
    "Concevoir les supports pédagogiques associés.",
  ],
  dateDebut: "01/09/2026",
  dateFin: "31/12/2026",
  remuneration: "Honoraires à la journée, facturés à la mission.",
  conformiteVerifieeAt: "20/08/2026",
  dateContrat: "20/08/2026",
};

const TRAVAIL_BASE: ContratTravailData = {
  numero: "AXI-CT-2026-001",
  salarie: {
    nom: "Durand",
    prenom: "Claire",
    dateNaissance: "01/02/1990",
    lieuNaissance: "Lyon",
    adresse: "3 rue des Lilas, 69003 Lyon",
  },
  type: "cdi",
  dateEmbauche: "01/09/2026",
  poste: "Formatrice",
  classification: "Cadre",
  dureeHebdoHeures: "35",
  lieuTravail: "Lyon",
  periodeEssai: { valeur: 3, unite: "mois" },
  remunerationMensuelle: "Montant fixé au contrat",
  variableActive: true,
  representant: "Jeanne Exemple",
  conventionCollective: "Convention collective exemple",
  conventionIdcc: "1486",
  dateContrat: "20/08/2026",
};

const LETTRE_BASE: LettreMissionData = {
  numero: "AXI-LM-2026-001",
  formateur: {
    nomPrenom: "Jean Dupont",
    siretOuSirenOuNaf: "11122233344400",
    adresse: "5 chemin du Formateur, 44000 Nantes",
    email: "jean.dupont@formateur.fr",
    telephone: "+33 6 00 00 00 00",
    specialite: "IA générative",
  },
  objetMission: "Animation de la formation « IA pour bien commencer ».",
  formations: [
    {
      intitule: "IA pour bien commencer",
      dateDebut: "10/06/2026",
      dateFin: "11/06/2026",
      lieuOuModalite: "Présentiel — Lyon",
      dureeHeures: 14,
    },
  ],
  tarifJourHt: TARIF_JOURNEE_HT_CENTS / 100,
  dateMission: "01/06/2026",
};

const HONORAIRES = honorairesLettre({
  jours: [
    { date: "2026-10-20", heureDebut: "09:00", heureFin: "17:00" },
    { date: "2026-10-21", heureDebut: "09:00", heureFin: "11:30" },
  ],
  tarifJourneeHtCents: TARIF_JOURNEE_HT_CENTS,
  forfaitDeplacementParJourHtCents: null,
  joursDeplacement: 0,
});

const LETTRE_V2_BASE: LettreMissionV2Data = {
  numero: "AXI-LM-2026-002",
  partie: {
    forme: "independant",
    nomPrenom: "Jean Dupont",
    siret: "11122233344400",
    nda: "44000000044",
  },
  contratCadre: { version: 4, signeLe: "14/10/2026" },
  accordLe: "15/10/2026 à 09:41",
  formation: {
    intitule: "IA pour bien commencer",
    reference: "AXI-SESS-2026-001",
    client: "ACME",
    stagiaires: 6,
  },
  jours: [
    { date: "20/10/2026", horaires: "09:00-17:00", demiJournees: 2, lieu: "Lyon" },
    { date: "21/10/2026", horaires: "09:00-11:30", demiJournees: 1, lieu: "à distance" },
  ],
  journees: HONORAIRES.journees,
  demiJournees: HONORAIRES.demiJournees,
  tarifJourneeHtCents: TARIF_JOURNEE_HT_CENTS,
  honorairesHtCents: HONORAIRES.honorairesHtCents,
  deplacement: null,
  totalHtCents: HONORAIRES.totalHtCents,
  mentionTva: "TVA non applicable, article 293 B du CGI",
  echeancePaiement: "20/11/2026",
  autofacturation: true,
  financeurEnAttente: false,
  mentionExpresse: null,
  dateMission: "15/10/2026",
};

const MANDAT_BASE: MandatOpcoData = {
  numero: "AXI-MD-2026-001",
  entreprise: {
    raisonSociale: "ACME SAS",
    siret: "99988877766600",
    adresse: "10 avenue du Client, 69001 Lyon",
    representant: "Paul Client",
    qualiteRepresentant: "Directeur général",
  },
  opco: { nom: "OPCO Exemple", adresse: "1 place de l'OPCO, 75008 Paris" },
  action: {
    intitule: "IA pour bien commencer",
    dateDebut: "10/06/2026",
    dateFin: "11/06/2026",
    dureeHeures: 14,
    stagiaires: ["Alice Dupont", "Bruno Martin"],
    numeroConvention: "AXI-DOC-2026-039",
  },
  dateMandat: "01/06/2026",
};

// ============================================================
// Cas : version émise et versions arrêtées
// ============================================================

type Props = Record<string, unknown>;
const el = (C: unknown, props: Props): React.ReactElement =>
  React.createElement(C as React.ComponentType<Props>, props);

interface Cas {
  readonly nom: string;
  readonly ancien: (i: OrganismeIdentite) => React.ReactElement;
  readonly nouveau: (i: OrganismeIdentite) => React.ReactElement;
  readonly identites?: readonly OrganismeIdentite[];
}

const paire = (nom: string, V1: unknown, V2: unknown, data: object, identites?: Cas["identites"]) =>
  ({
    nom,
    ancien: (i) => el(V1, { data, identite: i }),
    nouveau: (i) => el(V2, { data, identite: i }),
    ...(identites ? { identites } : {}),
  }) satisfies Cas;

const signe = <D extends object>(d: D, parties: string[]): D => ({
  ...d,
  signatures: Object.fromEntries(parties.map((p) => [p, PREUVE])),
});

const TOUTES = [IDENTITE, IDENTITE_SANS_NDA, IDENTITE_SANS_QUALIOPI] as const;

const CAS: readonly Cas[] = [
  // contrat-cadre : version arrêtée 4 (= composant du registre) ; v3 archivée, son propre texte.
  paire("contrat-cadre v4, indépendant", CadreV1, CadreV2, CADRE_BASE, TOUTES),
  paire("contrat-cadre v4, indépendant, copie signée", CadreV1, CadreV2, {
    ...signe(CADRE_BASE, ["sous_traitant", "axionia"]),
    estCopie: true,
  }),
  paire("contrat-cadre v4, organisme sans mandat", CadreV1, CadreV2, CADRE_ORGANISME),
  paire("contrat-cadre v4, indépendant en société", CadreV1, CadreV2, {
    ...CADRE_BASE,
    cocontractant: {
      ...CADRE_BASE.cocontractant,
      societe: { denomination: "Dupont Conseil EURL", forme: "EURL", capital: "5 000" },
    },
  }),
  paire(
    "contrat-cadre v3 arrêtée (archive)",
    VERSIONS_ARRETEES.contrat_sous_traitance?.[3]?.Composant,
    CadreArreteeV3V2,
    CADRE_BASE,
  ),
  paire(
    "contrat-cadre v3 arrêtée, organisme",
    VERSIONS_ARRETEES.contrat_sous_traitance?.[3]?.Composant,
    CadreArreteeV3V2,
    CADRE_ORGANISME,
  ),
  // contrat de sous-traitance : version émise 2.
  paire(
    "contrat de sous-traitance v2 émis",
    SousTraitanceV1,
    SousTraitanceV2,
    SOUS_TRAITANCE_BASE,
    TOUTES,
  ),
  paire(
    "contrat de sous-traitance, durée indéterminée, non vérifié",
    SousTraitanceV1,
    SousTraitanceV2,
    {
      ...SOUS_TRAITANCE_BASE,
      dateFin: "",
      conformiteVerifieeAt: "",
      sousTraitant: { nom: "Cabinet Sans Identifiants" },
    },
  ),
  paire("contrat de sous-traitance, copie signée", SousTraitanceV1, SousTraitanceV2, {
    ...signe(SOUS_TRAITANCE_BASE, ["sous_traitant", "axionia"]),
    estCopie: true,
  }),
  // contrat de travail : version émise 2.
  paire("contrat de travail v2 émis, CDI", TravailV1, TravailV2, TRAVAIL_BASE, TOUTES),
  paire("contrat de travail, CDD, essai en semaines", TravailV1, TravailV2, {
    ...TRAVAIL_BASE,
    type: "cdd",
    dateFin: "31/12/2026",
    motifCdd: "Accroissement temporaire d'activité",
    periodeEssai: { valeur: 2, unite: "semaines" },
    variableActive: false,
  }),
  paire("contrat de travail, spécimen sans convention collective", TravailV1, TravailV2, {
    ...TRAVAIL_BASE,
    conventionCollective: "",
    conventionIdcc: "",
    periodeEssai: null,
    estSpecimen: true,
    specimenMotif: "Convention collective non renseignée",
  }),
  paire("contrat de travail, copie signée", TravailV1, TravailV2, {
    ...signe(TRAVAIL_BASE, ["axionia", "formateur"]),
    estCopie: true,
  }),
  // lettre de mission : version émise 1.
  paire("lettre de mission v1 émise", LettreV1, LettreV2, LETTRE_BASE, TOUTES),
  paire("lettre de mission, lettre-cadre et barème par formation", LettreV1, LettreV2, {
    ...LETTRE_BASE,
    periode: { du: "01/06/2026", au: "30/06/2026" },
    remunerations: [{ intitule: null, libelle: "Selon le barème en vigueur" }],
    formateur: { ...LETTRE_BASE.formateur, statut: "dirigeant" },
  }),
  paire("lettre de mission, tarif à zéro et copie signée", LettreV1, LettreV2, {
    ...signe(LETTRE_BASE, ["axionia", "formateur"]),
    tarifJourHt: 0,
    estCopie: true,
  }),
  // lettre de mission v2 : v2 archivée, v3 = composant arrêté du registre.
  paire(
    "lettre de mission v3 arrêtée, indépendant",
    VERSIONS_ARRETEES.lettre_mission?.[3]?.Composant,
    LettreV2V2,
    LETTRE_V2_BASE,
    TOUTES,
  ),
  paire(
    "lettre de mission v3 arrêtée, organisme, déplacement, financeur en attente",
    VERSIONS_ARRETEES.lettre_mission?.[3]?.Composant,
    LettreV2V2,
    {
      ...LETTRE_V2_BASE,
      partie: {
        forme: "organisme",
        denomination: "Formations Exemple SAS",
        siret: "55566677788800",
        nda: "84691234569",
        intervenant: "Marie Martin",
      },
      deplacement: { forfaitParJourHtCents: 10_000, joursDeplacement: 2, totalHtCents: 20_000 },
      totalHtCents: LETTRE_V2_BASE.totalHtCents + 20_000,
      financeurEnAttente: true,
      autofacturation: false,
      mentionExpresse: "Mention expresse d'essai",
      echeancesParMois: ["20/11/2026", "20/12/2026"],
      formation: { ...LETTRE_V2_BASE.formation, adaptationHandicap: "Salle de plain-pied" },
    },
  ),
  paire(
    "lettre de mission v3 arrêtée, signée",
    VERSIONS_ARRETEES.lettre_mission?.[3]?.Composant,
    LettreV2V2,
    signe(LETTRE_V2_BASE, ["formateur", "axionia"]),
  ),
  paire(
    "lettre de mission v2 arrêtée (archive)",
    VERSIONS_ARRETEES.lettre_mission?.[2]?.Composant,
    LettreArreteeV2V2,
    LETTRE_V2_BASE,
  ),
  // mandat OPCO : version émise 1.
  paire("mandat OPCO v1 émis", MandatV1, MandatV2, MANDAT_BASE, TOUTES),
  paire("mandat OPCO, spécimen, sans convention ni adresse d'OPCO", MandatV1, MandatV2, {
    ...MANDAT_BASE,
    opco: { nom: "OPCO Exemple" },
    action: { ...MANDAT_BASE.action, numeroConvention: undefined },
    estSpecimen: true,
    specimenMotif: "Identité incomplète",
  }),
  paire("mandat OPCO, copie signée", MandatV1, MandatV2, {
    ...signe(MANDAT_BASE, ["client", "axionia"]),
    estCopie: true,
  }),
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

/** Texte de la pièce sans l'en-tête ni le pied de ses pages ; la puce « • » (décor en v2) est retirée. */
function texteCorps(doc: React.ReactElement, puceAncienne = false): string {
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
  // La puce « → » de la variante « objectifs » du cadre actuel est un décor : en v2 la puce est dessinée.
  return texte.replace(puceAncienne ? /[•→]/g : /•/g, " ");
}

const sansTypeNiEnfants = (doc: React.ReactElement) =>
  proprietesDesPages(doc).map(({ type: _t, children: _c, suite: _s, ...reste }) => reste);

describe("P3b : le texte du corps est celui de la pièce actuelle, mot pour mot", () => {
  for (const cas of CAS) {
    for (const identite of cas.identites ?? [IDENTITE]) {
      it(`${cas.nom} (NDA ${identite.nda ? "présent" : "absent"}, Qualiopi ${identite.qualiopi ? "oui" : "non"})`, () => {
        const ancien = texteCorps(cas.ancien(identite), true);
        const nouveau = texteCorps(cas.nouveau(identite));
        expect(ancien.replace(/\s+/g, " ").trim().length).toBeGreaterThan(300);
        exigerTexteIdentique(ancien, nouveau);
        // Mêmes propriétés de page : docTitle, docNumber, estCopie, estSpecimen, eyebrow…
        expect(sansTypeNiEnfants(cas.nouveau(identite))).toEqual(
          sansTypeNiEnfants(cas.ancien(identite)),
        );
      });
    }
  }
});

describe("P3b : les versions couvertes sont celles du registre", () => {
  it("version émise et versions arrêtées nommées dans ce test", () => {
    expect(GABARIT_VERSIONS.contrat_sous_traitance).toBe(2);
    expect(GABARIT_VERSIONS.contrat_travail).toBe(2);
    expect(GABARIT_VERSIONS.lettre_mission).toBe(1);
    expect(GABARIT_VERSIONS.mandat_opco).toBe(1);
    expect(Object.keys(VERSIONS_ARRETEES.contrat_sous_traitance ?? {}).sort()).toEqual(["3", "4"]);
    expect(Object.keys(VERSIONS_ARRETEES.lettre_mission ?? {}).sort()).toEqual(["2", "3"]);
  });

  it("la v4 du contrat-cadre et la v3 de la lettre sont le composant actuel, la v2027 en reprend le texte", () => {
    expect(VERSIONS_ARRETEES.contrat_sous_traitance?.[4]?.Composant).toBe(CadreV1);
    expect(VERSIONS_ARRETEES.lettre_mission?.[3]?.Composant).toBe(LettreV2V1);
  });

  it("les versions archivées se distinguent des versions suivantes (le test ne compare pas deux copies de la même chose)", () => {
    const v3 = texteCorps(
      el(VERSIONS_ARRETEES.contrat_sous_traitance?.[3]?.Composant, {
        data: CADRE_BASE,
        identite: IDENTITE,
      }),
    );
    const v4 = texteCorps(el(CadreV2, { data: CADRE_BASE, identite: IDENTITE }));
    expect(v3).not.toBe(v4);
  });
});

describe("P3b : le cadre de page v2 garde l'identité de l'organisme", () => {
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
});

describe("P3b : rendu réel sans erreur", () => {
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

// ============================================================
// Sources
// ============================================================

describe("P3b : sources v2027", () => {
  const dossier = path.resolve(__dirname, "..");
  const racine = path.resolve(dossier, "..");
  const PIECES: ReadonlyArray<[string, string]> = [
    ["contrat-cadre.tsx", "contrat-cadre.tsx"],
    ["contrat-cadre-arretee-v3.tsx", "archives/contrat-cadre.v3.tsx"],
    ["contrat-sous-traitance.tsx", "contrat-sous-traitance.tsx"],
    ["contrat-travail.tsx", "contrat-travail.tsx"],
    ["lettre-mission.tsx", "lettre-mission.tsx"],
    ["lettre-mission-v2.tsx", "lettre-mission-v2.tsx"],
    ["lettre-mission-v2-arretee-v2.tsx", "archives/lettre-mission-v2.v2.tsx"],
    ["mandat-opco.tsx", "mandat-opco.tsx"],
  ];
  const sansCommentaires = (src: string): string =>
    src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const lire = (p: string): string => fs.readFileSync(p, "utf8");
  const lignesMontant = (code: string): string[] =>
    code
      .split("\n")
      .filter((l) => /€/.test(l))
      .map((l) => l.trim())
      .sort();

  it("les six pièces, leurs deux versions arrêtées et le cadre sont présents", () => {
    for (const [nouveau] of PIECES)
      expect(fs.existsSync(path.join(dossier, nouveau)), nouveau).toBe(true);
    expect(fs.existsSync(path.join(dossier, "cadre-v2-contrats.tsx"))).toBe(true);
  });

  it("aucun bleu, aucune charte v1, aucun hexadécimal en dur", () => {
    for (const f of fs
      .readdirSync(dossier)
      .filter((x) => x.endsWith(".tsx") && x !== "specimens.tsx")) {
      const code = sansCommentaires(lire(path.join(dossier, f)));
      expect(code, `${f} : bleu`).not.toMatch(
        /bleu|["']primary(-(?!fg)[a-z]+)?["']|1F5FA8|E8F0FA/i,
      );
      expect(code, `${f} : charte v1`).not.toMatch(/charte\/v1|CHARTE_(COULEURS|TYPO|RAYONS)/);
      expect(code, `${f} : hexadécimal`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });

  it("aucun montant nouveau : chaque ligne qui porte « € » est celle de la pièce actuelle", () => {
    for (const [nouveau, ancien] of PIECES) {
      const a = lignesMontant(sansCommentaires(lire(path.join(racine, ancien))));
      const n = lignesMontant(sansCommentaires(lire(path.join(dossier, nouveau))));
      expect(n, nouveau).toEqual(a);
    }
    const cadre = sansCommentaires(lire(path.join(dossier, "cadre-v2-contrats.tsx")));
    expect(cadre).not.toMatch(/€/);
  });

  it("n'émet rien : interrupteur « ancienne », aucun consommateur hors v2027", () => {
    expect(PDF_V2027.contrats).toBe("ancienne");
    const fichiers = fs
      .readdirSync(racine)
      .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"))
      .filter((f) => !f.endsWith(".spec.tsx") && !f.endsWith(".spec.ts"));
    for (const f of fichiers) {
      expect(lire(path.join(racine, f)), f).not.toMatch(
        /v2027\/(?!interrupteur|composition-pieces)/,
      );
    }
  });
});
