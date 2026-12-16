import { describe, expect, it } from "vitest";

import { analyserHtml, verdictPublication } from "../analyse";
import { annonceAttendue, filAttendu } from "../attendus";

const H = "https://axion-ia.com";
const URL1 = `${H}/fr/blog/mon-article`;
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const fil = (n: number, dernier = URL1) => ({
  "@type": "BreadcrumbList",
  itemListElement: Array.from({ length: n }, (_, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: `N${i + 1}`,
    item: i === n - 1 ? dernier : `${H}/fr/etape-${i + 1}`,
  })),
});
const page = (...blocs: string[]) =>
  `<html><head><link rel="canonical" href="${URL1}">${blocs.join("")}</head></html>`;
const defauts = (html: string, extra: Record<string, unknown> = {}) =>
  verdictPublication({
    statut: 200,
    url: URL1,
    dansPlan: true,
    filAttendu: true,
    analyse: analyserHtml(html, null),
    ...extra,
  });

describe("fil d'Ariane (garde permanente)", () => {
  it("0 fil → fil_absent", () => {
    expect(defauts(page(ld({ "@type": "Article" })))).toEqual(["fil_absent"]);
  });
  it("1 fil correct → aucun défaut (aussi dans un @graph)", () => {
    expect(defauts(page(ld(fil(3))))).toEqual([]);
    expect(defauts(page(ld({ "@context": "https://schema.org", "@graph": [fil(2)] })))).toEqual([]);
  });
  it("2 fils → fil_double", () => {
    expect(defauts(page(ld(fil(3)), ld(fil(2))))).toEqual(["fil_double"]);
  });
  it("positions non continues → fil_positions", () => {
    const f = fil(3);
    (f.itemListElement[2] as { position: number }).position = 5;
    expect(defauts(page(ld(f)))).toEqual(["fil_positions"]);
  });
  it("dernier élément ≠ canonique → fil_dernier_faux", () => {
    expect(defauts(page(ld(fil(3, `${H}/fr/blog/autre`))))).toEqual(["fil_dernier_faux"]);
  });
  it("dernier élément en objet {@id} accepté", () => {
    const f = fil(2);
    (f.itemListElement[1] as { item: unknown }).item = { "@id": URL1 };
    expect(defauts(page(ld(f)))).toEqual([]);
  });
  it("fil non attendu (accueil, épingle) : 0 toléré, 2 jamais", () => {
    expect(defauts(page(ld({ "@type": "WebSite" })), { filAttendu: false })).toEqual([]);
    expect(defauts(page(ld(fil(2)), ld(fil(2))), { filAttendu: false })).toEqual(["fil_double"]);
  });
  it("page noindex : fil non exigé", () => {
    const html = `<html><head><meta name="robots" content="noindex"><link rel="canonical" href="${URL1}">${ld({ "@type": "Article" })}</head></html>`;
    expect(defauts(html, { dansPlan: false })).toEqual([]);
  });
  it("sans consigne filAttendu : comportement V5-1 inchangé", () => {
    expect(
      verdictPublication({
        statut: 200,
        url: URL1,
        dansPlan: true,
        analyse: analyserHtml(page(ld({ "@type": "Article" })), null),
      }),
    ).toEqual([]);
  });
});

describe("annonce (JobPosting) si et seulement si ouverte", () => {
  const OFFRE = `${H}/fr/carrieres/poste-x`;
  const html = (...b: string[]) =>
    `<html><head><link rel="canonical" href="${OFFRE}">${b.join("")}</head></html>`;
  const v = (h: string, attendue: boolean) =>
    verdictPublication({
      statut: 200,
      url: OFFRE,
      dansPlan: true,
      annonceAttendue: attendue,
      analyse: analyserHtml(h, null),
    });
  it("vivier balisé → annonce_balisee_a_tort", () => {
    expect(v(html(ld({ "@type": "JobPosting" })), false)).toEqual(["annonce_balisee_a_tort"]);
  });
  it("offre ouverte sans JobPosting → annonce_absente", () => {
    expect(v(html(ld({ "@type": "WebPage" })), true)).toEqual(["annonce_absente"]);
  });
  it("cas justes", () => {
    expect(v(html(ld({ "@type": "JobPosting" })), true)).toEqual([]);
    expect(v(html(ld({ "@type": "WebPage" })), false)).toEqual([]);
  });
  it("JobPosting dans un @graph ou un @type tableau est vu", () => {
    expect(v(html(ld({ "@graph": [{ "@type": ["Thing", "JobPosting"] }] })), false)).toEqual([
      "annonce_balisee_a_tort",
    ]);
  });
});

describe("attendus par adresse (pur)", () => {
  it("annonceAttendue : null hors offres ; devenir-commercial-ia toujours ; slug ouvert : true, vivier : aucun attendu", () => {
    expect(annonceAttendue("/fr/blog/x", new Set())).toBeNull();
    expect(annonceAttendue("/fr/carrieres", new Set())).toBeNull();
    expect(annonceAttendue("/fr/devenir-commercial-ia", new Set())).toBe(true);
    // N0b : un vivier porte aussi un JobPosting ; le chemin seul ne tranche pas → aucun attendu.
    expect(annonceAttendue("/fr/carrieres/a", new Set())).toBeNull();
    expect(annonceAttendue("/fr/carrieres/a", new Set(["a"]))).toBe(true);
  });
  it("filAttendu : tous les contenus publiés ; pas l'épingle", () => {
    for (const t of ["article", "actualite", "connaissance", "guide", "equipe", "video"] as const)
      expect(filAttendu(t)).toBe(true);
    expect(filAttendu("epingle")).toBe(false);
  });
});
