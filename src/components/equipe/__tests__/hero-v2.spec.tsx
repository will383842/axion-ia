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
  const { fiche, contenu } = ficheDepuisMembre(m, { arriveeLe: new Date("2026-12-14T10:00:00Z") });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  const r = render(
    <HeroCollaborateur
      fiche={publique}
      contenu={contenu}
      contact={{ href: `/equipe/${publique.slug}/contact`, libelle: `Écrire à ${publique.nom}` }}
    />,
  );
  return { ...r, publique, contenu };
}

describe("GAB-2 : haut de page v2", () => {
  it("le cadre décoratif de la photo ne fait pas défiler la page à 320 px (essai S-P10)", () => {
    // Le cadre déborde de 20 px de chaque côté de la photo ; sans `overflow-x-clip` sur l'en-tête, la page
    // dépassait de 4 px à 320 px de large (mesuré au navigateur, jsdom ne mesure pas).
    const { container } = rendre(membre(CAMILLE_V2));
    expect(container.querySelector("header")?.className).toContain("overflow-x-clip");
  });

  it("un seul h1 au texte exact ; alt === figcaption = « Portrait de » + h1 ; photoAlt ignoré", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    const h1 = container.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(h1[0]?.textContent).toBe("Camille, collaboratrice Axion-IA.com à Lyon");
    expect(h1[0]?.querySelector('[data-origine="personne"]')?.textContent).toBe("Camille");
    const img = container.querySelector(".arche img");
    expect(img?.getAttribute("alt")).toBe(`Portrait de ${h1[0]?.textContent}`);
    expect(container.querySelector("figcaption")?.textContent).toBe(
      `Portrait de ${h1[0]?.textContent}`,
    );
    expect(img?.getAttribute("alt")).not.toBe("x");
  });

  it("photo : 1024 × 1280, priorité haute, tailles exactes, jamais décorative", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    const img = container.querySelector(".arche img");
    expect(img?.getAttribute("width")).toBe("1024");
    expect(img?.getAttribute("height")).toBe("1280");
    expect(img?.getAttribute("fetchpriority")).toBe("high");
    expect(img?.getAttribute("alt")).not.toBe("");
    expect(container.querySelector("source")?.getAttribute("sizes")).toBe(
      "(min-width: 1180px) 360px, (min-width: 900px) 440px, (min-width: 600px) 360px, 240px",
    );
    expect(container.querySelector(".arche.plein > .h-full.w-full")).not.toBeNull();
  });

  it("page de Williams (dirigeant principal) : arche pleine largeur sur téléphone, tailles sans 240 px", () => {
    const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2));
    const publique = fichePublique(fiche);
    if (!publique) throw new Error("fiche refusée");
    const { container } = render(
      <HeroCollaborateur fiche={{ ...publique, estDirigeantPrincipal: true }} contenu={contenu} />,
    );
    expect(container.querySelector("source")?.getAttribute("sizes")).toBe(
      "(min-width: 1180px) 360px, (min-width: 900px) 440px, 360px",
    );
  });

  it("réponse courte : 280 à 440 caractères, origines, 1re phrase visible, précède la photo dans le HTML", () => {
    const sur = {
      categoryAnswers: {
        ...CAMILLE_V2.categoryAnswers,
        categorie: {
          ...(CAMILLE_V2.categoryAnswers["categorie"] as Record<string, string>),
          secteur_1_nom: "Bâtiment et travaux publics",
        },
      },
    };
    const { container, publique } = rendre(membre(CAMILLE_V2, sur));
    const p = container.querySelector("[data-answer]") as HTMLElement;
    expect(p.textContent).toBe(publique.reponseQui);
    expect((p.textContent ?? "").length).toBeGreaterThanOrEqual(280);
    expect((p.textContent ?? "").length).toBeLessThanOrEqual(440);
    expect(p.getAttribute("data-origine")).toBe("commun");
    // Sur téléphone, seule la 1re phrase reste visible ; les suivantes sont repliées (`.dbl`) mais dans la page.
    expect(p.querySelectorAll(".dbl").length).toBeGreaterThanOrEqual(2);
    expect(p.firstElementChild?.classList.contains("dbl")).toBe(false);
    expect(p.firstElementChild?.textContent).toMatch(/^Camille aide les dirigeants/);
    // Le secteur de la personne (de la liste fermée) est cité avec son article.
    const secteurs = Array.from(p.querySelectorAll('[data-origine="personne"]')).map(
      (e) => e.textContent,
    );
    expect(secteurs).toEqual(["le bâtiment et les travaux publics"]);
    const figure = container.querySelector("figure") as HTMLElement;
    expect(p.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("titre en deux temps : prénom au feutre, rôle en pastille inclinée (maquette v4)", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    const h1 = container.querySelector("h1") as HTMLElement;
    expect(h1.querySelector(".pn svg.feutre")).not.toBeNull();
    expect(h1.querySelector(".sous")?.textContent).toContain("collaboratrice Axion-IA.com");
    expect(h1.querySelector('[data-origine="personne"]')?.textContent).toBe("Camille");
  });

  it("pastille de catégorie lisible par les lecteurs d'écran ; réponse avant la photo, boutons dans le héros", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    expect(container.querySelector(".sr")?.textContent).toContain("Collaboratrice · Axion-IA.com");
    expect(container.textContent).not.toContain("Apporteur");
    const header = container.querySelector("header") as HTMLElement;
    expect(header.className).toContain("hero");
    expect(container.querySelector("[data-answer]")?.className).toContain("rep");
    expect(container.querySelector('a[data-cta$="hero-contact"]')?.className).toContain("btn b1");
  });

  it("héros de la maquette v4 : tampon rond, tuile du département, années de métier, note sous les boutons", () => {
    const { container } = rendre(membre(CAMILLE_V2));
    expect(container.querySelector("svg.stamp")).not.toBeNull();
    expect(container.querySelector("svg.stamp textPath")?.textContent).toBe(
      "Axion-IA.com · Lyon · ",
    );
    expect(container.querySelector(".tl.t1 svg path.fs")).not.toBeNull();
    expect(container.querySelector(".tl.t1 svg circle.ft")).not.toBeNull();
    expect(container.querySelector(".tl.t1 span")?.textContent).toContain("69");
    expect(container.querySelector(".stk.s1")?.textContent).toContain("69");
    expect(container.querySelector(".tl.t2")?.textContent).toMatch(/\d+\s*ans de métier/);
    expect(container.querySelector(".ras")?.textContent).toContain(
      "Votre message arrive chez Axion-IA.com, qui vous répond.",
    );
    expect(container.querySelector(".ras")?.textContent).not.toContain("visio");
    expect(container.textContent).not.toMatch(/r[ée]seau/i);
  });

  it("fil d'Ariane dans le héros (maquettes) seulement quand la route le demande", () => {
    const sans = rendre(membre(CAMILLE_V2));
    expect(sans.container.querySelector("nav.ar")).toBeNull();
    const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2), {
      arriveeLe: new Date("2026-12-14T10:00:00Z"),
    });
    const avec = render(
      <HeroCollaborateur fiche={fichePublique(fiche)!} contenu={contenu} filAriane />,
    );
    const nav = avec.container.querySelector("nav.ar");
    expect(nav?.getAttribute("aria-label")).toBe("Fil d'Ariane");
    expect(Array.from(nav?.querySelectorAll("li") ?? []).map((li) => li.textContent)).toEqual([
      "Accueil",
      "Équipe",
      "Camille",
    ]);
    expect(nav?.querySelector("li[aria-current='page']")?.textContent).toBe("Camille");
  });

  it("collaborateur (thomas-v2) : pastille et titre au masculin", () => {
    const { container } = rendre(membre(THOMAS_V2));
    expect(container.querySelector("h1")?.textContent).toContain(
      "Thomas, collaborateur Axion-IA.com à ",
    );
    expect(container.textContent).toContain("Collaborateur · Axion-IA.com");
  });

  it("haut de page : aucune redite, sous-titre « Dans l'équipe depuis », pas de sous-titre vide", () => {
    const avec = rendre(membre(CAMILLE_V2));
    expect(avec.container.querySelector("header .acc")?.textContent).toBe(
      "Dans l'équipe depuis décembre 2026",
    );
    expect(avec.container.querySelector("header")?.textContent).not.toMatch(/Axion-IA\.com depuis/);
    const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2));
    const sans = render(<HeroCollaborateur fiche={fichePublique(fiche)!} contenu={contenu} />);
    expect(sans.container.querySelector("header .acc")).toBeNull();
  });

  it("étiquette de carte sans ville : le département sans article", () => {
    const { container } = rendre(membre(CAMILLE_V2, { afficherVille: false }));
    const etiquette = container.querySelector(".tl.t1 span")?.textContent ?? "";
    expect(etiquette).toContain("Rhône · 69");
    expect(etiquette).not.toMatch(/^(le|la|les|l') /i);
  });

  it("ville masquée → « … dans le Rhône »", () => {
    const { container } = rendre(membre(CAMILLE_V2, { afficherVille: false }));
    expect(container.querySelector("h1")?.textContent).toBe(
      "Camille, collaboratrice Axion-IA.com dans le Rhône",
    );
    expect(container.querySelector("[data-answer]")?.textContent).toContain(
      "aide les dirigeants du Rhône à mettre l'IA au travail",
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
    expect(a).toHaveLength(1);
    expect(a[0]?.textContent).toBe("Écrire à Camille");
    expect(a[0]?.getAttribute("href")).toBe(`/equipe/${publique.slug}/contact`);
    expect(a[0]?.getAttribute("data-cta")).toBe(`equipe-${publique.slug}-hero-contact`);
    // Seule la phrase vraie « … peut en être informé(e) » est permise ; aucune promesse de transmission.
    const sansPhrase = (container.textContent ?? "").replaceAll(
      "Votre message arrive chez Axion-IA.com, qui vous répond.",
      "",
    );
    expect(sansPhrase).not.toMatch(/transmise|informé/);
    expect(container.querySelector('a[href^="tel:"], a[href^="mailto:"]')).toBeNull();
  });

  it("appel final (cta) : un seul bouton vers la page de la personne ; la prop contact le remplace", () => {
    const m = membre(CAMILLE_V2);
    const { fiche, contenu } = ficheDepuisMembre(m);
    const publique = fichePublique(fiche)!;
    // Page de contact éteinte : aucun bouton, jamais de repli vers Axion-IA.com.
    const bas = render(<ActionsFiche fiche={publique} contenu={contenu} emplacement="cta" />);
    expect(bas.container.querySelector("a")).toBeNull();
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
    // Boutons pilules (v4), page de contact allumée : la petite photo de la personne dans le bouton
    // (maquettes), décorative.
    const v4 = render(
      <ActionsFiche
        fiche={publique}
        contenu={contenu}
        emplacement="hero"
        v4
        contact={{
          href: `/equipe/${publique.slug}/contact`,
          libelle: "Écrire à Camille",
          photo: true,
        }}
      />,
    );
    expect(v4.container.querySelector("a.b1 .mini img")?.getAttribute("alt")).toBe("");
    expect(v4.container.querySelector("a.b1")?.textContent).toBe("Écrire à Camille");
    const sansContact = render(
      <ActionsFiche fiche={publique} contenu={contenu} emplacement="hero" v4 />,
    );
    expect(sansContact.container.querySelector(".mini")).toBeNull();
    expect(sansContact.container.querySelectorAll("a")).toHaveLength(0);
    expect(a?.getAttribute("href")).toBe(`/equipe/${publique.slug}/contact`);
  });
});
