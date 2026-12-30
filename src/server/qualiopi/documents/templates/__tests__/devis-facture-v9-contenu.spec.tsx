// @vitest-environment node

/**
 * REFONTE-481 / 490 — le nouveau dessin (devis v9, facture v5) porte le contenu du précédent :
 * MÊME NOMBRE d'occurrences de chaque mot et de chaque montant, hors les écarts voulus listés dans
 * `ecartsVoulus`, et une pièce courte tient sur une page. Comparaison sur le texte extrait des PDF,
 * sans tenir compte de la casse.
 *
 * L'habillage répété à chaque page est retiré des deux côtés avant le compte (son nombre suit le
 * nombre de pages) : tête de la v8 / v4, bandeau réduit des pages suivantes, pied, et les répétitions
 * de la tête du tableau. Chaque pied est contrôlé à part (slogan et numéro d'activité ou mention).
 */

import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { formatEurosFromCents } from "../../base-layout";
import { nomBandeau } from "../../charte/v3";
import { computeTotauxFacture, TAUX_TVA_STANDARD } from "../../../legal/tva";
import { gabaritArchive } from "../archives";
import { DevisPdf, type DevisData } from "../devis";
import { FacturePdf, type FactureData } from "../facture";
import { CAS_DEVIS_481, CAS_FACTURE_481 } from "./pieces-cas-481.spec-util";

/** Bornes verticales (pt, depuis le bas) de l'habillage répété. */
interface Habillage {
  pied: number;
  /** Tête à retirer, selon le numéro de page. */
  tete: (page: number) => number;
}

/** v8 / v4 : tête à chaque page. */
const ANCIEN: Habillage = { pied: 50, tete: () => 760 };
/** v9 / v5 : bandeau réduit à partir de la page 2 (le grand bandeau de la page 1 est du contenu). */
const NOUVEAU: Habillage = { pied: 60, tete: (p) => (p > 1 ? 800 : Infinity) };

async function lire(
  element: React.ReactElement,
  habillage: Habillage,
): Promise<{ mots: string[]; texte: string; pied: string; pages: number }> {
  const buffer = await renderToBuffer(element as React.ReactElement<DocumentProps>);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  let texte = "";
  let pied = "";
  let tetesDeTableau = 0;
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const items = (await (await pdf.getPage(p)).getTextContent()).items.filter(
      (i): i is Extract<typeof i, { str: string }> => "str" in i,
    );
    const tete = items.find((i) => i.str === "Désignation" || i.str === "Prestation");
    const repetee = tete !== undefined && tetesDeTableau++ > 0;
    let ligne: number | null = null;
    for (const item of items) {
      // Le filigrane COPIE / ESSAI / SPÉCIMEN se répète à chaque page.
      if ((item.transform[3] as number) > 60) continue;
      const y = item.transform[5] as number;
      // Deux morceaux à des hauteurs différentes ne forment jamais un seul mot.
      const saut = ligne !== null && Math.abs(y - ligne) > 3 ? "\n" : "";
      ligne = y;
      const morceau = saut + item.str + (item.hasEOL ? "\n" : "");
      if (y < habillage.pied) pied += morceau;
      else if (y >= habillage.tete(p)) continue;
      else if (repetee && Math.abs(y - (tete.transform[5] as number)) < 3) continue;
      else texte += morceau;
    }
    texte += "\n";
  }
  // Coupures de ligne à l'intérieur d'un mot composé ou d'une empreinte de signature.
  texte = texte
    .replace(/-\n+/g, "-")
    .replace(/a\n+(?=a)/g, "a")
    .toUpperCase();
  return {
    // « : » et « · » ne sont que des séparateurs du dessin.
    mots: texte.split(/\s+/).filter((m) => m !== "" && m !== ":" && m !== "·"),
    texte,
    pied: pied.toUpperCase(),
    pages: pdf.numPages,
  };
}

const decouper = (s: string): string[] => s.toUpperCase().split(/\s+/).filter(Boolean);
const compter = (mots: string[]): Map<string, number> =>
  mots.reduce((c, m) => c.set(m, (c.get(m) ?? 0) + 1), new Map<string, number>());
const montants = (texte: string): string[] =>
  [...texte.matchAll(/-?\d[\d\s]*,\d{2}\s?€/g)].map((m) => m[0].replace(/\s/g, "")).sort();

/**
 * La liste COMPLÈTE des écarts voulus, en nombre d'occurrences (nouveau − ancien).
 */
