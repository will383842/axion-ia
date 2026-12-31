// @vitest-environment node

/** REFONTE-484 : ce que le nouveau dessin de l'autofacture doit garder. */
import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { collectPdfTextNormalized } from "../../collect-pdf-text";
import { AutofactureHonorairesPdf, type AutofactureData } from "../autofacture-honoraires";
import { CAS_AUTOFACTURE } from "./autofacture-cas.spec-util";

const texte = (d: AutofactureData) =>
  collectPdfTextNormalized(React.createElement(AutofactureHonorairesPdf, { data: d }));
const cas = (nom: string) => CAS_AUTOFACTURE.find(([n]) => n === nom)![1];

/**
 * Texte des 14 cas tel que l'écrivait le gabarit d'avant le dessin v3 (`origin/main`, REFONTE-500),
 * en-tête répété de l'émetteur retiré. ⛔ Ne se régénère pas : c'est la référence.
 */
const AVANT = JSON.parse(
  readFileSync(join(__dirname, "autofacture-texte-avant-484.json"), "utf8"),
) as Record<string, string>;

/** Le dessin v3 ajoute « : » après les libellés et « · » avant le numéro : rien d'autre. */
const sansPonctuationDeDessin = (t: string): string => t.replace(/ [:·](?= |$)/g, "");
const mots = (t: string): string[] => sansPonctuationDeDessin(t).split(" ").sort();

/** Les champs remontés en cartouches ou déplacés : chaque libellé garde SA valeur. */
const LIBELLES = [
  "N° de facture",
  "N° d'avoir",
  "Date d'émission",
  "Date d'échéance",
  "Date de la prestation",
  "Facture rectifiée",
  "Période des prestations",
  "Imputation",
];
function champs(avant: string): string[] {
  const zone = avant.slice(
    avant.indexOf("Informations de facturation "),
    avant.indexOf("Fournisseur (vendeur)"),
  );
  const bornes = LIBELLES.flatMap((l) => {
    const i = zone.indexOf(`${l} `);
    return i < 0 ? [] : [i];
  }).sort((a, b) => a - b);
  return bornes.map((debut, n) => zone.slice(debut, bornes[n + 1]).trim());
}

/**
 * REFONTE-505 : le bandeau ajoute le nom, l'adresse et l'identifiant de l'émetteur, déjà dans la
 * carte « Fournisseur ». Ce seul bloc est retiré avant la comparaison ; il doit être là, une fois.
 */
function sansBandeauEmetteur(t: string, d: AutofactureData): string {
  const { nom, adresseProfessionnelle: adresse, siret } = d.sousTraitant;
  const bloc = [nom, adresse, siret ? `${d.libelleIdentifiantFournisseur ?? "SIRET"} ${siret}` : ""]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
  expect(t.startsWith(bloc)).toBe(true);
  return t.slice(bloc.length).trim();
}

describe("autofacture : le texte d'avant, au mot près", () => {
  it("les 14 cas sont figés", () => {
    expect(Object.keys(AVANT)).toEqual(CAS_AUTOFACTURE.map(([nom]) => nom));
    expect(CAS_AUTOFACTURE).toHaveLength(14);
  });

  it.each(CAS_AUTOFACTURE)("%s", (nom, d) => {
    const avant = sansPonctuationDeDessin(AVANT[nom]!);
    const apres = sansPonctuationDeDessin(sansBandeauEmetteur(texte(d), d));
    // Tous les mots, montants et numéros, ni plus ni moins.
    expect(mots(apres)).toEqual(mots(avant));
    // L'encart de mandat, puis tout ce qui suit le vendeur (identités, lignes, totaux, mentions,
    // pied), à la suite et dans le même ordre.
    const encart = avant.slice(
      avant.search(/Autofacturation (Facture|Avoir) établie? au nom/),
      avant.indexOf(" Informations de facturation"),
    );
    expect(encart).toContain("prestation de services.");
    expect(apres).toContain(encart);
    // Le filigrane change de place dans l'arbre (sa présence est tenue par la liste des mots).
    const fin = (t: string) =>
      t.slice(t.indexOf("Fournisseur (vendeur)")).replace(/ (COPIE|SPÉCIMEN)$/, "");
    expect(fin(apres)).toBe(fin(avant));
    const attendus = champs(avant);
    expect(attendus.length).toBeGreaterThanOrEqual(3);
    for (const champ of attendus) expect(apres).toContain(champ);
  });
});

describe("autofacture : pages réellement rendues", () => {
  const DESIGNATION =
    "Commission d'apport (formation) — Journée IA — prix public 2 490,00 € HT, prix facturé 2 490,00 € HT";
  const lignes = (n: number): AutofactureData["lignes"] =>
    Array.from({ length: n }, () => ({ designation: DESIGNATION, montantHtCents: 45_000 }));
  const TOTAL = /Total à payer|Total TTC/;
  const RENDUS = ["apporteur-franchise", "apporteur-assujetti", "nom-adresse-longs"].flatMap(
    (nom) => [1, 2, 3, 5, 30].map((n) => [nom, n] as const),
  );

  async function pages(d: AutofactureData): Promise<string[]> {
    const element = React.createElement(AutofactureHonorairesPdf, { data: d });
    const pdf = await renderToBuffer(element as unknown as React.ReactElement<DocumentProps>);
    const proxy = await getDocumentProxy(new Uint8Array(pdf));
    return (await extractText(proxy, { mergePages: false })).text;
  }

  it.each(RENDUS)(
    "%s, %i ligne(s) : aucune page vide, total et mentions avec la dernière ligne",
    async (nom, n) => {
      const p = await pages({ ...cas(nom), lignes: lignes(n) });
      for (const page of p) expect(page).toMatch(/Commission d|pour\s+le\s+compte/);
      const derniere = p.findLastIndex((page) => page.includes("Commission d"));
      expect(p.findIndex((page) => TOTAL.test(page))).toBe(derniere);
      expect(p.findIndex((page) => page.includes("mentions légales"))).toBe(derniere);
      // Une ou deux lignes au nom ordinaire : une seule page.
      if (n <= 2 && nom !== "nom-adresse-longs") expect(p).toHaveLength(1);
    },
    60_000,
  );
});

describe("autofacture, dessin charte v3", () => {
  it.each(CAS_AUTOFACTURE)(
    "%s : mandat en premier, vendeur avant acheteur, sans slogan",
    (_, d) => {
      const t = texte(d);
      const mandat = t.indexOf("au nom et pour le compte");
      expect(mandat).toBeGreaterThan(-1);
      expect(mandat).toBeLessThan(t.indexOf("Date d'émission"));
      expect(t.indexOf("Fournisseur (vendeur)")).toBeLessThan(t.indexOf("Client (acheteur)"));
      expect(t).not.toContain(SLOGAN_AXION_COURT);
      expect(t).not.toContain("Votre facture");
    },
  );

  it("identifiants obligatoires vides : « Non renseigné » (adresse, SIRET, n° de TVA)", () => {
    expect(texte(cas("identifiant-manquant")).match(/Non renseigné/g)).toHaveLength(3);
  });

  it("avoir : ni échéance ni mentions de retard, renvoi à la facture rectifiée", () => {
    const t = texte(cas("avoir"));
    expect(t).not.toContain("Date d'échéance");
    expect(t).not.toContain("40 €");
    expect(t).toContain("Facture rectifiée : N° AXI-APP-2026-0009");
  });
});
