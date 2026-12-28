/** « Commissions à verser » : le retard lu sur les échéances remplace le calcul en jours. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lire = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-console-v10", () => ({
  consoleV10Active: () => true,
}));
vi.mock("@/server/admin/apporteurs-complement-a-traiter", async (original) => ({
  ...(await original<typeof import("@/server/admin/apporteurs-complement-a-traiter")>()),
  lireComplementATraiter: lire,
}));
vi.mock("@/server/admin/apporteurs-compteurs-a-traiter", async (original) => {
  const vrai = await original<typeof import("@/server/admin/apporteurs-compteurs-a-traiter")>();
  return {
    ...vrai,
    compteursATraiter: async () =>
      Object.fromEntries(
        vrai.CLES_FILES_A_TRAITER.map((cle) => [cle, { cle, compte: 1, filtre: "" }]),
      ),
  };
});

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/a-traiter/page";

const ligne = async (age: number, enRetard?: boolean) => {
  lire.mockResolvedValue({
    ajouts: [],
    ages: { "a-verser": new Date(Date.now() - age * 86_400_000) },
    ...(enRetard === undefined ? {} : { versementEnRetard: enRetard }),
  });
  const html = renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ locale: "fr", adminPrefix: "p" }),
      searchParams: Promise.resolve({}),
    } as never),
  );
  return html.match(/<li data-ligne="a-verser".*?<\/li>/)?.[0] ?? "";
};

describe("à traiter : commissions à verser", () => {
  beforeEach(() => lire.mockReset());
  afterEach(() => vi.unstubAllEnvs());

  it("allumé : la page demande les échéances et les suit, dans les deux sens", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    expect(await ligne(11, true)).toContain("Le plus ancien : 11 j · en retard");
    expect(lire.mock.calls[0]![2]).toMatchObject({ echeances: true });
    expect(await ligne(38, false)).not.toContain("en retard");
  });
  it("éteint : 30 jours, comme avant, et rien n'est demandé", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    expect(await ligne(30)).not.toContain("en retard");
    expect(await ligne(31)).toContain("en retard");
    expect(lire.mock.calls[0]![2]).not.toHaveProperty("echeances");
  });
});
