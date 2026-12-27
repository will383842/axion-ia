/**
 * Finition des pages d'avis v2027 : titres, longueurs des métadonnées, facettes sous le seuil hors de Google, note
 * agrégée jamais sans être visible, visuel de tête, contrastes du premier écran, blocs repliables utilisables.
 * Données inventées, jamais publiées.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PublicReview } from "@/server/reviews/queries";

const h = vi.hoisted(() => ({ ouvert: true, total: 3, ville: "Saint-Étienne" as string | null }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => h.ouvert }));
vi.mock("@/server/reviews/queries", () => ({
  getPublishedReviews: async () => ({
    total: h.total,
    items: h.total ? [{ cityName: h.ville }] : [],
  }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  redirect: () => undefined,
  usePathname: () => "/",
  useRouter: () => ({}),
  getPathname: () => "/",
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/components/reviews/ReviewQrCta", () => ({ ReviewQrCta: () => <div data-qr /> }));
vi.mock("@/components/forms/ReviewSubmissionForm", () => ({
  ReviewSubmissionForm: () => <form data-formulaire />,
}));

import { OFFRES } from "@/lib/reviews/offres";
import { CLIENT_SECTORS } from "@/content/sectors";
import { CorpsDeposer2027 } from "../deposer/_v2027/CorpsDeposer";
import { CorpsCharte2027 } from "../_v2027/CorpsCharte";
import { CorpsHub2027, type PropsHub } from "../_v2027/CorpsHub";
import { CorpsHubVide2027 } from "../_v2027/CorpsHubVide";
import { etatFacette } from "../_v2027/facette-ouverte";
import * as meta from "../_v2027/meta-2027";
import { enPhrase } from "../phrase";
import { SCENES_FACETTE } from "../_v2027/visuels-facette";
import { VISUELS_TETE } from "../_v2027/visuels-tete";

const AVIS = {
  id: "r1",
  slug: "avis-1",
  rating: 4,
  title: "Titre",
  comment: "Commentaire inventé pour le test.",
  authorFirstName: "Sami",
  authorLastInitial: "M.",
  companyName: null,
  clientSector: null,
  cityName: "Saint-Étienne",
  citySlug: "saint-etienne",
  origine: "spontane",
  entrepriseAffichee: false,
  dateExperience: null,
  publishedAt: new Date("2026-11-02T12:00:00Z"),
  photoUrl: null,
  photoAlt: null,
  replyBody: "Merci.",
  repliedAt: null,
  offre: "audit",
} as unknown as PublicReview;

const hub = (extra: Partial<PropsHub> = {}) =>
  renderToStaticMarkup(
    <CorpsHub2027
      avis={[AVIS]}
      total={1}
      totalPublies={7}
      page={1}
      pages={1}
      agg={null}
      services={[]}
      secteurs={[]}
      villes={[{ key: "saint-etienne", count: 3 }]}
      departements={[]}
      filtres={{}}
      {...extra}
    />,
  );
const AGREGAT = { ratingValue: 4.2, reviewCount: 7, bestRating: 5 } as never;

const PAGES: Record<string, () => string> = {
  hub: () => hub(),
  "hub vide": () => renderToStaticMarkup(<CorpsHubVide2027 />),
  charte: () => renderToStaticMarkup(<CorpsCharte2027 />),
  deposer: () => renderToStaticMarkup(<CorpsDeposer2027 hubOuvert />),
};

const css = (f: string) =>
  readFileSync(resolve(__dirname, `../../../../../public/refonte/pages/${f}.css`), "utf8");

beforeEach(() => {
  h.ouvert = true;
  h.total = 3;
  h.ville = "Saint-Étienne";
});

describe.each(Object.entries(PAGES))("%s", (_nom, rendre) => {
  it("un seul H1 et aucun saut de niveau de titre", () => {
    const niveaux = [...rendre().matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
    expect(niveaux.filter((n) => n === 1)).toHaveLength(1);
    expect(niveaux[0]).toBe(1);
    niveaux.slice(1).forEach((n, i) => expect(n - niveaux[i]!).toBeLessThanOrEqual(1));
  });
  it("un visuel en tête, sur le premier écran clair de la famille", () => {
    const html = rendre();
    const tete = html.slice(html.indexOf('class="avm-hero"'), html.indexOf("</section>"));
    expect(tete).toMatch(/<figure class="avt-scene" aria-hidden="true"><svg /);
    // Sur l'aplat brique, le lien secondaire et les libellés des chiffres étaient illisibles.
    expect(html.replace(/<style[\s\S]*?<\/style>/g, "")).not.toContain("p27-sec--brique");
  });
  it("deux sections de texte qui se suivent n'ont jamais toutes les deux le fond sable", () => {
    const fonds = [...rendre().matchAll(/<section[^>]*class="p27-sec([^"]*)"/g)].map((m) => m[1]);
    fonds.slice(1).forEach((f, i) => expect(f === " p27-sec--sable" && fonds[i] === f).toBe(false));
  });
});

describe("hub : chiffres vrais et balisage visible", () => {
  it("le nombre annoncé en tête est celui des avis publiés, même avec un filtre", () => {
    const html = hub({ total: 0, avis: [], filtres: { note: "5" } });
    expect(html).toContain("<b>7</b><span>avis publiés à ce jour</span>");
    expect(html).toContain("Aucun avis ne correspond à ces critères.");
  });
  it("AggregateRating et note moyenne visible vont toujours ensemble", () => {
    expect(hub()).not.toMatch(/AggregateRating|note moyenne de ces avis/);
    const html = hub({ agg: AGREGAT });
    expect(html).toContain("AggregateRating");
    expect(html).toContain("<b>4,2/5</b><span>note moyenne de ces avis</span>");
  });
  it("les filtres restent ouverts quand l'un d'eux est actif, et se réinitialisent sans redirection", () => {
    expect(hub()).toContain('<details class="av-filtres">');
    const html = hub({ filtres: { note: "5" } });
    expect(html).toContain('<details class="av-filtres" open="">');
    expect(html).not.toContain('href="/avis"');
  });
  it("la ville garde ses accents", () => {
    expect(hub()).toContain("Saint-Étienne <span>3</span>");
  });
});

describe("pages sans avis : ni avis, ni note, ni question balisée absente de l'écran", () => {
  it.each(["hub vide", "charte", "deposer"])("%s", (nom) => {
    expect(PAGES[nom]!()).not.toMatch(/AggregateRating|"@type":"Review"|FAQPage|ratingValue/);
  });
  it("les étoiles dessinées en tête sont vides", () => {
    for (const v of Object.values(VISUELS_TETE))
      expect(renderToStaticMarkup(<>{v}</>)).not.toMatch(/class="avt-brique"[^>]*d="M12 2\.6/);
    expect(renderToStaticMarkup(<>{SCENES_FACETTE.service}</>)).not.toMatch(
      /class="avq-f-brique" transform/,
    );
  });
});

describe("métadonnées", () => {
  const titre = (m: { title?: unknown }) => {
    const t = m.title as string | { absolute: string };
    // Un titre sans marque recevrait le suffixe du gabarit racine.
    return typeof t === "string" ? `${t} · Axion-IA.com` : t.absolute;
  };
  const conforme = (m: { title?: unknown; description?: string | null | undefined }) => {
    expect(titre(m).length, titre(m)).toBeLessThanOrEqual(60);
    expect(titre(m).match(/Axion-IA\.com/g), titre(m)).toHaveLength(1);
    expect(m.description!.length, m.description!).toBeLessThanOrEqual(150);
  };
  it("textes fixes : 60 et 150 signes au plus", () => {
    for (const t of [meta.TITRE_HUB, meta.TITRE_CHARTE, meta.TITRE_DEPOSER])
      expect(t.length, t).toBeLessThanOrEqual(60);
    for (const d of [meta.DESCRIPTION_HUB, meta.DESCRIPTION_CHARTE, meta.DESCRIPTION_DEPOSER])
      expect(d.length, d).toBeLessThanOrEqual(150);
  });
  it("fiche : titre et commentaire longs coupés au mot, canonique de l'avis", async () => {
    const m = await meta.metaFiche2027({
      ...AVIS,
      title: "Un titre bien plus long que la place disponible dans un résultat de recherche",
      comment: "Une phrase inventée pour le test. ".repeat(12),
    });
    conforme(m);
    expect(titre(m)).toMatch(/\p{L}… · Axion-IA\.com$/u);
    expect(m.alternates?.canonical).toBe("/fr/avis/avis-1");
    conforme(await meta.metaFiche2027({ ...AVIS, title: null }));
  });

  type Page = { generateMetadata: (p: never) => Promise<import("next").Metadata> };
  const facettes: ReadonlyArray<[string, () => Promise<unknown>, Record<string, string>]> = [
    ["ville", () => import("../ville/[ville]/page"), { ville: "saint-etienne" }],
    ["departement", () => import("../departement/[code]/page"), { code: "42" }],
    ...CLIENT_SECTORS.map(
      (s) =>
        [`secteur`, () => import("../secteur/[secteur]/page"), { secteur: s.slug }] as [
          string,
          () => Promise<unknown>,
          Record<string, string>,
        ],
    ),
    ...OFFRES.map(
      (o) =>
        [
          `service`,
          () => import("../service/[service]/page"),
          { service: o.value.replace(/_/g, "-") },
        ] as [string, () => Promise<unknown>, Record<string, string>],
    ),
  ];
  const lire = async (charger: () => Promise<unknown>, params: Record<string, string>) =>
    ((await charger()) as Page).generateMetadata({
      params: Promise.resolve({ locale: "fr", ...params }),
    } as never);

  it.each(facettes)("facette %s : longueurs, canonique, noindex sous le seuil", async (g, c, p) => {
    const m = await lire(c, p);
    if (!m.title) return expect(g).toBe("service"); // ancien alias d'offre : aucune page
    conforme(m);
    expect(m.robots).toMatchObject({ index: true });
    expect(m.alternates?.canonical).toBe(`/fr/avis/${g}/${Object.values(p)[0]}`);
    h.total = 2;
    expect((await lire(c, p)).robots).toMatchObject({ index: false });
    h.total = 3;
    h.ouvert = false;
    expect((await lire(c, p)).robots).toMatchObject({ index: false });
  });
  it("facette ville : le nom accentué vient de l'avis", async () => {
    const m = await lire(() => import("../ville/[ville]/page"), { ville: "saint-etienne" });
    expect(titre(m)).toBe("Avis clients à Saint-Étienne · Axion-IA.com");
    expect(await etatFacette({ citySlug: "x" })).toEqual({ ouverte: true, ville: "Saint-Étienne" });
  });
});

describe("libellés au milieu d'une phrase", () => {
  it("les sigles gardent leurs majuscules (« l'IA », « BTP »)", () => {
    expect(enPhrase("BTP & immobilier")).toBe("BTP & immobilier");
    expect(enPhrase("Transformation de l'entreprise grâce à l'IA")).toBe(
      "transformation de l'entreprise grâce à l'IA",
    );
    const fiche = readFileSync(resolve(__dirname, "../[slug]/page.tsx"), "utf8");
    expect(fiche).not.toMatch(/libelle\.toLowerCase|abel\.toLowerCase|\)\.toLowerCase/);
  });
});

describe("feuilles de style", () => {
  it("la réponse repliée passe au-dessus du lien qui couvre la carte (sinon elle ne s'ouvre pas)", () => {
    expect(css("avis")).toMatch(/\.p27 \.av-rep \{[^}]*z-index: 1;/);
    expect(css("avis-famille")).toMatch(/\.p27 \.avm-rep \{[^}]*z-index: 1;/);
  });
  it("rubriques de la charte : non cliquables seulement si le navigateur les ouvre en CSS", () => {
    const f = css("avis");
    expect(f.indexOf("@supports selector(::details-content)")).toBeGreaterThan(-1);
    expect(f.indexOf("pointer-events: none")).toBeGreaterThan(
      f.indexOf("@supports selector(::details-content)"),
    );
  });
  it("cases à cocher : ligne d'au moins 44 px sur les trois formulaires", () => {
    for (const [f, c] of [
      ["avis", "av-formulaire"],
      ["avis-jeton", "avj-form"],
    ] as const)
      expect(css(f)).toMatch(
        new RegExp(`\\.${c} label:has\\(> input\\[type="checkbox"\\]\\) \\{[^}]*min-height: 44px`),
      );
  });
  it("pages à jeton : contour des champs à 3:1, étoiles brique, rubriques en Manrope", () => {
    const f = css("avis-jeton");
    expect(f).toMatch(/\.avj-form\s+:is\([^{]*\{\s*border: 2px solid var\(--color-border-field\)/);
    expect(f).toContain("-webkit-text-stroke: 1.5px var(--color-terracotta)");
    expect(f).toMatch(/\.avj-form legend \{\s*font-family: var\(--font-sans\)/);
  });
  it("aucune couleur écrite en dur dans les composants ni dans les pages à jeton", () => {
    const racine = resolve(__dirname, "../_v2027");
    const fichiers = [
      ...readdirSync(racine)
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => resolve(racine, f)),
      resolve(racine, "../deposer/_v2027/CorpsDeposer.tsx"),
      resolve(racine, "../donner/[id]/[jeton]/page.tsx"),
      resolve(racine, "../collaborateur/[id]/[jeton]/page.tsx"),
    ];
    for (const f of fichiers)
      expect(readFileSync(f, "utf8"), f).not.toMatch(
        /#[0-9a-fA-F]{6}\b|rgba?\(|\b(?:text|bg|border)-(?:red|blue|green|gray|amber|yellow)-\d/,
      );
  });
});
