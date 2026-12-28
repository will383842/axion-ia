// @vitest-environment node

/**
 * Information des stagiaires sur l'espace client de leur employeur (RGPD, art. 13 et 14 ; ADR 0086, Q1).
 *
 * 1. La mention est IMPRIMÉE dans les deux livrets, les deux convocations et la politique publiée.
 * 2. Aucun de ces textes n'affirme que l'employeur voit les questionnaires.
 * 3. Ce que les textes promettent reste ce que le code montre : la liste blanche des pièces.
 */
import React from "react";
import { describe, expect, it } from "vitest";

import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  ConvocationPdf,
  type ConvocationData,
} from "@/server/qualiopi/documents/templates/convocation";
import {
  LivretAccueilPdf,
  type LivretAccueilData,
} from "@/server/qualiopi/documents/templates/livret-accueil";
import { ConvocationPdf as Convocation2027 } from "@/server/qualiopi/documents/templates/v2027/convocation";
import { LivretAccueilPdf as Livret2027 } from "@/server/qualiopi/documents/templates/v2027/livret-accueil";
import { ROLES_ESPACE_CLIENT } from "@/server/qualiopi/espace-client/acces-membre";
import { SEUIL_AGREGAT } from "@/server/qualiopi/espace-client/agregats";
import { typesDocumentVisibles } from "@/server/qualiopi/espace-client/pieces-visibles";

import { getLegal } from "@/content/legal";

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Organisme d'essai",
  nda: "84691234567",
  qualiopi: "",
  siret: "12345678901234",
  adresseSiege: "1 rue de l'Essai, 75001 Paris",
  adresseExercice: "1 rue de l'Essai, 75001 Paris",
  email: "essai@example.org",
  telephone: "",
  site: "https://www.example.org",
};
const CONVOCATION: ConvocationData = {
  numero: "AXI-DOC-2026-010",
  intituleFormation: "IA au quotidien",
  dateDebut: "10/11/2026",
  dateFin: "11/11/2026",
  horaires: "09h00–12h30, 13h30–17h00",
  dureeHeures: 14,
  modalite: "présentiel",
  nomFormateur: "Formatrice Essai",
  contactEmail: "essai@example.org",
  nomStagiaire: "Stagiaire Essai",
};
const LIVRET: LivretAccueilData = {
  numero: "AXI-DOC-2026-013",
  contactPedagogique: { nomPrenom: "Formatrice Essai", email: "essai@example.org" },
  dateVersion: "3 novembre 2026",
};

const convocation = (C: typeof ConvocationPdf, versionTexte: 1 | 2) =>
  collectPdfTextNormalized(<C data={{ ...CONVOCATION, versionTexte }} identite={IDENTITE} />);
const livret = (C: typeof LivretAccueilPdf, versionTexte: 1 | 2) =>
  collectPdfTextNormalized(<C data={{ ...LIVRET, versionTexte }} identite={IDENTITE} />);

const politique = getLegal("politique-confidentialite");
const rubrique = (langue: "fr" | "en"): string =>
  politique[langue].sections.find((s) => s.anchor === "stagiaires-espace-client")?.body ?? "";

const LIVRETS = [
  ["livret d'accueil, texte 1", livret(LivretAccueilPdf, 1)],
  ["livret d'accueil, texte 2", livret(LivretAccueilPdf, 2)],
  ["livret d'accueil 2027, texte 1", livret(Livret2027, 1)],
  ["livret d'accueil 2027, texte 2", livret(Livret2027, 2)],
] as const;
const CONVOCATIONS = [
  ["convocation, texte 1", convocation(ConvocationPdf, 1)],
  ["convocation, texte 2", convocation(ConvocationPdf, 2)],
  ["convocation 2027, texte 1", convocation(Convocation2027, 1)],
  ["convocation 2027, texte 2", convocation(Convocation2027, 2)],
] as const;

