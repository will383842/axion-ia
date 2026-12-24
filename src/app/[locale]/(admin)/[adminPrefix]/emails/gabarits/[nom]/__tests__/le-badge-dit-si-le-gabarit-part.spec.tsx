// I0b-S1 — l'en-tête d'un gabarit et la liste disent s'il part réellement.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "admin" } }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/server/email/textes-valides-lecture", () => ({
  lireEtatsTextes: async () => ({ valides: new Set(), aRevalider: new Set() }),
}));
vi.mock("@/server/email/compteurs-gabarits", () => ({
  COMPTEURS_VIDES: { envoyes: 0, echecs: 0, rebonds: 0 },
  FENETRE_COMPTEURS_JOURS: 30,
  lireCompteursGabarits: async () => null,
}));

import PageGabarit from "../page";
import PageListe from "../../page";
import { CATALOGUE, DORMANTS } from "@/server/email/apercu/catalogue";
import { TEXTES_FORMATEURS_A_VALIDER } from "@/server/email/textes-formateurs-a-valider";

const FORMATEUR = TEXTES_FORMATEURS_A_VALIDER.find(
  (t) => t.variante === undefined && CATALOGUE[t.gabarit as keyof typeof CATALOGUE].source !== null,
)!.gabarit;

async function rendre(nom: string): Promise<string> {
  const el = (await PageGabarit({
    params: Promise.resolve({ adminPrefix: "p", nom }),
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  return renderToStaticMarkup(el);
}

beforeEach(() => vi.clearAllMocks());

describe("badge d'un gabarit", () => {
  it("un gabarit que rien n'envoie : « En sommeil », jamais « Actif »", async () => {
    const html = await rendre("force-majeure-notice");
    expect(html).toContain("En sommeil");
    expect(html).not.toContain(">Actif<");
    expect(html).not.toMatch(/>\s*actif\s*</);
  });

  it("un texte aux formateurs non validé n'est pas « Actif »", async () => {
    const html = await rendre(FORMATEUR);
    expect(html).toContain("En attente de validation — rien ne part");
    expect(html).not.toMatch(/>(<span[^>]*><\/span>)?[Aa]ctif</);
  });

  it("un gabarit ordinaire est « Actif »", async () => {
    expect(await rendre("contact-confirmed")).toContain("Actif");
  });

  it("la liste compte les e-mails en sommeil et en attente à part des actifs", async () => {
    const el = (await PageListe({
      params: Promise.resolve({ adminPrefix: "p" }),
    })) as ReactElement;
    const html = renderToStaticMarkup(el).replaceAll("<!-- -->", "");
    const total = Object.keys(CATALOGUE).length;
    const attente = Number(/(\d+) en attente de validation/.exec(html)?.[1]);
    expect(attente).toBeGreaterThan(0);
    expect(html).toContain(`${DORMANTS.length} en sommeil`);
    expect(html).toContain(`${total - DORMANTS.length - attente} actifs`);
    expect(html).not.toContain("dormants");
  });
});
