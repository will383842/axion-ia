import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { THOMAS_V2 } from "@/lib/equipe/__fixtures__/thomas-v2";
import type { FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe";
import { HeroCollaborateur } from "../HeroCollaborateur";
import { ActionsFiche } from "../ActionsFiche";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img data-priority={String(Boolean(priority))} {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const D = new Date("2026-11-01T10:00:00Z");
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

function rendre(m: MembrePublic) {
  const { fiche, contenu } = ficheDepuisMembre(m, { anneeArrivee: 2026 });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  const r = render(<HeroCollaborateur fiche={publique} contenu={contenu} />);
  return { ...r, publique, contenu };
}

const mots = (t: string) => t.trim().split(/\s+/).length;

describe("GAB-2 : haut de page v2", () => {
  it("W41 (essais Z2) : le halo décoratif de la photo ne fait jamais défiler la page à 320 px", () => {
    // Le cercle décoratif sort de 20 px de la photo (`-inset-5`) : à 320 px il dépassait de 4 px.
    // L'en-tête le rogne sans devenir un conteneur de défilement (`overflow-x-clip`).
    const { container } = rendre(membre(CAMILLE_V2));
    const entete = container.querySelector("header");
    expect(entete?.className).toContain("overflow-x-clip");
    expect(entete?.querySelector("svg.-inset-5")).not.toBeNull();
  });

  it("un seul h1 au texte exact ; alt === h1 === figcaption ; photoAlt ignoré", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    const h1 = container.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(h1[0]?.textContent).toBe("Camille, collaboratrice Axion-IA.com à Lyon");
    expect(h1[0]?.querySelector('[data-origine="personne"]')?.textContent).toBe("Camille");
    const img = container.querySelector("img");
    expect(img?.getAttribute("alt")).toBe(h1[0]?.textContent);
    expect(container.querySelector("figcaption")?.textContent).toBe(h1[0]?.textContent);
    expect(img?.getAttribute("alt")).not.toBe("x");
  });

  it("photo : 1024 × 1280, priorité haute, tailles exactes, jamais décorative", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    const img = container.querySelector("img");
    expect(img?.getAttribute("width")).toBe("1024");
    expect(img?.getAttribute("height")).toBe("1280");
    expect(img?.getAttribute("fetchpriority")).toBe("high");
    expect(img?.getAttribute("alt")).not.toBe("");
    expect(container.querySelector("source")?.getAttribute("sizes")).toBe(
      "(min-width: 1024px) 440px, (min-width: 640px) 360px, 300px",
    );
    expect(container.querySelector(".aspect-\\[4\\/5\\]")).not.toBeNull();
  });

  it("réponse courte : 40 à 60 mots, origines, précède la photo dans le HTML", () => {
    const { container, publique } = rendre(membre(CAMILLE_V2));
    const p = container.querySelector("[data-answer]") as HTMLElement;
    expect(p.textContent).toBe(publique.reponseQui);
    expect(mots(p.textContent ?? "")).toBeGreaterThanOrEqual(40);
    expect(mots(p.textContent ?? "")).toBeLessThanOrEqual(60);
    expect(p.getAttribute("data-origine")).toBe("commun");
    expect(
      Array.from(p.querySelectorAll('[data-origine="personne"]')).map((e) => e.textContent),
    ).toEqual(["artisans du bâtiment", "négoce de matériaux"]);
    const figure = container.querySelector("figure") as HTMLElement;
    expect(p.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("pastille inclinée : « py-1 » et « -rotate-2 » sont deux classes distinctes (GAB-HAB)", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    const gauche = (container.querySelector(".grid") as HTMLElement)
      .firstElementChild as HTMLElement;
    const classes = (gauche.firstElementChild as HTMLElement).className.split(/\s+/);
    expect(classes).toContain("py-1");
    expect(classes).toContain("-rotate-2");
    expect(classes).toContain("motion-reduce:rotate-0");
    expect(classes.some((c) => c.startsWith("py-1-"))).toBe(false);
  });

  it("pastille, ordre visuel mobile et grille", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    expect(container.textContent).toContain("Collaboratrice · réseau Axion-IA.com");
    expect(container.textContent).not.toContain("Apporteur");
    const grille = container.querySelector(".grid") as HTMLElement;
    expect(grille.className).toContain("gap-y-6");
    expect(grille.className).toContain("lg:gap-x-12");
    const gauche = grille.firstElementChild as HTMLElement;
    expect(gauche.className).toContain("contents");
    expect(gauche.className).toContain("lg:block");
    const ordres = Array.from(gauche.children).map(
      (e) => /order-\d/.exec((e as HTMLElement).className)?.[0],
    );
    expect(ordres[0]).toBe("order-1");
    expect(ordres[1]).toBe("order-2");
    expect(container.querySelector("figure")?.className).toContain("order-3");
    expect(container.querySelector("[data-answer]")?.className).toContain("order-5");
    expect(
      container.querySelector('a[data-cta$="hero-contact"]')?.parentElement?.className,
    ).toContain("order-4");
    const classesH1 = (container.querySelector("h1")?.className ?? "").split(/\s+/);
    expect(classesH1).toContain("break-words");
    expect(classesH1).toContain("text-mocha-fg");
  });

  it("collaborateur (thomas-v2) : pastille et titre au masculin", () => {
    const { container } = rendre(membre(THOMAS_V2));
    expect(container.querySelector("h1")?.textContent).toContain(
      "Thomas, collaborateur Axion-IA.com à ",
    );
    expect(container.textContent).toContain("Collaborateur · réseau Axion-IA.com");
  });

  it("ville masquée → « … dans le Rhône »", () => {
    const { container } = rendre(membre(CAMILLE_V2, { afficherVille: false }));
    expect(container.querySelector("h1")?.textContent).toBe(
      "Camille, collaboratrice Axion-IA.com dans le Rhône",
    );
    expect(container.querySelector("[data-answer]")?.textContent).toContain(
      "du réseau Axion-IA.com dans le Rhône.",
    );
  });

  it("sans photo à variantes : carré historique", () => {
    const { container } = rendre(
      membre(CAMILLE_V2, { photoKind: "avatar", photoUrl256: null, photoUrl1024: null }),
    );
    expect(container.querySelector(".aspect-\\[4\\/5\\]")).toBeNull();
  });

  it("deux boutons : libellés, adresses et suivi exacts ; aucune promesse de transmission", () => {
    const { container, publique } = rendre(membre(CAMILLE_V2));
    const a = container.querySelectorAll("a[data-cta]");
    expect(a).toHaveLength(2);
    expect(a[0]?.textContent).toBe("Écrire à Axion-IA.com");
    expect(a[0]?.getAttribute("href")).toBe(`/contact?depuis=equipe-${publique.slug}`);
    expect(a[0]?.getAttribute("data-cta")).toBe(`equipe-${publique.slug}-hero-contact`);
    expect(a[1]?.textContent).toBe("Réserver un appel avec Axion-IA.com");
    expect(a[1]?.getAttribute("href")).toBe(`/appel?depuis=equipe-${publique.slug}`);
    expect(a[1]?.getAttribute("data-cta")).toBe(`equipe-${publique.slug}-hero-appel`);
    expect(container.textContent).not.toMatch(/transmise|informé/);
    expect(container.querySelector('a[href^="tel:"], a[href^="mailto:"]')).toBeNull();
  });

  it("appel final (cta) : mêmes deux boutons ; la prop contact remplace le bouton plein", () => {
    const m = membre(CAMILLE_V2);
    const { fiche, contenu } = ficheDepuisMembre(m);
    const publique = fichePublique(fiche)!;
    const bas = render(<ActionsFiche fiche={publique} contenu={contenu} emplacement="cta" />);
    expect(bas.container.querySelector("a")?.getAttribute("data-cta")).toBe(
      `equipe-${publique.slug}-cta-contact`,
    );
    const avec = render(
      <ActionsFiche
        fiche={publique}
        contenu={contenu}
        emplacement="hero"
        contact={{ href: `/equipe/${publique.slug}/contact`, libelle: "Écrire à Camille" }}
      />,
    );
    const a = avec.container.querySelector("a");
    expect(a?.textContent).toBe("Écrire à Camille");
    expect(a?.getAttribute("href")).toBe(`/equipe/${publique.slug}/contact`);
  });
});
