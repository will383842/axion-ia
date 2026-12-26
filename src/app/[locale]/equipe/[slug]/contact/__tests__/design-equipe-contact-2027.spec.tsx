/**
 * Habillage 2027 de « Écrire à » : en-tête (portrait, prénom, fonction, lieu), repères numérotés, formulaire placé
 * avant les explications, feuille sans couleur écrite en dur. Les champs et le consentement restent ceux du composant.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { indexable } from "@/lib/equipe/__fixtures__/hub-type";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";

const etat = vi.hoisted(() => ({ resolu: null as unknown }));

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
  redirect: () => {
    throw new Error("renvoi");
  },
}));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/fr"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: "", widget: null, reset: () => undefined, blocked: false }),
}));
vi.mock("@/features/unified-contact/actions-equipe", () => ({
  submitContactEquipeAction: vi.fn(),
}));
vi.mock("@/lib/seo", () => ({
  buildProductMetadata: async () => ({}),
  SITE_URL: "https://x.invalid",
}));
vi.mock("@/server/equipe/demandes/promesse", () => ({ promesseInformation: async () => false }));
vi.mock("@/lib/equipe/repli-fiche", () => ({
  apporteurDeLaFiche: async () => "a",
  ficheApporteurSollicitable: async () => true,
  ficheEnPause: async () => false,
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  lireReperesFiche: async () => null,
  resoudreFicheEquipe: async () => etat.resolu,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: async (cle: string) => cle !== "equipe.logo_photo",
}));

import Page from "../page";

const RACINE = resolve(__dirname, "../../../../../../..");
const SLUG = "camille-lyon";
const JETON = "1a2b3c4d" + "5".repeat(24);

const membre = (sur: Partial<MembrePublic> = {}) => ({
  type: "membre",
  membre: indexable({
    slug: SLUG,
    citySlug: "lyon",
    questionnaireVersion: "v2",
    categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    ...sur,
  }),
});

async function rendre(): Promise<HTMLElement> {
  const c = document.createElement("div");
  c.innerHTML = renderToStaticMarkup(
    await Page({ params: Promise.resolve({ locale: "fr", slug: SLUG }) }),
  );
  return c;
}

const texte = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();

beforeEach(() => {
  etat.resolu = membre();
});

describe("« Écrire à » : habillage 2027", () => {
  it("en-tête : grand portrait décrit et non différé, fonction, prénom, ville", async () => {
    const tete = (await rendre()).querySelector(".eqc-tete");
    const img = tete?.querySelector("img");
    expect(img?.getAttribute("src")).toMatch(/-1024\.webp$/);
    expect(img?.getAttribute("alt")).toBe(
      "Portrait de Camille, collaboratrice Axion-IA.com à Lyon",
    );
    expect(img?.getAttribute("loading")).toBeNull();
    expect(img?.getAttribute("width")).toBeTruthy();
    expect(img?.getAttribute("height")).toBeTruthy();
    expect(texte(tete?.querySelector("h1") ?? null)).toBe("Écrire à Camille");
    expect(texte(tete?.querySelector(".eqc-fonction") ?? null)).toBe(
      "Collaboratrice · Axion-IA.com",
    );
    expect(texte(tete?.querySelector(".eqc-lieu") ?? null)).toBe("Lyon");
  });

  it("photo sans accord daté : avatar à initiales, aucune image", async () => {
    etat.resolu = membre({ photoConsentAt: null });
    const c = await rendre();
    expect(c.querySelectorAll("img")).toHaveLength(0);
    expect(c.querySelector(".eqc-arche svg")).not.toBeNull();
  });

  it("ville masquée : le département, jamais la ville", async () => {
    etat.resolu = membre({ afficherVille: false });
    const c = await rendre();
    expect(texte(c.querySelector(".eqc-lieu"))).toBe("dans le Rhône");
    expect(texte(c.querySelector(".eqc-tete"))).not.toContain("Lyon");
  });

  it("page provisoire : ni photo ni étape au nom de la personne, texte validé au-dessus des champs", async () => {
    etat.resolu = {
      type: "provisoire",
      fiche: { prenom: "Camille", ville: "Lyon", departementCode: "69" },
    };
    const c = await rendre();
    expect(c.querySelectorAll("img")).toHaveLength(0);
    expect(texte(c.querySelector(".eqc-fonction"))).toBe("Équipe · Axion-IA.com");
    expect(texte(c.querySelector(".eqc-chapo"))).toBe(
      "Votre message est reçu par l'équipe Axion-IA.com, qui vous répond.",
    );
    expect(texte(c.querySelector(".eqc-frise"))).toContain("Axion-IA.com vous répond.");
  });

  it("trois repères numérotés, dans l'ordre, sans fond de famille", async () => {
    const c = await rendre();
    const etapes = [...c.querySelectorAll(".eqc-reperes > li")];
    expect(etapes.map((e) => texte(e.querySelector(".eqc-nom")))).toEqual([
      "Vous",
      "Axion-IA.com",
      "Camille",
    ]);
    expect(etapes.map((e) => texte(e.querySelector("b")))).toEqual(["1", "2", "3"]);
    expect(c.querySelector("[data-palette]")).toBeNull();
  });

  it("le formulaire vient juste après l'en-tête, avec ses champs d'origine", async () => {
    const c = await rendre();
    const blocs = [...(c.querySelector(".eqc")?.children ?? [])].map((e) => e.className);
    expect(blocs).toEqual(["eqc-tete", "eqc-form", "eqc-suite", "eqc-pied"]);
    const noms = [...c.querySelectorAll("form [name]")].map((e) => e.getAttribute("name"));
    expect(noms).toEqual([
      "website",
      "nom",
      "entreprise",
      "siret",
      "email",
      "telephone",
      "rappel",
      "message",
      "consent",
    ]);
  });

  it("feuille : liée par la page, jetons seulement, ni rose ni bleu, tous les groupes visés existent", async () => {
    const c = await rendre();
    expect(
      c.querySelector('style[data-feuille="/refonte/pages/equipe-contact.css"]'),
    ).not.toBeNull();
    const css = readFileSync(
      resolve(RACINE, "public/refonte/pages/equipe-contact.css"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\s*[;,)]|rgba?\(|hsla?\(/i);
    expect(css).not.toMatch(/framboise|prune|plum|primary/);
    // La grille s'appuie sur les identifiants du formulaire : s'ils changent, elle doit suivre.
    const ids = new Set([...css.matchAll(/> #([a-z-]+)\)/g)].map((m) => m[1] as string));
    expect(ids.size).toBeGreaterThan(0);
    for (const id of ids) expect(c.querySelector(`form > div > #${id}`), id).not.toBeNull();
  });

  it("aucun JavaScript client ajouté, aucun tiret long ni émoji dans la page", () => {
    const source = readFileSync(resolve(__dirname, "../page.tsx"), "utf8");
    expect(source).not.toMatch(/["']use client["']/);
    expect(source).not.toMatch(/[\u2014\u2013]|\p{Extended_Pictographic}/u);
  });
});
