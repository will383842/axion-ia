/** Les flyers de métier : un choix vérifié par le type, des images présentes, une accroche propre à chaque page. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PremierClient } from "../blocs/PremierClient";
import { FLYERS, FLYERS_METIER } from "../formules";
import { CLES_FLYERS_METIER, pageSchema } from "../types";
import { RACINE, contenusPresents } from "./essais";

const pages = contenusPresents().map((e) => pageSchema.parse(e.brut));
const avec = pages.filter((p) => p.flyersMetier);
const rendu = (slug: string) =>
  renderToStaticMarkup(<PremierClient page={pages.find((p) => p.slug === slug)!} depuis="essai" />);
const images = (html: string) => html.match(/<img /g) ?? [];

describe("flyers de métier", () => {
  it("chaque image existe et porte son propre texte alternatif", () => {
    for (const cle of CLES_FLYERS_METIER) {
      const chemin = `public/images/apporteurs/guide-flyers/${FLYERS_METIER[cle].fichier}.webp`;
      expect(existsSync(join(RACINE, chemin)), chemin).toBe(true);
    }
    const alts = [...FLYERS, ...Object.values(FLYERS_METIER)].map((f) => f.alt);
    expect(new Set(alts).size).toBe(alts.length);
  });

  it("une minorité de pages en reçoit, chacune avec une accroche unique de 12 à 28 mots", () => {
    expect(avec.length).toBeGreaterThan(0);
    expect(avec.length).toBeLessThan(pages.length / 4);
    const accroches = avec.map((p) => p.flyersMetier!.accroche);
    expect(new Set(accroches).size).toBe(accroches.length);
    for (const a of accroches) {
      const n = a.split(/\s+/).length;
      expect(n, a).toBeGreaterThanOrEqual(12);
      expect(n, a).toBeLessThanOrEqual(28);
    }
  });

  it("le type refuse une clé inconnue, un doublon, trois flyers et une accroche vide", () => {
    const base = avec[0]!;
    for (const flyersMetier of [
      { choix: ["inconnu"], accroche: "x" },
      { choix: ["audit", "audit"], accroche: "x" },
      { choix: ["audit", "loi-ia", "dirigeants"], accroche: "x" },
      { choix: [], accroche: "x" },
      { choix: ["audit"], accroche: " " },
    ]) {
      expect(pageSchema.safeParse({ ...base, flyersMetier }).success).toBe(false);
    }
  });

  it("affiche les flyers choisis après les quatre communs, et rien sans choix", () => {
    const html = rendu("consultant-apporteur-d-affaires");
    expect(images(html)).toHaveLength(FLYERS.length + 1);
    expect(html.indexOf("/audit.webp")).toBeGreaterThan(html.indexOf("/toutes-nos-offres.webp"));
    const sans = rendu("retraite-apporteur-d-affaires");
    expect(images(sans)).toHaveLength(FLYERS.length);
    expect(sans).not.toContain("aa-flyers-m");
  });
});
