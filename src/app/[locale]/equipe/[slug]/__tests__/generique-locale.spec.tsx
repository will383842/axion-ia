/**
 * LOCAL-4 (4.3) : page générique. Fiche du département lisible : la section propre à la personne suit le profil.
 * Fiche absente ou inexploitable : HTML identique à celui d'avant (aucune section, rien d'autre ne change).
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre, lireFiche } = vi.hoisted(() => ({ resoudre: vi.fn(), lireFiche: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: resoudre,
  listPublishedMembers: async () => [],
}));
vi.mock("@/lib/equipe/fiche-departement-lecture", () => ({
  lireFicheDepartementAffichee: lireFiche,
}));
vi.mock("@/lib/equipe/carte-source", () => ({ carteDesMembres: async () => null }));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)}>{children}</a>
  ),
}));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({
  ProfilCollaborateur: () => <main data-profil>profil</main>,
}));
vi.mock("@/components/equipe/TransparenceIaAuteur", () => ({ TransparenceIaAuteur: () => null }));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/equipe/hub-type/PageHubType", () => ({ PageHubType: () => null }));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({
  resoudreHubType: vi.fn(async () => null),
  hubDuMembre: vi.fn(async () => null),
}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: vi.fn(async () => false),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  buildProductMetadata: vi.fn(async () => ({})),
}));

import PublicAuthorPage from "../page";
import { SECTOR_IA_OPPORTUNITIES } from "@/content/ville-tissu-data";
import { cleSecteurDepuisLibelle } from "@/server/equipe/fiche-departement/schema";

const PROVISOIRE = {
  type: "provisoire",
  fiche: {
    slug: "marie-isere",
    prenom: "Marie",
    departementCode: "38",
    ville: null,
    signeAt: new Date("2026-12-16T08:00:00Z"),
    provisoireEnLigneAt: new Date("2026-12-16T09:00:00Z"),
  },
};

const preuve = {
  url: "https://www.insee.fr/fr/statistiques/1",
  organisme: "Insee",
  extrait: "x",
  consulteLe: "2026-12-01",
};
const ficheLisible = (n: number) => ({
  version: 1,
  code: "38",
  secteurs: SECTOR_IA_OPPORTUNITIES.slice(0, n).map((s) => ({
    cle: cleSecteurDepuisLibelle(s.labelFr),
    preuve,
  })),
  metiers: [],
  villes: [],
  chiffres: [],
});

async function html(): Promise<string> {
  resoudre.mockResolvedValue(PROVISOIRE);
  const arbre = (await PublicAuthorPage({
    params: Promise.resolve({ locale: "fr", slug: "marie-isere" }),
  })) as ReactNode;
  return renderToStaticMarkup(<>{arbre}</>);
}

beforeEach(() => vi.clearAllMocks());

describe("page générique : contenu propre à la personne", () => {
  it("fiche lisible : la section suit le profil, avec le prénom et le lien vers le département", async () => {
    lireFiche.mockResolvedValue(ficheLisible(5));
    const h = await html();
    expect(h).toContain("data-generique-locale");
    expect(h.indexOf("data-profil")).toBeLessThan(h.indexOf("data-generique-locale"));
    expect(h).toContain("Marie");
    expect(h).toContain("Les chiffres du département");
  });

  it("fiche absente : HTML identique à celui d'avant ; avec fiche, le même HTML suivi de la seule section", async () => {
    lireFiche.mockResolvedValue(null);
    const sans = await html();
    expect(sans).not.toContain("data-generique-locale");
    expect(sans).toContain("data-profil");
    lireFiche.mockResolvedValue(ficheLisible(5));
    const avec = await html();
    expect(avec.startsWith(sans)).toBe(true);
    expect(avec.slice(sans.length).startsWith("<section")).toBe(true);
    expect(avec.slice(sans.length)).toContain("data-generique-locale");
  });

  it("fiche trop courte pour la section (moins de 2 secteurs) : identique à l'absence de fiche", async () => {
    lireFiche.mockResolvedValue(null);
    const absent = await html();
    lireFiche.mockResolvedValue(ficheLisible(1));
    expect(await html()).toBe(absent);
  });

  it("la lecture reçoit le département de la personne", async () => {
    lireFiche.mockResolvedValue(null);
    await html();
    expect(lireFiche).toHaveBeenCalledWith("38");
  });
});
