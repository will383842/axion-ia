/**
 * Lot 2 : fil d'Ariane de la fiche. Hub du type INDEXABLE (N ≥ 2) : 4 niveaux (affichage ET JSON-LD) et un
 * lien vers le hub. Interrupteur éteint ou hub non indexable : 3 niveaux, aucun lien (comportement d'avant).
 */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre, hubDu } = vi.hoisted(() => ({ resoudre: vi.fn(), hubDu: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: resoudre,
  lireReperesFiche: vi.fn(async () => null),
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({
  resoudreHubType: vi.fn(async () => null),
  hubDuMembre: hubDu,
}));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({ ProfilCollaborateur: () => null }));
vi.mock("@/components/equipe/TransparenceIaAuteur", () => ({ TransparenceIaAuteur: () => null }));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/equipe/hub-type/PageHubType", () => ({ PageHubType: () => null }));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: vi.fn(async () => false),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: vi.fn(),
}));
vi.mock("@/lib/seo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seo")>()),
  buildProductMetadata: vi.fn(async () => ({})),
}));

import PublicAuthorPage from "../page";
import { HeroCollaborateur } from "@/components/equipe/HeroCollaborateur";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe/regles";

const D = new Date("2026-11-01T10:00:00Z");
const membre = {
  slug: "camille",
  category: "apporteur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Apporteuse",
  headline: "Camille met en relation les dirigeants de TPE avec Axion-IA.com.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: ["Anglais"],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "reelle",
  photoUrl256: "/api/equipe/photo/j/256",
  photoUrl1024: "/api/equipe/photo/j/1024",
  photoAlt: null,
  photoConsentAt: D,
  linkedinConsentAt: null,
  publishedAt: D,
  updatedAt: D,
};

const HUB = { hubSlug: "mise-en-relation", type: { libellePublic: "Mise en relation" } };

function trouver(n: ReactNode, nom: string): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(n)) {
    for (const e of n) {
      const r = trouver(e, nom);
      if (r) return r;
    }
    return null;
  }
  if (!isValidElement(n)) return null;
  const el = n as ReactElement<Record<string, unknown>>;
  if ((el.type as { name?: string }).name === nom) return el;
  return trouver(el.props["children"] as ReactNode, nom);
}

async function rendreFiche() {
  resoudre.mockResolvedValue({ type: "membre", membre });
  const arbre = (await PublicAuthorPage({
    params: Promise.resolve({ locale: "fr", slug: "camille" }),
  })) as ReactNode;
  const profil = trouver(arbre, "ProfilCollaborateur");
  const graphe = trouver(arbre, "JsonLdGraph");
  const fil = (graphe?.props["schemas"] as Array<Record<string, unknown>>).find(
    (n) => n["@type"] === "BreadcrumbList",
  );
  const noms =
    (fil?.["itemListElement"] as Array<{ position: number; name: string; item: string }>) ?? [];
  return { profil, noms };
}

function heroHtml(hub?: { href: string; libelle: string }): string {
  const { fiche, contenu } = ficheDepuisMembre(membre as never);
  const publique = fichePublique(fiche)!;
  return renderToStaticMarkup(
    <HeroCollaborateur fiche={publique} contenu={contenu} filAriane {...(hub ? { hub } : {})} />,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("fil d'Ariane de la fiche et hub du type", () => {
  it("interrupteur éteint ou hub non indexable (hubDuMembre = null) : 3 niveaux, aucun lien", async () => {
    hubDu.mockResolvedValue(null);
    const { profil, noms } = await rendreFiche();
    expect(profil?.props["hub"]).toBeUndefined();
    expect(noms.map((n) => n.name)).toEqual(["Accueil", "Équipe", "Camille"]);
    const html = heroHtml();
    expect(html).not.toContain("Voir les autres collaborateurs");
    expect((/<nav[^>]*>.*?<\/nav>/s.exec(html)?.[0].match(/<li/g) ?? []).length).toBe(3);
  });

  it("hub indexable : 4 niveaux en JSON-LD, positions 1 à 4 dans l'ordre", async () => {
    hubDu.mockResolvedValue(HUB);
    const { profil, noms } = await rendreFiche();
    expect(profil?.props["hub"]).toEqual({
      href: "/equipe/mise-en-relation",
      libelle: "Mise en relation",
    });
    expect(noms.map((n) => [n.position, n.name])).toEqual([
      [1, "Accueil"],
      [2, "Équipe"],
      [3, "Mise en relation"],
      [4, "Camille"],
    ]);
    expect(new URL(noms[2]!.item).pathname).toBe("/fr/equipe/mise-en-relation");
    expect(new URL(noms[3]!.item).pathname).toBe("/fr/equipe/camille");
  });

  it("hub indexable : 4 niveaux à l'affichage et lien vers le hub", () => {
    const html = heroHtml({ href: "/equipe/mise-en-relation", libelle: "Mise en relation" });
    expect((/<nav[^>]*>.*?<\/nav>/s.exec(html)?.[0].match(/<li/g) ?? []).length).toBe(4);
    expect(html.indexOf("Équipe")).toBeLessThan(html.indexOf("Mise en relation"));
    expect(html).toContain('href="/equipe/mise-en-relation"');
    expect(html).toContain("Voir les autres collaborateurs de l&#x27;équipe");
  });
});
