/** La trame « envie » (plan envie-2027, § 8), sur le rendu des 105 pages : boutons, barre, commissions jamais additionnées. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";

import { LIBELLE_BOUTON } from "../blocs/Appel";
import { chiffresPages } from "../chiffres";
import { PageApporteurs } from "../gabarits/Page";
import { ligneParrainage } from "../formules";
import { entreeParSlug } from "../registre";
import { pageSchema } from "../types";
import { contenusPresents } from "./essais";

const c = chiffresPages(true);
const rendus = new Map<string, string>();

beforeAll(async () => {
  for (const e of contenusPresents()) {
    const html = renderToStaticMarkup(
      await PageApporteurs({
        page: pageSchema.parse(e.brut),
        entree: entreeParSlug(e.slug)!,
        chiffres: c,
      }),
    )
      .replace(/<(style|script)[\s\S]*?<\/\1>/g, "")
      .replace(/&nbsp;|\u00a0|\u202f/g, " ");
    rendus.set(e.slug, html);
  }
}, 60_000);

const liens = (html: string) =>
  [
    ...html.matchAll(/<a [^>]*href="\/fr\/appel\/apporteur\?depuis=([^"]*)"[^>]*>([\s\S]*?)<\/a>/g),
  ].map((m) => ({ depuis: m[1]!, libelle: m[2]!.replace(/<[^>]*>/g, "").trim() }));

describe("trame des 105 pages", () => {
  it("toutes rendues", () => {
    expect(rendus.size).toBe(105);
  });

  it("5 rendez-vous au moins, même libellé, provenances distinctes et conformes", () => {
    for (const [slug, html] of rendus) {
      const l = liens(html);
      expect(l.length, slug).toBeGreaterThanOrEqual(5);
      expect(new Set(l.map((x) => x.libelle)), slug).toEqual(new Set([LIBELLE_BOUTON]));
      expect(new Set(l.map((x) => x.depuis)).size, slug).toBe(l.length);
      for (const x of l) expect(x.depuis, slug).toMatch(/^[a-z0-9][a-z0-9-]{0,59}$/);
      expect(l[0]!.depuis, slug).toBe(entreeParSlug(slug)!.depuis);
    }
  });

  it("la barre du téléphone ferme le corps, avant l'appel final", () => {
    for (const [slug, html] of rendus) {
      expect(html.indexOf('class="aa-corps"'), slug).toBeGreaterThan(html.indexOf("aa-montage"));
      expect(html.indexOf('class="aa-fixe"'), slug).toBeLessThan(html.indexOf("data-appel-final"));
    }
  });

  it("aucun « + » près d'un montant ou d'un taux", () => {
    for (const [slug, html] of rendus) {
      const texte = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
      expect(texte, slug).not.toMatch(/\+.{0,12}[€%]|[€%].{0,12}\+/);
    }
  });

  it("parrainage : une fois au plus, jamais dans le haut", () => {
    const ligne = ligneParrainage().replace(/\u00a0/g, " ");
    for (const [slug, html] of rendus) {
      expect(html.split(ligne).length - 1, slug).toBe(1);
      expect(html.indexOf(ligne), slug).toBeGreaterThan(html.indexOf("aa-corps"));
    }
  });
});
