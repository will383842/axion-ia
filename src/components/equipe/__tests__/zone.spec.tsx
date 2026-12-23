import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { ZoneCollaborateur } from "../ZoneCollaborateur";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string | { pathname: string; params: Record<string, string> };
    children?: unknown;
  }) => {
    const h =
      typeof href === "string"
        ? href
        : Object.entries(href.params).reduce(
            (acc, [k, v]) => acc.replace(`[${k}]`, v),
            href.pathname,
          );
    return (
      <a href={h} {...(props as object)}>
        {children as never}
      </a>
    );
  },
}));

const D = new Date("2026-11-01T10:00:00Z");
const F = CAMILLE_V2;

function membre(sur: Partial<MembrePublic> = {}, zone?: string): MembrePublic {
  return {
    slug: "camille",
    category: "apporteur",
    firstName: F.prenom,
    organizationName: null,
    jobTitle: F.jobTitle,
    headline: null,
    bioMd: F.bioMd,
    skills: [],
    languages: [],
    categoryAnswers: {
      commun: F.categoryAnswers.commun,
      categorie: { ...F.categoryAnswers.categorie, ...(zone ? { zone } : {}) },
    },
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

function rendre(m: MembrePublic) {
  const { fiche, contenu } = ficheDepuisMembre(m);
  const p = fichePublique(fiche)!;
  const v = render(
    <ZoneCollaborateur
      prenom={p.nom}
      accord={p.accord}
      ville={p.ville}
      departement={p.departement}
      v2={contenu.v2!}
    />,
  );
  const lire = (sel: string) =>
    Array.from(v.container.querySelectorAll(sel)).map((a) => ({
      texte: (a.textContent ?? "").trim(),
      href: a.getAttribute("href"),
    }));
  return {
    c: v.container,
    liens: lire("ul.ll a"),
    pastilles: Array.from(v.container.querySelectorAll("ul.zp[aria-label^='Grandes villes'] .pil")),
    liensPastilles: lire("ul.zp a"),
    texte: v.container.textContent ?? "",
  };
}

describe("GAB-5 : où la personne intervient", () => {
  it("ville indexée : trois liens, H2 de SECTIONS_PAGE", () => {
    const r = rendre(membre());
    expect(r.c.querySelector("h2")?.textContent).toBe("Où Camille intervient habituellement");
    expect(r.liens).toEqual([
      { texte: "Axion-IA.com à Lyon", href: "/implantations/auvergne-rhone-alpes/lyon" },
      {
        texte: "Axion-IA.com dans le Rhône",
        href: "/implantations/auvergne-rhone-alpes/departement/69",
      },
      {
        texte: "Axion-IA.com en Auvergne-Rhône-Alpes",
        href: "/implantations/auvergne-rhone-alpes",
      },
      { texte: "Les collaborateurs d'Axion-IA.com", href: "/equipe" },
    ]);
    expect(r.texte).toContain(
      "Camille intervient dans toute la région Auvergne-Rhône-Alpes, dont Lyon, et partout en France avec Axion-IA.com.",
    );
    // G9 : pastilles des grandes villes de la région, Lyon (ville de la personne) en tête, liens vers les
    // pages qui existent ; Grenoble (siège) y figure comme les autres (lot S4).
    expect(r.pastilles.map((p) => p.textContent).slice(0, 3)).toEqual([
      "Lyon",
      "Saint-Étienne",
      "Villeurbanne",
    ]);
    expect(r.pastilles.map((p) => p.textContent)).toContain("Grenoble");
    expect(r.liensPastilles[0]).toEqual({
      texte: "Lyon",
      href: "/implantations/auvergne-rhone-alpes/lyon",
    });
    const noms = r.pastilles.map((p) => p.textContent);
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("ville non indexée : département et région, aucun lien de ville", () => {
    const r = rendre(
      membre({ citySlug: "nanterre", locationLabel: "Nanterre", departmentCode: "92" }),
    );
    expect(r.liens).toHaveLength(3);
    expect(r.liens.some((l) => l.href?.split("/").length === 4)).toBe(false);
    expect(r.liens[0]?.texte).toMatch(/^Axion-IA.com (en|dans)/);
  });

  it("ville masquée : aucun lien de ville, aucun nom de ville dans le HTML, repli département", () => {
    const r = rendre(membre({ afficherVille: false }));
    expect(r.liens).toHaveLength(3);
    // Le département seul : lien vers sa page, jamais la ville.
    expect(r.liens[0]).toEqual({
      texte: "Axion-IA.com dans le Rhône",
      href: "/implantations/auvergne-rhone-alpes/departement/69",
    });
    // Lyon reste une grande ville de la région (donnée publique) : ni en tête, ni en lien « Axion-IA.com à Lyon ».
    expect(r.pastilles.map((p) => p.textContent)).toContain("Lyon");
    expect(r.liens.map((l) => l.texte).join(" ")).not.toContain("à Lyon");
    expect(r.texte).not.toContain("dont Lyon");
    expect(r.texte).toContain(
      "Camille intervient dans toute la région Auvergne-Rhône-Alpes, et partout en France",
    );
  });

  it("réponse `zone` : elle remplace la phrase de repli", () => {
    const r = rendre(membre({}, "Surtout autour de la Part-Dieu et dans l'est lyonnais."));
    expect(r.texte).toContain("Surtout autour de la Part-Dieu");
    expect(r.texte).not.toContain("partout en France avec");
    expect(r.c.querySelector("[data-origine='personne']")).not.toBeNull();
  });

  it("Grenoble : « à Grenoble » autorisé", () => {
    const r = rendre(
      membre({ citySlug: "grenoble", locationLabel: "Grenoble", departmentCode: "38" }),
    );
    expect(r.texte).toContain("dont Grenoble, et partout en France");
    expect(r.pastilles[0]?.textContent).toBe("Grenoble");
    expect(r.liens[0]?.href).toBe("/implantations/auvergne-rhone-alpes/grenoble");
  });

  it("aucun mot de territoire", () => {
    const t = rendre(membre()).texte;
    for (const m of ["couvre", "secteur attribué", "zone attribuée", "territoire"]) {
      expect(t).not.toContain(m);
    }
  });
});
