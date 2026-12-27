import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { trouver } = vi.hoisted(() => ({ trouver: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findFirst: trouver } } }));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (cible: string) => {
    throw new Error(`NEXT_REDIRECT ${cible}`);
  },
}));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireTextesEnVigueur: vi.fn(async () => ({})) }));
const { interrupteur } = vi.hoisted(() => ({ interrupteur: vi.fn(async () => false) }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { contactPage: "equipe.contact_page" },
  interrupteurEquipeActif: interrupteur,
}));
vi.mock("@/lib/seo", () => ({ buildProductMetadata: vi.fn(async () => ({ description: "d" })) }));
vi.mock("@/components/equipe/FicheAvecPalette", () => ({
  FicheAvecPalette: (p: { children: unknown }) => p.children,
}));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({
  ProfilCollaborateur: (p: { contactPage?: boolean }) => `contactPage=${p.contactPage}`,
}));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/lib/seo/collaborateur-jsonld", () => ({ buildGrapheCollaborateur: () => [] }));
vi.mock("@/lib/equipe/palette", () => ({ paletteDe: () => "x" }));
const apercu = vi.hoisted(() => ({
  ficheApercuDepuisMembre: vi.fn(() => ({
    fiche: { slug: "julie", nom: "Julie" },
    contenu: { titreSeo: "Julie · Axion-IA.com", metaDescription: "m" },
  })),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-apercu", () => apercu);

import { creerJetonApercu, DUREE_JETON_APERCU_MS } from "@/lib/equipe/apercu-signe";

import Page, { generateMetadata } from "../page";

const params = Promise.resolve({ locale: "fr", slug: "julie" });
const q = (apercu?: string) => Promise.resolve(apercu ? { apercu } : {});
const NOINDEX = { index: false, follow: false };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "k".repeat(40));
  trouver.mockResolvedValue({ id: "m1", slug: "julie", categoryAnswers: {} });
});

// Change le dernier chiffre hexadécimal de la signature : toujours différent de l original (jamais valide par hasard).
const falsifier = (t: string) => `${t.slice(0, -1)}${t.endsWith("0") ? "1" : "0"}`;

describe("aperçu signé /fr/equipe/<slug>?apercu=", () => {
  it("jeton valide : page rendue pour une fiche non publiée (a_valider), noindex", async () => {
    const t = creerJetonApercu("m1")!;
    await expect(Page({ params, searchParams: q(t) })).resolves.toBeTruthy();
    // La lecture ne filtre PAS sur le statut : une fiche non publiée est servie.
    expect(JSON.stringify(trouver.mock.calls[0]![0].where)).not.toContain("publie");
    const m = await generateMetadata({ params, searchParams: q(t) });
    expect(m.robots).toEqual(NOINDEX);
    expect(m.title).toEqual({ absolute: "Julie · Axion-IA.com" });
  });
  it.each([true, false])("transmet le réglage de la page de contact (%s)", async (actif) => {
    interrupteur.mockResolvedValue(actif);
    const page = await Page({ params, searchParams: q(creerJetonApercu("m1")!) });
    expect(interrupteur).toHaveBeenCalledWith("equipe.contact_page");
    expect(renderToStaticMarkup(page)).toContain(`contactPage=${actif}`);
  });
  it.each([
    ["absent", () => undefined],
    ["falsifié", () => falsifier(creerJetonApercu("m1")!)],
    ["d'une autre fiche", () => creerJetonApercu("autre")!],
    ["expiré", () => creerJetonApercu("m1", Date.now() - DUREE_JETON_APERCU_MS - 5000)!],
  ])("jeton %s : renvoi 307 vers la fiche et métadonnées noindex", async (_n, fabriquer) => {
    const t = fabriquer();
    await expect(Page({ params, searchParams: q(t) })).rejects.toThrow(
      "NEXT_REDIRECT /fr/equipe/julie",
    );
    expect((await generateMetadata({ params, searchParams: q(t) })).robots).toEqual(NOINDEX);
  });
  it("sans secret : renvoi vers la fiche même avec un jeton", async () => {
    const t = creerJetonApercu("m1")!;
    vi.stubEnv("AUTH_SECRET", "");
    await expect(Page({ params, searchParams: q(t) })).rejects.toThrow(
      "NEXT_REDIRECT /fr/equipe/julie",
    );
  });
});
