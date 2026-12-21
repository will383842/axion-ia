import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import type { FichePublique } from "@/lib/equipe";
import { fichesCarteDepuisPoints } from "@/lib/equipe/hub";
import type { PointCarteMembre } from "@/lib/equipe/collaborateurs";
import { CarteFrance } from "../CarteFrance";

const fiche = (p: Partial<FichePublique> & { slug: string }): FichePublique => ({
  categorie: "apporteur",
  estDirigeantPrincipal: false,
  accord: "f",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  initiales: "X",
  ville: "Lyon",
  departement: "69",
  ...p,
});

const FICHES: FichePublique[] = [
  fiche({
    slug: "claire",
    ligneCarte: "Je mets en relation les dirigeants de TPE avec Axion-IA.com.",
    photo: {
      src: "/equipe/photo/claire-1024.webp",
      largeur: 1024,
      hauteur: 1280,
      alt: "Portrait de Claire",
      variantes: {
        webp: "",
        avif: "",
        carre256: "/equipe/photo/claire-256.webp",
        carre256Avif: "",
      },
    },
  }),
  fiche({ slug: "paul", accord: "m", ville: "Lille", departement: "59" }),
  // ville masquée : le département seul
  (() => {
    const { ville: _masquee, ...sansVille } = fiche({ slug: "lea" });
    return sansVille;
  })(),
  fiche({
    slug: "marc",
    categorie: "specialiste-ia",
    accord: "n",
    ville: "Nantes",
    departement: "44",
  }),
];

describe("CarteFrance · petite fiche (équipe.mini_fiche_carte)", () => {
  it("éteinte (ou prop absente) : HTML identique à l'actuel, aucune petite fiche", () => {
    // Les identifiants SVG (`useId`) changent d'un rendu à l'autre : on les neutralise avant de comparer.
    const sansId = (h: string) => h.replace(/_r_[0-9a-z]+_/g, "ID");
    const avant = sansId(render(<CarteFrance fiches={FICHES} />).container.innerHTML);
    const eteinte = sansId(
      render(<CarteFrance fiches={FICHES} miniFiches={false} />).container.innerHTML,
    );
    expect(eteinte).toBe(avant);
    expect(avant).not.toContain('role="tooltip"');
    expect(avant).not.toContain("carte-mini-fiche");
  });

  it("allumée : une infobulle par point, avec prénom, rôle, lieu et « Voir la page »", () => {
    const c = render(<CarteFrance fiches={FICHES} miniFiches />).container;
    const bulles = c.querySelectorAll('[role="tooltip"]');
    expect(bulles).toHaveLength(4);
    const claire = c.querySelector("#mf-claire") as HTMLElement;
    expect(claire.textContent).toContain("Claire");
    expect(claire.textContent).toContain("Collaboratrice Axion-IA.com à Lyon");
    expect(claire.textContent).toContain("Je mets en relation les dirigeants de TPE");
    expect(claire.querySelector("a")?.getAttribute("href")).toBe("/fr/equipe/claire");
    expect(claire.textContent).toContain("Voir la page");
    const paul = c.querySelector("#mf-paul") as HTMLElement;
    expect(paul.textContent).toContain("Collaborateur Axion-IA.com à Lille");
  });

  it("ville masquée : « dans le {Département} », jamais la ville", () => {
    const c = render(<CarteFrance fiches={FICHES} miniFiches />).container;
    const lea = c.querySelector("#mf-lea") as HTMLElement;
    expect(lea.textContent).toContain("Collaboratrice Axion-IA.com dans le Rhône");
    expect(lea.textContent).not.toContain("Lyon");
  });

  it("une autre catégorie garde son rôle actuel, sans « Axion-IA.com »", () => {
    const c = render(<CarteFrance fiches={FICHES} miniFiches />).container;
    const marc = c.querySelector("#mf-marc") as HTMLElement;
    expect(marc.textContent).toContain("Spécialiste IA");
    expect(marc.textContent).toContain("Nantes");
    expect(marc.textContent).not.toContain("Collaborat");
  });

  it("zéro JavaScript : liens liés par aria-describedby, radios du même name pour le tactile", () => {
    const c = render(<CarteFrance fiches={FICHES} miniFiches />).container;
    expect(c.querySelector("a[aria-describedby='mf-claire']")?.getAttribute("href")).toBe(
      "/fr/equipe/claire",
    );
    const radios = [...c.querySelectorAll("input[type='radio']")];
    expect(radios).toHaveLength(4);
    expect(new Set(radios.map((r) => r.getAttribute("name")))).toEqual(
      new Set(["carte-mini-fiche"]),
    );
    expect(c.querySelector("label[for='mf-r-claire']")).not.toBeNull();
    expect(c.querySelector("script")).toBeNull();
    expect(c.innerHTML).not.toMatch(/onclick|onmouse|onfocus/i);
  });

  it("photo ronde 64 px, carré 256, paresseuse ; sans photo : pas d'image", () => {
    const c = render(<CarteFrance fiches={FICHES} miniFiches />).container;
    const img = c.querySelector("#mf-claire img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/equipe/photo/claire-256.webp");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("width")).toBe("64");
    expect(c.querySelector("#mf-paul img")).toBeNull();
  });

  it("zone de toucher de 44 × 44 px, positionnée en pourcentage", () => {
    const c = render(<CarteFrance fiches={FICHES} miniFiches />).container;
    const point = c.querySelector("#mf-claire")!.parentElement as HTMLElement;
    expect(point.style.left).toMatch(/^[\d.]+%$/);
    expect(point.style.top).toMatch(/^[\d.]+%$/);
    expect(point.className).toContain("carte-mini-fiche");
  });

  it("la liste texte reste, aucun « Williams »", () => {
    const c = render(
      <CarteFrance
        miniFiches
        fiches={[
          ...FICHES,
          fiche({ slug: "williams", estDirigeantPrincipal: true, categorie: "direction" }),
        ]}
      />,
    ).container;
    expect(c.querySelector("#equipe-liste")).not.toBeNull();
    expect(c.textContent).not.toContain("Williams");
    expect(c.querySelector("#mf-williams")).toBeNull();
  });
});

