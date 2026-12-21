import { renderSansStyle } from "./sans-style";
import { describe, expect, it, vi } from "vitest";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { CAMILLE_V2, type FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { THOMAS_V2 } from "@/lib/equipe/__fixtures__/thomas-v2";
import { ProfilCollaborateur } from "../ProfilCollaborateur";

// BlocAvis est un composant serveur asynchrone (lecture des avis) : hors de portée du rendu de test.
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const D = new Date("2026-11-01T10:00:00Z");

function membre(
  f: FicheV2Fixture,
  ajouts: Record<string, string> = {},
  sur: Partial<MembrePublic> = {},
) {
  return {
    slug: f.prenom.toLowerCase(),
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: {
      commun: f.categoryAnswers.commun,
      categorie: { ...f.categoryAnswers.categorie, ...ajouts },
    },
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
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  } as MembrePublic;
}

function rendre(m: MembrePublic, arriveeLe?: Date) {
  const { fiche, contenu } = ficheDepuisMembre(m, arriveeLe !== undefined ? { arriveeLe } : {});
  const vue = renderSansStyle(
    <ProfilCollaborateur fiche={fichePublique(fiche)!} contenu={contenu} />,
  );
  const c = vue.container;
  const titres = (n: string) =>
    Array.from(c.querySelectorAll(n)).map((h) => (h.textContent ?? "").replace(/\s+/g, " ").trim());
  return { c, h2: titres("h2"), h3: titres("h3"), h4: titres("h4") };
}

describe("GAB-4a : sections de la personne (1)", () => {
  it("camille-v2 : ordre et titres, accord féminin", () => {
    const r = rendre(membre(CAMILLE_V2), new Date("2026-12-14T10:00:00Z"));
    const ids = ["presentation", "parcours", "secteurs"].map((i) => r.c.querySelector(`#${i}`));
    expect(ids.every(Boolean)).toBe(true);
    // « venue à l'IA » n'a plus de section propre : son texte est un paragraphe de « Qui est Camille ? ».
    expect(r.c.querySelector("#chemin-ia")).toBeNull();
    const ordre = Array.from(r.c.querySelectorAll("section[id]")).map((s) => s.id);
    expect(ordre.filter((i) => ["presentation", "parcours", "secteurs"].includes(i))).toEqual([
      "presentation",
      "parcours",
      "secteurs",
    ]);
    expect(r.h2).toEqual(
      expect.arrayContaining([
        "Qui est Camille ?",
        "Le parcours de Camille",
        "Des exemples de secteurs que Camille connaît",
      ]),
    );
    expect(r.h2).not.toContain("Comment Camille est venue à l'IA");
    expect(r.h2).not.toContain("Camille en bref");
    expect(r.h3).toEqual(
      expect.arrayContaining([
        "En bref",
        "Avant Axion-IA.com",
        "Collaboratrice d'Axion-IA.com depuis décembre 2026",
        "Artisans du bâtiment",
        "Négoce de matériaux",
      ]),
    );
    expect(r.h4).toHaveLength(2);
    expect(r.c.textContent).toContain("Collaboratrice Axion-IA.com");
    expect(r.c.textContent).toContain("Le travail est réalisé par Axion-IA.com.");
    expect(r.c.querySelectorAll("[data-origine='personne']").length).toBeGreaterThan(5);
  });

  it("thomas-v2 : accord masculin, langues", () => {
    const r = rendre(membre(THOMAS_V2));
    expect(r.h2).not.toContain("Comment Thomas est venu à l'IA");
    expect(r.c.textContent).toContain("Collaborateur Axion-IA.com");
    expect(r.c.querySelector("#presentation")?.textContent).toContain("Secteurs connus");
    expect(r.c.textContent).toContain("Languesanglais, espagnol");
    expect(r.h4).toHaveLength(4);
    expect(r.c.querySelectorAll("#secteurs h3")).toHaveLength(3);
  });

  it("« Qui est X » porte aussi le texte « venue à l'IA » ; année absente : H3 absent ; club vide : ligne absente", () => {
    const avec = rendre(membre(CAMILLE_V2, { chemin_ia: "Un soir, un ami m'a montré un outil." }));
    expect(avec.c.querySelector("#presentation")?.textContent).toContain("Un soir, un ami");
    const r = rendre(membre(CAMILLE_V2, { chemin_ia: "" }));
    expect(r.c.textContent).not.toContain("Un soir, un ami");
    expect(r.h3.some((t) => t.includes("d'Axion-IA.com depuis"))).toBe(false);
    expect(r.c.textContent).not.toContain("Réseaux");
    expect(r.c.textContent).not.toMatch(/Club/);
    expect(r.c.textContent).not.toContain("Langues");
  });

  it("aucun mot interdit, plan sans saut de niveau", () => {
    const r = rendre(membre(THOMAS_V2), new Date("2025-03-10T10:00:00Z"));
    // « Comment se passe votre demande » (GAB-4b) porte le texte fixe « premier échange » :
    // le contrôle de GAB-4a ne vise que ses propres sections.
    const clone = r.c.cloneNode(true) as HTMLElement;
    clone.querySelector("#mise-en-relation")?.remove();
    const t = clone.textContent ?? "";
    for (const mot of ["couvre", "secteur attribué", "responsable de", "premier échange"]) {
      expect(t).not.toContain(mot);
    }
    expect(r.c.querySelectorAll("h1")).toHaveLength(1);
    for (const h4 of Array.from(r.c.querySelectorAll("h4"))) {
      expect(h4.closest("section")?.querySelector("h3")).not.toBeNull();
    }
  });

  it("fiche v1 : inchangée (pas de section v2)", () => {
    const m = membre(CAMILLE_V2, {}, { questionnaireVersion: null });
    const r = rendre(m);
    expect(r.c.querySelector("#presentation")).toBeNull();
  });
});