function ecartsVoulus(
  type: "devis" | "facture",
  nom: string,
  data: DevisData | FactureData,
): Map<string, number> {
  const ecarts = new Map<string, number>();
  const ajouter = (mots: string, n = 1) => {
    for (const m of decouper(mots)) ecarts.set(m, (ecarts.get(m) ?? 0) + n);
  };
  const client = data.client.raisonSociale;
  if (type === "devis") {
    // Le sous-titre du bandeau porte le numéro du devis.
    ajouter(`Devis N° ${data.numero}`);
    // Un nom très long y est abrégé (il reste entier dans la carte « Pour »).
    ajouter(client, -1);
    ajouter(nomBandeau(client));
  } else {
    // Tête de la facture et de l'avoir : « Votre … » puis « Pour <client> · … N° <numéro> ».
    const nature = (data as FactureData).estAvoir === true ? "Avoir" : "Facture";
    ajouter(`Votre Pour ${nomBandeau(client)} ${nature} N° ${data.numero}`);
    // REFONTE-490 : la carte sans aucune ligne n'est plus rendue.
    if (nom === "particulier-copie") {
      ajouter("Conditions de règlement et mentions légales", -1);
    }
  }
  return ecarts;
}

/** « Total HT », « TVA » et « Total TTC », chacun suivi de SON montant. */
function totauxAttendus(data: DevisData | FactureData): string[] {
  const eur = formatEurosFromCents;
  const formules = (data as DevisData).formules;
  let paires: Array<[string, number]>;
  if (formules !== undefined) {
    paires = formules.formules.flatMap((f): Array<[string, number]> => [
      ["Total HT", f.totalHtCents],
      ["TVA", f.totalTvaCents],
      ["Total TTC", f.totalTtcCents],
    ]);
  } else {
    const t = computeTotauxFacture(
      data.lignes,
      data.regimeTva,
      data.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD,
    );
    const pct = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
    paires = [
      ["Total HT", t.totalHtCents],
      ...t.ventilation.map((v): [string, number] => [
        t.ventilation.length > 1
          ? `TVA ${pct.format(v.tauxPercent)} % (base ${eur(v.baseHtCents)})`
          : `TVA (${pct.format(v.tauxPercent)} %)`,
        v.montantTvaCents,
      ]),
      ["Total TTC", t.totalTtcCents],
    ];
  }
  return paires.map(([l, c]) => `${l}${eur(c)}`.replace(/\s/g, "").toUpperCase());
}

const UNE_PAGE_DEVIS = [
  "1-ligne",
  "3-lignes",
  "adresse-longue",
  "multi-tva-remise",
  "financement",
  "6-chiffres",
  "siret-nda-absents",
  "particulier-franchise",
  "copie",
  "signe",
  "essai",
];
const UNE_PAGE_FACTURE = CAS_FACTURE_481.map(([n]) => n).filter(
  (n) => n !== "12-lignes" && n !== "40-lignes",
);

const FAMILLES = [
  { type: "devis", version: 8, Courant: DevisPdf, cas: CAS_DEVIS_481, unePage: UNE_PAGE_DEVIS },
  {
    type: "facture",
    version: 4,
    Courant: FacturePdf,
    cas: CAS_FACTURE_481,
    unePage: UNE_PAGE_FACTURE,
  },
] as const;

for (const { type, version, Courant, cas, unePage } of FAMILLES) {
  describe(`${type} : nouveau dessin`, () => {
    for (const [nom, data] of cas) {
      it(`${nom} : mêmes mots et montants, au même nombre`, async () => {
        const Ancien = gabaritArchive(type, version) as unknown as React.ComponentType<{
          data: unknown;
        }>;
        const Nouveau = Courant as unknown as React.ComponentType<{ data: unknown }>;
        const avant = await lire(<Ancien data={data} />, ANCIEN);
        const apres = await lire(<Nouveau data={data} />, NOUVEAU);
        const a = compter(avant.mots);
        const b = compter(apres.mots);
        const trouves = new Map<string, number>();
        for (const m of new Set([...a.keys(), ...b.keys()])) {
          const delta = (b.get(m) ?? 0) - (a.get(m) ?? 0);
          if (delta !== 0) trouves.set(m, delta);
        }
        const voulus = [...ecartsVoulus(type, nom, data)].filter(([, n]) => n !== 0);
        expect([...trouves].sort()).toEqual(voulus.sort());
        expect(montants(apres.texte)).toEqual(montants(avant.texte));
        const serre = apres.texte.replace(/\s/g, "");
        for (const paire of totauxAttendus(data)) expect(serre).toContain(paire);
        expect(apres.pied).toContain("NOUS TRANSFORMONS VOTRE ENTREPRISE");
        expect(apres.pied).toMatch(data.identite.nda ? /NDA/ : /DÉCLARATION D'ACTIVITÉ/);
        if ((unePage as readonly string[]).includes(nom)) expect(apres.pages, nom).toBe(1);
      }, 60_000);
    }
  });
}
