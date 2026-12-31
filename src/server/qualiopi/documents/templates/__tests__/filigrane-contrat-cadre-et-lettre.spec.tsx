// @vitest-environment node
/**
 * Filigrane « COPIE » et marquage « SPÉCIMEN » : `generateDocument` les pose dans `data`
 * (`estCopie`, `estSpecimen`, `specimenMotif`). La convention les transmet à sa page ; le
 * contrat-cadre et la lettre de mission doivent faire de même. Sans filigrane, rien ne change.
 */
import React from "react";
import { describe, expect, it } from "vitest";

import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { ContratCadrePdf, type ContratCadreData } from "../contrat-cadre";
import { LettreMissionV2Pdf, type LettreMissionV2Data } from "../lettre-mission-v2";
import { assemblerLettreV2 } from "@/server/qualiopi/formateurs-independants/lettre-mission-v2-donnees";

const IDENTITE = {
  raisonSociale: "Axion-IA SAS",
  nda: "84000000000",
  qualiopi: "",
  siret: "12345678900011",
  adresseSiege: "1 rue de la Formation, 42000 Saint-Étienne",
  adresseExercice: "1 rue de la Formation, 42000 Saint-Étienne",
  email: "contact@exemple.fr",
  telephone: "",
  site: "https://www.exemple.fr",
  representantLegalNom: "Camille Martin",
  representantLegalQualite: "Présidente",
  capitalSocial: "1 000 €",
  rcsVille: "Saint-Étienne",
  siren: "123456789",
} as OrganismeIdentite;

const CONTRAT: ContratCadreData = {
  numero: "AXI-DOC-2026-900",
  dessin: 3,
  nature: "independant",
  cocontractant: {
    prenomNom: "Alex Durand",
    siret: "98765432100017",
    adresse: "5 chemin des Tilleuls, 69001 Lyon",
    numeroDeclaration: null,
    tvaIntracom: null,
    email: "alex@exemple.fr",
  },
  mandatAutofacturation: true,
  axion: { regionDeclaration: "Auvergne-Rhône-Alpes", adresseFormateurs: "formateurs@exemple.fr" },
  dateContrat: "12/10/2026",
};

function lettre(): LettreMissionV2Data {
  const a = assemblerLettreV2({
    numero: "LM-TEST",
    trainerId: "t-1",
    trainer: {
      prenom: "Marie",
      nom: "Dupont",
      statut: "sous_traitant",
      siret: "12345678900012",
      nda: "84380000000",
      regimeTvaHonoraires: "assujetti_20",
      mandatAutofacturationSigneAt: null,
      mandatAutofacturationRevoqueAt: null,
      organismeSousTraitantId: null,
    },
    contratCadre: { version: 3, signeLe: new Date("2026-10-02T10:00:00Z") },
    mission: {
      statut: "accord_hors_outil",
      reponduAt: null,
      accordHorsOutilAt: new Date("2026-10-12T07:41:00Z"),
      tarifHtCents: 35_000,
      forfaitDeplacementParJourHtCents: 8_000,
      regimeTvaFige: "assujetti_20",
    },
    session: {
      titre: "IA pour managers",
      numero: "AXI-SESS-2026-042",
      client: "Client SAS",
      stagiaires: 8,
      financeurEnAttente: true,
      lieu: "12 rue Exemple, Lyon",
      distanciel: false,
      affectes: [{ trainerId: "t-1" }],
      jours: [
        {
          date: new Date("2026-11-04T00:00:00Z"),
          heureDebut: "09:00",
          heureFin: "17:00",
          trainerId: null,
        },
      ],
    },
    dateMission: new Date("2026-10-12T08:00:00Z"),
  });
  if (!a.ok) throw new Error(a.motif);
  return a.data;
}

const MOTIF = "Identité de l'organisme incomplète : essai.";

const PIECES = [
  [
    "contrat-cadre",
    (extra: object) =>
      React.createElement(ContratCadrePdf, { data: { ...CONTRAT, ...extra }, identite: IDENTITE }),
  ],
  [
    "lettre de mission",
    (extra: object) =>
      React.createElement(LettreMissionV2Pdf, {
        data: { ...lettre(), ...extra },
        identite: IDENTITE,
      }),
  ],
] as const;

describe.each(PIECES)("%s : filigrane transmis à la page", (_nom, rendre) => {
  const texte = (extra: object) => collectPdfTextNormalized(rendre(extra));

  it("estCopie : le mot COPIE est dans la pièce", () => {
    expect(texte({ estCopie: true })).toMatch(/\bCOPIE\b/);
  });

  it("estSpecimen : SPÉCIMEN et son motif sont dans la pièce", () => {
    const t = texte({ estSpecimen: true, specimenMotif: MOTIF });
    expect(t).toContain("SPÉCIMEN");
    expect(t).toContain(MOTIF);
  });

  it("sans filigrane : ni COPIE ni SPÉCIMEN", () => {
    const t = texte({});
    expect(t).not.toMatch(/\bCOPIE\b/);
    expect(t).not.toContain("SPÉCIMEN");
  });
});