describe("la mention est imprimée", () => {
  it.each(LIVRETS)("%s", (_nom, texte) => {
    // Dans la section RGPD, pas ailleurs.
    const section = texte.slice(texte.indexOf("Protection de vos données personnelles"));
    expect(section).toContain("Si votre employeur a commandé cette formation, il peut consulter");
    // « certificat » n'y est pas écrit : un livret sans numéro Qualiopi ne dit rien de « certif… »
    // (`formulaires-contenu.spec.tsx`). La politique, elle, nomme la pièce.
    expect(section).toContain("le document qui établit la réalisation de la formation");
    expect(section).toContain("la durée que vous avez suivie");
    expect(section).toContain("seulement à partir de cinq personnes");
    expect(section).toContain("Cet espace ne lui montre ni vos réponses aux questionnaires");
    expect(section).toContain("politique de confidentialité");
  });

  it.each(CONVOCATIONS)("%s, avec le renvoi au livret", (_nom, texte) => {
    expect(texte).toContain("Si votre employeur a commandé cette formation, il peut consulter");
    expect(texte).toContain("mais pas vos réponses aux questionnaires");
    expect(texte).toContain(
      "livret d'accueil, rubrique « Protection de vos données personnelles »",
    );
  });

  it("politique de confidentialité : données, finalité, base légale, destinataires, durée, droits", () => {
    const fr = rubrique("fr");
    for (const attendu of [
      "Si votre employeur a commandé la formation que vous suivez, il peut disposer",
      "L'accès est ouvert entreprise par entreprise",
      "votre nom peut figurer dans la convention et les factures de cette session",
      "nous sont communiqués par votre employeur ou par vous-même",
      "Ce que cet espace ne lui montre pas : vos réponses aux questionnaires",
      "Finalité :",
      "art. 6.1.f",
      "Destinataires :",
      "Conservation : celle des données clients",
      "vous opposer",
      "CNIL",
    ]) {
      expect(fr, attendu).toContain(attendu);
    }
    // Base légale = intérêt légitime : pas de droit à la portabilité (art. 20).
    expect(fr).not.toMatch(/portabilité/);
    expect(rubrique("en")).not.toMatch(/portability/);
    // La fonction s'imprime dans la convention et le certificat, jamais sur une facture.
    expect(fr).toContain(
      "votre fonction, si elle nous est connue, dans la convention et le certificat de réalisation",
    );
    expect(rubrique("en")).toContain(
      "your job title, if we know it, in the agreement and the certificate of completion",
    );
    expect(fr).toContain("Si vous financez vous-même votre place");
    // Les deux rubriques auxquelles elle renvoie existent.
    const titres = politique.fr.sections.map((s) => s.title);
    expect(titres).toContain("Durée de conservation");
    expect(titres).toContain("Vos droits");
  });

  it("la version anglaise porte la même rubrique", () => {
    expect(rubrique("en")).toContain("If your employer ordered the training you attend");
    expect(rubrique("en")).toContain(
      "If you pay yourself for your place in a session ordered by your employer",
    );
    expect(rubrique("en")).toContain("does not show it: your answers to questionnaires");
  });
});

/**
 * Les phrases qui parlent à la fois de l'employeur (ou de son espace) et des réponses, des
 * questionnaires ou des évaluations, sans la négation attendue.
 */
function affirmations(texte: string): string[] {
  return texte
    .split(/(?<=[.;?!])\s+/)
    .filter((p) => /employeur|cet espace|espace client|\bil peut\b/i.test(p))
    .filter((p) => /questionnaire|vos réponses|résultats d'évaluation|positionnement/i.test(p))
    .filter((p) => !/ne lui montre (ni|pas)|mais pas vos réponses/i.test(p));
}

describe("aucun texte n'affirme que l'employeur voit les questionnaires", () => {
  it.each([...LIVRETS, ...CONVOCATIONS, ["politique", rubrique("fr")] as const])(
    "%s",
    (_nom, texte) => {
      expect(affirmations(texte)).toEqual([]);
    },
  );

  it("contre-témoin : le détecteur voit une affirmation", () => {
    for (const faux of [
      "Votre employeur peut consulter vos réponses aux questionnaires.",
      "Il peut aussi y voir vos résultats d'évaluation.",
      "Cet espace lui montre vos questionnaires de satisfaction.",
    ]) {
      expect(affirmations(faux), faux).toHaveLength(1);
    }
  });

  it("ni promesse ni certification de l'organisme dans la rubrique", () => {
    for (const texte of [rubrique("fr"), rubrique("en")]) {
      expect(texte).not.toMatch(/garanti|guarantee|certifi(é|cation|ed)|qualiopi/i);
    }
  });
});

describe("les textes suivent le code", () => {
  it("la liste blanche des pièces est celle que les textes décrivent", () => {
    const visibles = new Set(
      ROLES_ESPACE_CLIENT.flatMap((role) => [
        ...typesDocumentVisibles(role, "conventions"),
        ...typesDocumentVisibles(role, "certificats"),
      ]),
    );
    expect(
      [...visibles].sort(),
      "Une nouvelle pièce est montrée à l'employeur : revoir d'abord `information-espace-client.ts`.",
    ).toEqual(["certificat_realisation", "convention", "convention_tripartite", "programme"]);
  });

  it("le seuil des moyennes est bien de cinq personnes", () => {
    expect(SEUIL_AGREGAT).toBe(5);
  });
});