describe("hub : les fiches de carte reprennent la fiche complète du membre", () => {
  const point: PointCarteMembre = {
    slug: "claire",
    firstName: "Claire",
    category: "apporteur",
    citySlug: null,
    afficherVille: true,
    locationLabel: "Lyon (69)",
    departmentCode: "69",
    latitude: null,
    longitude: null,
  };
  const membre = {
    slug: "claire",
    category: "apporteur",
    firstName: "Claire",
    organizationName: null,
    jobTitle: "Je mets en relation les dirigeants de TPE avec Axion-IA.com.",
    headline: "Elle met en relation.",
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: null,
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon (69)",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: "/api/equipe/photo/abc?s=256",
    photoUrl1024: "/api/equipe/photo/abc?s=1024",
    photoAlt: null,
    photoConsentAt: new Date("2026-12-01T00:00:00Z"),
    linkedinConsentAt: null,
    publishedAt: new Date("2026-12-02T00:00:00Z"),
    updatedAt: new Date("2026-12-03T00:00:00Z"),
  } as unknown as Parameters<typeof fichesCarteDepuisPoints>[1] extends
    ReadonlyArray<infer M> | undefined
    ? M
    : never;

  it("avec le membre : accord et photo repris, jamais l'intitulé libre d'un collaborateur", () => {
    const [f] = fichesCarteDepuisPoints([point], [membre]);
    expect(f?.accord).toBe("f");
    expect(f?.photo).toBeDefined();
    expect(f?.ligneCarte).toBeUndefined();
    expect(f?.afficherSurCarte).toBe(true);
  });

  it("sans le membre : la fiche actuelle (prénom seul, aucune photo)", () => {
    const [f] = fichesCarteDepuisPoints([point]);
    expect(f?.photo).toBeUndefined();
    expect(f?.ligneCarte).toBeUndefined();
    expect(f?.accord).toBe("n");
  });
});
