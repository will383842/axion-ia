// @vitest-environment node

/**
 * Convention bipartite — le paragraphe de remboursement de la Journée IA (CGV art. 47.10) ne
 * s'imprime que si `data.journeeIa === true` (photo de `Devis.journeeIa`). Absent ou faux : le texte
 * est celui de la v8, mot pour mot.
 *
 * v13 (11/12/2026) : le paragraphe COURANT suit la règle des 10 000 € HT par an. Les archives v9 à
 * v12 impriment, mot pour mot, l'ancien paragraphe signé (« 3 fois le prix HT »), figé dans
 * `archives/garantie-journee-ia-figee.ts` : une convention déjà signée ne change jamais.
 */
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";

import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import {
  PHRASE_REMBOURSEMENT_CONTRAT,
  TEXTE_GARANTIE_JOURNEE_IA,
} from "@/server/qualiopi/devis/assistant/textes-rubriques";
import { GABARIT_VERSIONS } from "../gabarit-versions";
import { TEXTE_GARANTIE_JOURNEE_IA_CONVENTION_V9_A_V12 } from "../archives/garantie-journee-ia-figee";
import { gabaritArchive } from "../archives";

import { ConventionPdf, type ConventionData } from "../convention";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const identite: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "XX00000000000",
  qualiopi: "",
  siret: "12345678900000",
  adresseSiege: "1 rue de la Formation, 75001 Paris",
  adresseExercice: "1 rue de la Formation, 75001 Paris",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://axion-ia.fr",
};

const base: ConventionData = {
  numero: "AXI-DOC-2026-920",
  estCopie: false,
  client: {
    raisonSociale: "ACME SAS",
    siret: "98765432100000",
    adresse: "10 avenue du Client, 69001 Lyon",
    contact: "Alice Martin",
  },
  intitule: "La Journée IA",
  objectifs: ["Identifier les tâches à automatiser"],
  publicVise: "Dirigeants",
  dureeHeures: 7,
  dateDebut: "15/01/2027",
  dateFin: "15/01/2027",
  modalite: "Présentiel",
  lieu: "Lyon",
  effectif: 4,
  prixHt: 1000,
  dateConvention: "25/11/2026",
};

const rendu = (
  data: ConventionData,
  Composant: React.ComponentType<never> = ConventionPdf as never,
) => collectPdfTextNormalized(React.createElement(Composant as never, { data, identite }));

/** L'ancien paragraphe, tel qu'il a été signé de la v9 à la v12. Écrit ici en toutes lettres. */
const ANCIEN_PARAGRAPHE_SIGNE =
  "Garantie de remboursement de la Journée IA (article 47.10 des conditions générales). Le rapport vous est remis sous 10 jours ouvrés après la journée. Si les gains identifiés dans votre rapport n’atteignent pas 3 fois le prix HT de la journée, vous êtes remboursé sur demande écrite. Condition : le décideur et les personnes prévues sont présents pendant l’audit. La demande se fait par écrit dans les 30 jours suivant la remise du rapport. La garantie s’applique une seule fois par entreprise et ne se cumule pas avec la déduction du prix de la journée prévue à l’article 47.7. Elle s’applique dans les conditions et limites de l’article 47.10 des conditions générales de vente.";

/** Le rendu PDF normalise les espaces (dont les insécables) : on compare sur la même forme. */
const norm = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, " ").trim();

describe("convention — remboursement de la Journée IA", () => {
  it("la version courante est la 14 (dessin accepté) ; la v13 (règle des 10 000 € HT par an), les v12, v11, v10, v9 (paragraphe « 3 fois le prix ») et v8 sont archivées", () => {
    expect(GABARIT_VERSIONS.convention).toBe(14);
    for (const v of [13, 12, 11, 10, 9, 8]) {
      expect(gabaritArchive("convention", v), `v${v}`).toBeDefined();
    }
  });

  it("⛔ texte imprimé verrouillé (v13) : si ceci rougit, la clause d'une convention signée changerait — monter la version du gabarit convention et archiver", () => {
    expect(norm(TEXTE_GARANTIE_JOURNEE_IA)).toBe(
      "Remboursement de la Journée IA (article 47.10 des conditions générales). Le rapport vous est remis sous 10 jours ouvrés après la journée. Si les gains identifiés dans votre rapport n’atteignent pas 10 000 € HT par an, la journée vous est remboursée intégralement (prix TVA comprise, hors dépassements ; conditions : CGV art. 47.10), sur demande écrite. Condition : le décideur et les personnes prévues sont présents pendant l’audit. La demande se fait par écrit dans les 30 jours suivant la remise du rapport. Le remboursement s’applique une seule fois par entreprise et ne se cumule pas avec la déduction du prix de la journée prévue à l’article 47.7. Il s’applique dans les conditions et limites de l’article 47.10 des conditions générales de vente.",
    );
  });

  it("⛔ l'ancien paragraphe figé des archives est celui qui a été signé, mot pour mot", () => {
    expect(TEXTE_GARANTIE_JOURNEE_IA_CONVENTION_V9_A_V12).toBe(ANCIEN_PARAGRAPHE_SIGNE);
    expect(TEXTE_GARANTIE_JOURNEE_IA).not.toBe(ANCIEN_PARAGRAPHE_SIGNE);
  });

  it("journeeIa vrai : la v13 imprime le paragraphe courant (constante partagée avec le devis), jamais l'ancien", () => {
    const t = norm(rendu({ ...base, journeeIa: true }));
    expect(t).toContain("Remboursement de la Journée IA");
    expect(t).toContain("article 47.10");
    expect(t).toContain(norm(PHRASE_REMBOURSEMENT_CONTRAT));
    expect(TEXTE_GARANTIE_JOURNEE_IA).toContain(PHRASE_REMBOURSEMENT_CONTRAT);
    expect(t).not.toContain("3 fois le prix");
    expect(t).not.toContain("Garantie de remboursement");
  });

  it.each([9, 10, 11, 12])(
    "une convention d'une ancienne version (v%i) imprime l'ancien texte, mot pour mot",
    (v) => {
      const archive = gabaritArchive("convention", v);
      if (!archive) throw new Error(`v${v} absente`);
      const t = norm(rendu({ ...base, journeeIa: true }, archive as never));
      expect(t).toContain(norm(ANCIEN_PARAGRAPHE_SIGNE));
      expect(t).not.toContain(norm(PHRASE_REMBOURSEMENT_CONTRAT));
      expect(t).not.toContain("10 000");
    },
  );

  it.each([
    ["absent", base],
    ["faux", { ...base, journeeIa: false }],
  ])("journeeIa %s : rien n'est imprimé", (_nom, data) => {
    const t = rendu(data as ConventionData);
    expect(t).not.toContain("Remboursement de la Journée IA");
    expect(t).not.toContain("Garantie de remboursement");
    expect(t).not.toContain("47.10");
  });

  it("la v8 archivée n'imprime jamais le paragraphe, même si le champ est présent", () => {
    const v8 = gabaritArchive("convention", 8);
    if (!v8) throw new Error("v8 absente");
    const t = rendu({ ...base, journeeIa: true }, v8 as never);
    expect(t).not.toContain("Garantie de remboursement");
    expect(t).not.toContain("Remboursement de la Journée IA");
  });
});
