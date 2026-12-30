// La page des liens de l'e-mail : au style B nouvel espace allumé, inchangée éteint. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lien: null as unknown }));

vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireLienCompte: async () => {
    if (h.lien === "panne") throw new Error("panne");
    return h.lien;
  },
}));
vi.mock("./actions", () => ({ confirmerLienAction: vi.fn(), bloquerLienAction: vi.fn() }));

const { default: Page } = await import("./page");

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ demande: "d", signature: "s" }) }));

afterEach(() => vi.unstubAllEnvs());

describe("lien de l'e-mail de changement de compte", () => {
  it("éteint : la page d'avant, y compris sur une panne", async () => {
    h.lien = "panne";
    const html = await rendre();
    expect(html).not.toContain("data-lien-compte");
    expect(html).toContain("Ce lien ne fonctionne plus.");
  });

  it("allumé : une panne ne déclare pas le lien mort", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.lien = "panne";
    const html = await rendre();
    expect(html).toContain("Un souci technique.");
    expect(html).not.toContain("ne fonctionne plus");
  });

  it("allumé : confirmer montre la fin du compte, bloquer son bouton", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.lien = { action: "confirmer", fin4: "4821" };
    const c = await rendre();
    expect(c).toContain("data-lien-compte");
    expect(c).toContain("4821");
    expect(c).toContain("Oui, je confirme");
    h.lien = { action: "bloquer" };
    expect(await rendre()).toContain("bloquer");
  });
});
