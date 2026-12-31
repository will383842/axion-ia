/** « Écrire à », habillage 2027 : en-tête, deux colonnes, repères numérotés ; champs et consentements intacts. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { indexable } from "@/lib/equipe/__fixtures__/hub-type";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
  redirect: () => {
    throw new Error("renvoi");
  },
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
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
const { resoudre } = vi.hoisted(() => ({ resoudre: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  lireReperesFiche: async () => null,
  resoudreFicheEquipe: resoudre,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/lib/equipe/repli-fiche", () => ({
  apporteurDeLaFiche: async () => "a",
  ficheApporteurSollicitable: async () => true,
  ficheEnPause: async () => false,
}));

import Page, { generateMetadata } from "../page";

const jeton = "1a2b3c4d" + "5".repeat(24);
const css = readFileSync(
  join(process.cwd(), "public/refonte/pages/equipe-contact.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

async function rendre(): Promise<HTMLElement> {
  const c = document.createElement("div");
  c.innerHTML = renderToStaticMarkup(
    await Page({ params: Promise.resolve({ locale: "fr", slug: "camille-lyon" }) }),
  );
  return c;
}

let c: HTMLElement;
beforeAll(async () => {
  resoudre.mockResolvedValue({
    type: "membre",
    membre: indexable({
      slug: "camille-lyon",
      photoUrl1024: `/api/equipe/photo/${jeton}/1024`,
      photoUrl256: `/api/equipe/photo/${jeton}/256`,
    }),
  });
  c = await rendre();
});

describe("« Écrire à », habillage 2027", () => {
  it("en-tête : portrait décrit, prénom, fonction et ville", () => {
    const tete = c.querySelector(".eqc-tete");
    expect(tete?.querySelector("h1")?.textContent).toBe("Écrire à Camille");
    expect(tete?.querySelector(".eqc-role")?.textContent).toMatch(/· Axion-IA\.com$/);
    expect(tete?.querySelector(".eqc-lieu")?.textContent).toBe("Lyon");
    expect(tete?.querySelector("img")?.getAttribute("alt")).toMatch(/^Portrait de Camille/);
    // Grand portrait à l'ordinateur seulement : le téléphone garde la vignette de 256 px.
    const grandes = [...(tete?.querySelectorAll("source[media]") ?? [])];
    expect(grandes).toHaveLength(2);
    for (const s of grandes) expect(s.getAttribute("srcset")).toContain("1024w");
  });

  it("ordre de lecture : en-tête, formulaire, puis repères et suite", () => {
    const blocs = [...(c.querySelector(".eqc-grille")?.children ?? [])].map((e) => e.className);
    expect(blocs).toEqual(["eqc-tete", "eqc-form", "eqc-suite"]);
  });

  it("trois repères dans l'ordre, chiffres posés par la feuille et non lus", () => {
    const lis = c.querySelectorAll('ol[aria-label="Mise en relation"] > li');
    expect([...lis].map((e) => e.textContent)).toEqual(["Vous", "Axion-IA.com", "Camille"]);
    expect(css).toContain('content: counter(eqc) / "";');
  });

  it("les champs, leurs noms et leur ordre ne changent pas ; la mise en page les retrouve", () => {
    const noms = [...c.querySelectorAll("form [name]")].map((e) => e.getAttribute("name"));
    expect(noms).toEqual([
      "ax_reserve",
      "nom",
      "entreprise",
      "siret",
      "email",
      "telephone",
      "rappel",
      "message",
      "consent",
    ]);
    // Chaque champ visé par la feuille existe, enfant direct d'un bloc du formulaire.
    const vises = new Set([...css.matchAll(/#(ecrire-[a-z]+)/g)].map((m) => m[1]));
    expect(vises.size).toBe(5);
    for (const id of vises) expect(c.querySelector(`form > div > #${id}`), id).not.toBeNull();
  });

  it("page provisoire : avatar, sous-titre validé juste au-dessus du formulaire, pas dans l'en-tête", async () => {
    resoudre.mockResolvedValueOnce({
      type: "provisoire",
      fiche: { prenom: "Camille", ville: null, departementCode: "69" },
    });
    const p = await rendre();
    const phrase = "Votre message est reçu par l'équipe Axion-IA.com, qui vous répond.";
    expect(p.querySelector(".eqc-tete img")).toBeNull();
    expect(p.querySelector(".eqc-tete")?.textContent).not.toContain(phrase);
    expect(p.querySelector(".eqc-form")?.firstElementChild?.textContent).toBe(phrase);
    expect(p.querySelector(".eqc-lieu")?.textContent).toBe("Rhône");
  });

  it("image de partage : celle de la fiche si publiée, aucune adresse dédiée si provisoire", async () => {
    const lire = async () =>
      JSON.stringify(
        await generateMetadata({ params: Promise.resolve({ locale: "fr", slug: "camille-lyon" }) }),
      );
    expect(await lire()).toContain("/api/og/equipe/camille-lyon");
    resoudre.mockResolvedValueOnce({
      type: "provisoire",
      fiche: { prenom: "Camille", ville: null, departementCode: "69" },
    });
    const provisoire = await lire();
    expect(provisoire).toContain("/fr/equipe/camille-lyon/contact");
    expect(provisoire).not.toContain("/api/og/equipe/");
  });

  it("feuille : règles sous .eqc, jetons seuls, ni rose ni bleu", () => {
    expect(c.querySelector('style[data-feuille="/refonte/pages/equipe-contact.css"]')).toBeTruthy();
    const selecteurs = [...css.matchAll(/([^{};]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((s) => !s.startsWith("@"));
    expect(selecteurs.length).toBeGreaterThan(30);
    for (const s of selecteurs) expect(s).toMatch(/^\.p27 \.(eql\.)?eqc[\s.>]?/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b(?!-)|rgba?\(/i);
    expect(css).not.toMatch(/framboise|rose|prune|primary|info/);
  });
});
