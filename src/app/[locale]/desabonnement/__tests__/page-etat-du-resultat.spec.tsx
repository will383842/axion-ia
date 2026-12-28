// Après le POST, l'onglet, le titre et le texte disent l'état : fait, ou rien d'enregistré.

import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

let nouvelle = false;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("@/lib/seo", () => ({
  buildProductMetadata: async (p: { title: string }) => ({ title: p.title }),
}));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => nouvelle }));
vi.mock("@/components/layout/Section", () => ({
  Section: (p: {
    title?: string;
    titleEm?: string;
    description?: string;
    children?: ReactNode;
  }) => (
    <section>
      {p.title ? (
        <h1>
          {p.title} {p.titleEm}
        </h1>
      ) : null}
      <p>{p.description}</p>
      {p.children}
    </section>
  ),
}));
vi.mock("@/components/layout/Container", () => ({
  Container: (p: { children?: ReactNode }) => <div>{p.children}</div>,
}));
vi.mock("@/components/marketing/Cta", () => ({ Cta: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/pages-2027/donnees/GabaritDonnees", () => ({
  PageDonnees2027: (p: { children: ReactNode }) => <div>{p.children}</div>,
  HeroDonnees2027: (p: {
    titre: { avant?: string; accent?: string };
    intro: string;
    introTel?: string;
    chiffres?: ReadonlyArray<{ legende: string }>;
  }) => (
    <header>
      <h1>
        {p.titre.avant}
        {p.titre.accent}
      </h1>
      <p>{p.intro}</p>
      <p>{p.introTel}</p>
      {p.chiffres?.map((c) => (
        <span key={c.legende}>{c.legende}</span>
      ))}
    </header>
  ),
  Statut2027: (p: { titre: string; ton: string; children?: ReactNode }) => (
    <div role={p.ton === "ko" ? "alert" : "status"}>
      <h2>{p.titre}</h2>
      {p.children}
    </div>
  ),
  VoirAussi2027: () => null,
}));

import DesabonnementPage, { generateMetadata } from "../page";

type Recherche = Record<string, string>;
const props = (searchParams: Recherche) => ({
  params: Promise.resolve({ locale: "fr" }),
  searchParams: Promise.resolve(searchParams),
});
const titreOnglet = async (s: Recherche) => String((await generateMetadata(props(s))).title);
const rendre = async (s: Recherche) =>
  renderToStaticMarkup(await DesabonnementPage(props(s))).replace(/&#x27;/g, "'");

const SUCCES = /c'est fait|confirmé|vous ne recevrez plus/i;

describe.each([false, true])("résultat de la désinscription (v2027 : %s)", (v2027) => {
  it("opposition réussie : onglet et texte disent que c'est fait, sans promettre trop", async () => {
    nouvelle = v2027;
    const s = { status: "ok", already: "0", objet: "opposition" };
    expect(await titreOnglet(s)).toMatch(/^C'est fait/);
    const html = await rendre(s);
    expect(html).toMatch(/<h1>C['’]est fait/);
    expect(html).toContain("sollicitations commerciales");
    expect(html).toContain("continuent d'arriver");
    expect(html).not.toContain("Vous ne recevrez plus nos communications");
    expect(html).not.toContain("pour confirmer");
    expect(html).toContain('role="status"');
  });

  it.each(["invalid_token", "missing_token", "internal"])(
    "échec %s : rien d'enregistré, comment recommencer, aucun mot de réussite",
    async (reason) => {
      nouvelle = v2027;
      const s = { status: "fail", reason };
      const onglet = await titreOnglet(s);
      expect(onglet).toMatch(/^Demande non enregistrée/);
      const html = await rendre(s);
      expect(html).toMatch(/<h1>Demande non enregistrée/);
      expect(html).toContain("rouvrez le lien");
      expect(html).toContain('role="alert"');
      expect(html).not.toMatch(SUCCES);
      expect(html).not.toContain("vous ne recevez plus rien");
    },
  );

  it("sans résultat : titre d'origine, et les titres d'état tiennent en 60 caractères", async () => {
    nouvelle = v2027;
    expect(await titreOnglet({})).toBe("Désabonnement · Axion-IA.com");
    for (const s of [{ status: "ok" }, { status: "ok", objet: "opposition" }, { status: "fail" }]) {
      expect((await titreOnglet(s)).length).toBeLessThanOrEqual(60);
    }
  });
});
