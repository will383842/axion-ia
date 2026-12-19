/** [HUB-1b] Habillage du hub : structure des titres, cartes de personnes, palette ≠ couleur de rôle, zéro JS. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fichePublique } from "@/lib/equipe/regles";
import type { FichePublique } from "@/lib/equipe";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "#objet"} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/marketing/FaqAccordion", () => ({ FaqAccordion: () => null }));
vi.mock("@/components/equipe/CarteFrance", () => ({ CarteFrance: () => null }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  listPublishedMembers: async () => [],
  listMapPoints: async () => [],
}));

const base = {
  categorie: "apporteur" as const,
  estDirigeantPrincipal: false,
  fonction: "",
  reponseQui: "",
  afficherSurCarte: false,
};
const fiches: FichePublique[] = [
  fichePublique({
    ...base,
    slug: "camille-lyon",
    prenom: "Camille",
    accord: "f",
    ville: "Lyon",
    departement: "69",
  }),
  fichePublique({
    ...base,
    slug: "julien-lyon",
    prenom: "Julien",
    accord: "m",
    ville: "Lyon",
    departement: "69",
  }),
  // Ville masquée : le département seul.
  fichePublique({ ...base, slug: "lea-69", prenom: "Léa", accord: "f", departement: "69" }),
].filter((f): f is FichePublique => f !== null);

vi.mock("@/lib/equipe/hub", () => ({
  construireHubEquipe: () => ({
    sections: [
      { categorie: { id: "apporteur", libellePluriel: "Collaborateurs" }, fiches: hubFiches() },
    ],
    fichesCarte: [],
    indexables: [],
    total: 3,
  }),
}));
function hubFiches() {
  return fiches;
}

import Page from "../page";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");
const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));

describe("hub équipe — habillage (HUB-1b)", () => {
  it("un seul H1 ; les H2 suivent l'ordre de la maquette (personnes, Qui dirige, prestations, méthode, rejoindre, questions)", async () => {
    const html = await rendre();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      m[1]!.replace(/<[^>]+>/g, "").trim(),
    );
    expect(h2[0]).toBe("Les collaborateurs");
    expect(h2).toHaveLength(6);
  });

  it("chaque carte de personne porte data-palette, d'après l'accord de la fiche", async () => {
    const html = await rendre();
    const cartes = [...html.matchAll(/<article[^>]*data-palette="([^"]+)"/g)].map((m) => m[1]);
    expect(cartes).toEqual(["collaboratrice", "collaborateur", "collaboratrice"]);
  });

  it("libellé W50 sur la carte d'une collaboratrice et d'un collaborateur ; jamais « Axion-IA à »", async () => {
    const html = await rendre();
    expect(html).toContain("Collaboratrice Axion-IA.com à Lyon");
    expect(html).toContain("Collaborateur Axion-IA.com à Lyon");
    expect(html).toMatch(/Collaboratrice Axion-IA\.com dans (le|l&#x27;)/);
    expect(html).not.toMatch(/Axion-IA à/);
  });

  it("le lien de la carte porte le nom ; la pastille de rôle reste écrite", async () => {
    const html = await rendre();
    expect(html).toContain("Voir la page de Camille");
  });

  it("les deux liens du haut : la carte seulement s'il y a des points, l'appel toujours", async () => {
    const html = await rendre();
    // L'événement est posé SUR le lien d'appel (le tagged-events remonte les parents du clic),
    // jamais sur la liste des prestations.
    const lienAppel = /<a [^>]*href="\/appel"[^>]*>/.exec(html)?.[0] ?? "";
    expect(lienAppel).toContain(
      "plausible-event-name=Appel+clic plausible-event-depuis=equipe-hub",
    );
    expect(html.match(/plausible-event-depuis=equipe-hub/g)).toHaveLength(1);
    expect(html).not.toContain('href="#equipe-carte-titre"');
  });

  it("aucun « indépendant » visible, aucun prix, aucun bleu", async () => {
    const html = await rendre();
    expect(html.replace(/exercent sous leur propre statut professionnel\./, "")).not.toMatch(
      /ind[ée]pendant|freelance|apporteur d.affaires/i,
    );
    expect(html).not.toMatch(/\d\s?€|euros? HT/i);
    expect(html).not.toMatch(/class="[^"]*\b(?:bg|text|border|ring)-(?:blue|info|primary)\b/);
  });

  it("aucun « use client » ni classe bleue dans les fichiers touchés", () => {
    for (const f of [
      "src/app/[locale]/equipe/page.tsx",
      "src/app/[locale]/equipe/[slug]/contact/page.tsx",
      "src/components/equipe/hub-maquette/SectionsHub.tsx",
      "src/components/equipe/hub-maquette/CarteHub.tsx",
      "src/components/equipe/hub-maquette/HubShell.tsx",
      "src/components/equipe/libelle-role.ts",
    ]) {
      const t = lire(f);
      expect(t, f).not.toMatch(/["']use client["']/);
      expect(t, f).not.toMatch(/\b(?:bg|text|border|ring|outline)-(?:blue|info|primary)\b/);
    }
  });

  it("la couleur du rôle ne colore jamais le fond d'une carte de personne", () => {
    const t = lire("src/components/equipe/hub-maquette/SectionsHub.tsx");
    // Le fond d'une carte dit la personne (classe f / m d'après l'accord) ; le rôle ne colore que sa pastille.
    expect(t).toContain("data-palette");
    expect(t).toContain('className={`pc ${feminin ? "f" : "m"}`}');
    expect(t).not.toMatch(/jetonsDe|--color-role-/);
  });

  it("cible tactile de 44 px pour chaque point de la surcouche de la carte", () => {
    const css = lire("src/components/equipe/hub-maquette/hub-maquette.css");
    expect(css).toMatch(/\.hubm \.dot\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px/);
  });

  it("mouvement : la carte de personne ne bouge que si le visiteur ne l'a pas coupé", () => {
    const css = lire("src/components/equipe/hub-maquette/hub-maquette.css");
    expect(css).toMatch(
      /prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.hubm \.pc\s*\{\s*transition/,
    );
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce\)[^}]*\{[^}]*animation:\s*none/);
    expect(lire("src/components/equipe/hub-maquette/SectionsHub.tsx")).not.toMatch(
      /transition|animate-|duration-/,
    );
  });
});
