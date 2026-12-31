/**
 * REFONTE-509 — textes servis des comparatifs, de la FAQ et de `transversal.ts`, dans les deux langues :
 * aucun montant en euros (hors La Journée IA), aucun « ROI mesurable », aucun « quick-win », et jamais de
 * « sans frais » sans sa condition des 15 jours ouvrés (CGV art. 46.3).
 *
 * Le parcours est récursif : il prend TOUS les champs texte (`facts`, `figure`, `chiffres`, `legende`,
 * tableaux, métadonnées, JSON-LD), sans liste à tenir à jour.
 */
import { describe, expect, it } from "vitest";
import * as transversal from "@/content/transversal";
import { COMPARISONS, getComparison } from "@/content/comparaisons";
import {
  BREF_HUB_2027,
  DESCRIPTION_HUB_2027,
  FAQ_HUB_2027,
  FICHES_2027,
  REGLES_2027,
  TITRE_HUB_2027,
} from "@/app/[locale]/comparaisons/_v2027/contenu-2027";
import { metaFiche2027 } from "@/app/[locale]/comparaisons/[slug]/_v2027/meta-2027";
import { jsonLdFiche2027 } from "@/app/[locale]/comparaisons/[slug]/_v2027/jsonld-2027";
import { QUESTIONS_FAQ, THEMES_FAQ } from "@/app/[locale]/faq/_v2027/contenu-faq-2027";

type Langue = "fr" | "en";
interface Texte {
  chemin: string;
  texte: string;
}

/** Tous les textes d'une valeur, rangés par langue (clé `en`, `…En` = anglais ; le reste = français). */
function textes(valeur: unknown, chemin: string, langue: Langue, sortie: Record<Langue, Texte[]>) {
  if (typeof valeur === "string") {
    sortie[langue].push({ chemin, texte: valeur });
  } else if (Array.isArray(valeur)) {
    valeur.forEach((v, i) => textes(v, `${chemin}[${i}]`, langue, sortie));
  } else if (valeur && typeof valeur === "object") {
    for (const [cle, v] of Object.entries(valeur)) {
      const l: Langue = cle === "en" || /[a-z]En$/.test(cle) ? "en" : cle === "fr" ? "fr" : langue;
      textes(v, `${chemin}.${cle}`, l, sortie);
    }
  }
}

async function tous(): Promise<Record<Langue, Texte[]>> {
  const sortie: Record<Langue, Texte[]> = { fr: [], en: [] };
  textes(
    COMPARISONS.map((c) => getComparison(c.slug)),
    "comparaisons",
    "fr",
    sortie,
  );
  textes(
    { TITRE_HUB_2027, DESCRIPTION_HUB_2027, BREF_HUB_2027, REGLES_2027, FAQ_HUB_2027, FICHES_2027 },
    "comparaisons-2027",
    "fr",
    sortie,
  );
  for (const c of COMPARISONS) {
    textes(await metaFiche2027(c.slug), `meta(${c.slug})`, "fr", sortie);
    textes(jsonLdFiche2027(c.slug), `jsonld(${c.slug})`, "fr", sortie);
  }
  textes({ QUESTIONS_FAQ, THEMES_FAQ }, "faq-2027", "fr", sortie);
  textes({ ...transversal }, "transversal", "fr", sortie);
  return sortie;
}

/** Un montant : « 5-50 k€ », « 20 €/user », « €3-5k », « 300 euros ». */
const MONTANT = /\d[\d\s.,-]*\s?[kKM]?\s?€|€\s?\d|\bk€|\d\s?k?\s?euros?\b/;

const REGLES: Record<Langue, { nom: string; fautif: (t: string) => boolean }[]> = {
  fr: [
    { nom: "montant en euros", fautif: (t) => MONTANT.test(t) },
    { nom: "ROI mesurable", fautif: (t) => /ROI mesurable/i.test(t) },
    { nom: "quick-win", fautif: (t) => /quick[- ]?wins?/i.test(t) },
    {
      nom: "« sans frais » sans les 15 jours ouvrés",
      fautif: (t) => /sans frais/i.test(t) && !/15 jours ouvrés/i.test(t),
    },
  ],
  en: [
    { nom: "amount in euros", fautif: (t) => MONTANT.test(t) },
    { nom: "measurable ROI", fautif: (t) => /measurable ROI/i.test(t) },
    { nom: "quick-win", fautif: (t) => /quick[- ]?wins?/i.test(t) },
    {
      nom: "“no charge” without the 15 working days",
      fautif: (t) => /(at no charge|free of charge)/i.test(t) && !/15 working days/i.test(t),
    },
  ],
};

describe("REFONTE-509 : montants, report et quick-wins", async () => {
  const lus = await tous();

  it.each(["fr", "en"] as const)("%s : aucun texte servi ne porte une des fautes", (langue) => {
    expect(lus[langue].length).toBeGreaterThan(100);
    const fautes = lus[langue].flatMap(({ chemin, texte }) =>
      REGLES[langue]
        .filter((r) => r.fautif(texte))
        .map((r) => `${r.nom} — ${chemin} — ${texte.slice(0, 160)}`),
    );
    expect(fautes).toEqual([]);
  });
});
