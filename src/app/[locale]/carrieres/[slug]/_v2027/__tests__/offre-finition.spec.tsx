/**
 * Finition de la fiche d'offre et de la page « Postuler » v2027 : titre ≤ 60 avec une seule marque, description ≤ 150,
 * dates lisibles, date de fin visible quand elle est dans les données, JobPosting seulement avec un texte affiché,
 * page « Postuler » en noindex, cibles et tailles de texte du formulaire.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { JobOffer } from "../../../../../../../prisma/generated/client";

vi.mock("@/components/reviews/BlocAvisCollaborateurs", () => ({
  BlocAvisCollaborateurs: () => null,
}));

import { JOURNEE_IA, PRESTATIONS } from "@/components/nav/v2027/nav-registre";
import { CorpsOffre2027, type DonneesOffre2027 } from "../Corps";
import { corpsAffiche, dateAnnonce, descriptionOffre, titreOngletOffre } from "../../textes-offre";

const RACINE = resolve(__dirname, "../../../../../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const PAGE = lire("src/app/[locale]/carrieres/[slug]/page.tsx");
const POSTULER = lire("src/app/[locale]/carrieres/[slug]/postuler/page.tsx");

describe("titre d'onglet", () => {
  it("laisse intact un titre saisi qui respecte déjà la règle", () => {
    const t = "Consultant / Ingénieur IA — implémentation | Axion-IA.com";
    expect(titreOngletOffre(t)).toBe(t);
  });

  it("ajoute la marque si elle tient, la retire sinon, et ne la répète jamais", () => {
    expect(titreOngletOffre("Community Manager")).toBe("Community Manager · Axion-IA.com");
    for (const t of [
      "Créateur de contenu court-format (Reels, Shorts) | Axion-IA.com",
      "Office Manager - le pilier d'Axion-IA.com | Axion-IA.com",
      "Postuler · Consultant / Ingénieur IA — implémentation & développement",
      "Producteur de podcast (F/H) — lance le podcast d'Axion-IA de A à Z dès maintenant",
      "x".repeat(90),
    ]) {
      const r = titreOngletOffre(t);
      expect(r.length, r).toBeLessThanOrEqual(60);
      expect(r.split("Axion-IA").length - 1, r).toBeLessThanOrEqual(1);
      expect(r, r).not.toMatch(/Axion-IA(?!\.com)/);
      expect(r, r).not.toMatch(/[—|·&-]…?$/);
    }
  });
});

describe("description", () => {
  it("150 signes au plus : dernière phrase entière, sinon dernier mot", () => {
    const phrase = "Vous concevez et installez des solutions sur les outils de nos clients. ";
    expect(descriptionOffre(phrase.repeat(3))).toBe(phrase.repeat(2).trim());
    const sansPoint = descriptionOffre(`Oui. ${"mot ".repeat(60)}`);
    expect(sansPoint.length).toBeLessThanOrEqual(150);
    expect(sansPoint.endsWith("mot…")).toBe(true);
    expect(descriptionOffre("Courte.")).toBe("Courte.");
  });
});

describe("dates et données structurées", () => {
  it("dates en toutes lettres, « 1er » compris ; plus aucune date au format machine sur la page", () => {
    expect(dateAnnonce(new Date("2027-02-01T00:00:00Z"), true)).toBe("1er février 2027");
    expect(dateAnnonce(new Date("2027-02-11T00:00:00Z"), true)).toBe("11 février 2027");
    expect(PAGE).not.toContain("toISOString().slice(0, 10)");
  });

  it("la date de fin balisée (validThrough) est aussi affichée, par la même fonction", () => {
    expect(PAGE).toMatch(/dateFinAffichee\(offer\.validThrough, maintenant\)/);
    expect(PAGE).toMatch(/const mentionFin = !isClosed/);
    expect(PAGE).toMatch(/buildJobPostingJsonLd\(offer, loc, \{[\s\S]{0,200}maintenant/);
    expect(PAGE.match(/\$\{mentionFin\}/g)).toHaveLength(2);
  });

  it("JobPosting seulement si l'annonce affiche un texte", () => {
    expect(corpsAffiche("<p></p>")).toBe(false);
    expect(corpsAffiche("<p>&nbsp;</p>")).toBe(false);
    expect(corpsAffiche("<p>Vos missions</p>")).toBe(true);
    expect(PAGE).toMatch(/corpsAffiche\(bodyHtml\)\s*\?\s*buildJobPostingJsonLd/);
  });
});

describe("page « Postuler »", () => {
  it("reste en noindex, avec un titre borné et absolu", () => {
    expect(POSTULER).toMatch(
      /title: \{ absolute: titreOnglet \},\s*robots: \{ index: false, follow: true \}/,
    );
  });

  it("repères visibles sans défilement, cases de 44 px, mentions de 14 px", () => {
    const css = lire("public/refonte/pages/carriere-postuler.css");
    // Le passage à la ligne vient de la feuille commune du formulaire.
    expect(lire("public/refonte/pages/candidature-formulaire.css")).toMatch(
      /\.p27 \.cfo-reperes \{\s*display: flex;\s*flex-wrap: wrap;/,
    );
    expect(css).toMatch(/label:has\(> input\[type="checkbox"\]\) \{\s*min-height: 44px;/);
    expect(css).toMatch(/\.text-xs \{\s*font-size: 0\.875rem;/);
  });
});

describe("rendu de la fiche", () => {
  const offre = { id: "o1", slug: "consultant-ia", category: "ia_ml" } as unknown as JobOffer;
  const d: DonneesOffre2027 = {
    offre,
    titre: "Consultant IA : terrain",
    resume: "Vous installez des solutions.",
    corpsHtml: "<h2>Missions</h2><p>Texte</p>",
    faits: [
      { label: "Contrat", value: "CDI · F/H" },
      { label: "Zone", value: "France entière · 40 villes" },
    ],
    etat: "Vivier de candidatures",
    lieu: "France entière · basé à Lyon",
    paysEligibles: [],
    mentionDate: "Annonce publiée le 1er février 2027",
    phraseVivier: null,
    mentionReguliere: null,
    cloturee: false,
    pourvue: false,
    lienPostuler: "/carrieres/consultant-ia/postuler",
    avantages: [],
    villes: [],
    etapes: null,
    titreEtapes: "",
    faq: [{ question: "Comment postuler ?", answer: "En ligne." }],
    suggerees: [],
    encadreIndependant: null,
    jsonLd: [],
  };

  it("des h3 sans h2 au-dessus passent en h2 dessiné comme un h3 ; les suivants ne bougent pas", async () => {
    const corpsHtml = "<h3>Vos missions</h3><p>A</p><h2>Les conditions</h2><h3>Le lieu</h3>";
    const html = renderToStaticMarkup(await CorpsOffre2027({ d: { ...d, corpsHtml } }));
    const article = /<article class="cof-corps">([\s\S]*?)<\/article>/.exec(html)![1];
    expect(article).toBe(
      '<h2 class="cof-h3">Vos missions</h2><p>A</p><h2>Les conditions</h2><h3>Le lieu</h3>',
    );
  });

  it("un seul H1, aucun « · », « : » ou « ? » qui puisse commencer une ligne", async () => {
    const html = renderToStaticMarkup(await CorpsOffre2027({ d }));
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain("Consultant IA\u00a0: terrain");
    expect(html).toContain("France entière\u00a0· 40 villes");
    expect(html).toContain("CDI\u00a0· F/H");
    expect(html).toContain("Comment postuler\u202f?");
    expect(html).toContain("<span>Vivier de candidatures</span>");
  });

  it("« Nos expertises IA » : les cinq offres du menu, dans l'ordre, sans coaching ni sites web", async () => {
    const html = renderToStaticMarkup(await CorpsOffre2027({ d }));
    const bloc = html.match(/Nos expertises IA<\/h2><ul[\s\S]*?<\/ul>/)?.[0] ?? "";
    const liens = [...bloc.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)/g)].map((x) => [
      x[2],
      x[1],
    ]);
    expect(liens.map(([nom]) => nom)).toEqual([
      "La Journée IA",
      "Audit IA",
      "Formations IA",
      "Automatisations",
      "Mise en place de l’IA",
    ]);
    expect(liens).toEqual([JOURNEE_IA, ...PRESTATIONS].map((l) => [l.fr, `/fr${l.href}`]));
  });
});
