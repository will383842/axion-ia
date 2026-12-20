/**
 * Page d'un collaborateur claire, sur PC et sur téléphone : logo calque, bouton unique, barre collante,
 * contacts d'Axion-IA.com masqués, une seule pastille, ruban sans article. Rendu serveur.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CAMILLE_V2, type FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { CTA_MASQUES_PAGE_APPORTEUR } from "@/lib/equipe/cta-masques";
import { ProfilCollaborateur } from "../ProfilCollaborateur";
import { CSS_FICHE_V4_AJOUTS } from "../fiche-v4-ajouts-css";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, unoptimized: _u, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
vi.mock("@/components/reviews/BlocAvis", () => ({
  BlocAvis: ({ chapeau }: { chapeau?: string }) => <p data-testid="avis">{chapeau}</p>,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? `/fr${href}` : JSON.stringify(href)} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const D = new Date("2026-11-20T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);

function membre(f: FicheV2Fixture, sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: `${f.prenom.toLowerCase()}-${f.ville.toLowerCase()}`,
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "x",
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

function rendre(
  options: { logoPhoto?: boolean; contactPage?: boolean; fondateur?: boolean } = {},
): { doc: Document; html: string } {
  const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2), {
    arriveeLe: new Date("2026-12-14T10:00:00Z"),
  });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  const html = renderToStaticMarkup(
    <ProfilCollaborateur
      fiche={options.fondateur ? { ...publique, estDirigeantPrincipal: true } : publique}
      contenu={contenu}
      logoPhoto={options.logoPhoto ?? false}
      contactPage={options.contactPage ?? false}
    />,
  );
  return { doc: new DOMParser().parseFromString(`<body>${html}</body>`, "text/html"), html };
}

describe("logo rectangulaire sur la photo (calque HTML)", () => {
  it("allumé : une image décorative du logo rectangulaire, jamais le logo rond", () => {
    const { doc, html } = rendre({ logoPhoto: true });
    const logo = doc.querySelector(".arche .logo-photo");
    expect(logo?.getAttribute("src")).toContain("logo-axion-ia-rectangle-sombre");
    expect(logo?.getAttribute("alt")).toBe("");
    expect(logo?.getAttribute("aria-hidden")).toBe("true");
    expect(html).not.toContain("logo-axion-ia.png");
  });
  it("éteint : aucun logo", () => {
    expect(rendre({ logoPhoto: false }).doc.querySelector(".logo-photo")).toBeNull();
  });
  it("page du fondateur : aucun logo", () => {
    expect(
      rendre({ logoPhoto: true, fondateur: true }).doc.querySelector(".logo-photo"),
    ).toBeNull();
  });
  it("la feuille pose le logo en entier sur le cadre, sans rognage", () => {
    expect(CSS_FICHE_V4_AJOUTS).toContain(
      ".fv4 .logo-photo{position:absolute;z-index:2;right:6%;bottom:6%;width:36%;max-width:132px;height:auto;pointer-events:none}",
    );
  });
});

describe("un seul bouton, qui ne mène jamais à une 404", () => {
  it("page de contact allumée : la page de la personne", () => {
    const { doc } = rendre({ contactPage: true });
    const hrefs = Array.from(doc.querySelectorAll('a[href*="camille-lyon"]')).map((a) =>
      a.getAttribute("href"),
    );
    expect(hrefs).toContain("/fr/equipe/camille-lyon/contact");
  });
  it("page de contact éteinte : le formulaire du site, rattaché à la page de la personne", () => {
    const { doc } = rendre({ contactPage: false });
    const boutons = Array.from(doc.querySelectorAll("a")).filter((a) =>
      /^Écrire à Camille$/.test(a.textContent?.trim() ?? ""),
    );
    expect(boutons.length).toBeGreaterThanOrEqual(3);
    for (const b of boutons) {
      expect(b.getAttribute("href")).toBe("/fr/contact?depuis=equipe-camille-lyon");
    }
  });
});

describe("téléphone : bouton dans le flux, barre collante après le héros", () => {
  it("le bouton du héros n'est plus fixé ; la barre « Écrire à Camille » est dans la page", () => {
    const { doc } = rendre({ contactPage: true });
    expect(CSS_FICHE_V4_AJOUTS).not.toContain(".fv4 .hero .actions{position:fixed");
    expect(CSS_FICHE_V4_AJOUTS).not.toContain("padding-bottom:calc(88px");
    const barre = doc.querySelector('nav.barre-fiche[aria-label="Écrire à Camille"]');
    expect(barre?.querySelectorAll("a")).toHaveLength(1);
    expect(barre?.querySelector("a")?.getAttribute("href")).toBe("/fr/equipe/camille-lyon/contact");
    expect(doc.querySelector('nav[aria-label="Contacter Axion-IA.com"]')).toBeNull();
  });
  it("la barre n'apparaît qu'après le héros (CSS seule, deux propriétés distinctes, aucun script)", () => {
    const { doc, html } = rendre({ contactPage: true });
    expect(CSS_FICHE_V4_AJOUTS).toContain("@supports (animation-timeline:view())");
    expect(CSS_FICHE_V4_AJOUTS).toContain(
      "@keyframes barre-entre{from{translate:0 110%}to{translate:0 0}}",
    );
    expect(CSS_FICHE_V4_AJOUTS).toContain(
      "@keyframes barre-sort{from{transform:none}to{transform:translateY(110%)}}",
    );
    expect(CSS_FICHE_V4_AJOUTS).toContain("animation-timeline:--hero,--fin");
    expect(doc.querySelectorAll("script")).toHaveLength(0);
    expect(html).not.toContain("<script");
  });
  it("page du fondateur : sa barre garde son nom d'origine", () => {
    const { doc } = rendre({ fondateur: true });
    expect(doc.querySelector('nav[aria-label="Écrire à Camille"]')).toBeNull();
    expect(
      doc.querySelector('nav.barre-fiche[aria-label="Contacter Axion-IA.com"]'),
    ).not.toBeNull();
  });
});

describe("contacts d'Axion-IA.com masqués sur la page d'un collaborateur", () => {
  it("marqueur et règle CSS citant les onze repères", () => {
    const { doc, html } = rendre();
    expect(doc.querySelector(".fv4")?.hasAttribute("data-page-collaborateur")).toBe(true);
    expect(CTA_MASQUES_PAGE_APPORTEUR).toHaveLength(11);
    for (const c of CTA_MASQUES_PAGE_APPORTEUR) expect(html).toContain(`[data-cta="${c}"]`);
    expect(html).toContain("body:has([data-page-collaborateur])");
  });
  it("page du fondateur : aucun marqueur, aucune règle", () => {
    const { doc, html } = rendre({ fondateur: true });
    expect(doc.querySelector("[data-page-collaborateur]")).toBeNull();
    expect(html).not.toContain("body:has([data-page-collaborateur])");
  });
});

describe("une pastille, ruban sans article, chapeau des avis", () => {
  it("une seule pastille « Axion-IA.com, start-up française dirigée par … »", () => {
    const { doc } = rendre();
    const pastilles = Array.from(doc.querySelectorAll("section.preuves ul.pr > li"));
    expect(pastilles).toHaveLength(1);
    expect(pastilles[0]?.textContent).toMatch(/^Axion-IA\.com, start-up française dirigée par /);
    expect(doc.body.textContent).not.toContain("Avis clients relus avant publication");
  });
  it("« {Prénom} en bref » au lieu de « en chiffres »", () => {
    const { doc } = rendre();
    expect(doc.querySelector("section.preuves")?.getAttribute("aria-label")).toBe(
      "Camille en bref",
    );
    expect(doc.querySelector("section.preuves .rien")?.textContent).toBe("Camille en bref");
    expect(rendre({ fondateur: true }).doc.body.textContent).not.toContain("Camille en bref");
  });
  it("ruban des lieux : ville, département, région, aucun article en minuscule", () => {
    const { doc } = rendre();
    const lieux = Array.from(doc.querySelectorAll(".rubs .b-ter li:not(.d)")).map(
      (l) => l.textContent,
    );
    expect(lieux.length).toBeGreaterThanOrEqual(2);
    for (const l of lieux) expect(l).not.toMatch(/^(le|la|les|l') /);
    expect(lieux[0]).toBe("Lyon");
    expect(lieux[1]).toBe("Rhône");
  });
  it("chapeau des avis : « relus avant publication »", () => {
    expect(rendre().doc.querySelector('[data-testid="avis"]')?.textContent).toBe(
      "Des avis sur les prestations d'Axion-IA.com, relus avant publication. Ils ne portent pas sur Camille.",
    );
  });
});
