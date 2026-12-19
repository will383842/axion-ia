import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: null as unknown, donnees: null as unknown }));

vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/queue/lib/trace-memoire", () => ({
  lireTraceAffichage: async () => h.donnees,
}));

import MonitoringPage from "./page";
import { BlocTachesDeFond } from "./BlocTachesDeFond";

const params = Promise.resolve({ locale: "fr", adminPrefix: "gestion" });

describe("monitoring : garde d'accès", () => {
  beforeEach(() => {
    h.session = null;
    h.donnees = null;
  });

  it("sans session : redirigé vers la connexion, rien n'est lu", async () => {
    await expect(MonitoringPage({ params })).rejects.toThrow("REDIRECT:/fr/gestion/login");
  });

  it("avec session et sans donnée : « Aucune mesure disponible », pas d'erreur de page", async () => {
    h.session = { user: { id: "u" } };
    const html = renderToStaticMarkup(await MonitoringPage({ params }));
    expect(html).toContain("Programme des tâches de fond");
    expect(html).toContain("Aucune mesure disponible");
    expect(html).toContain("/fr/gestion/content-gen/jobs?status=failed");
  });
});

describe("BlocTachesDeFond", () => {
  it("sans donnée : jamais de zéro trompeur", () => {
    const html = renderToStaticMarkup(<BlocTachesDeFond donnees={null} />);
    expect(html).toContain("Aucune mesure disponible");
    expect(html).not.toMatch(/0 Mo/);
  });

  it("avec données : mémoire, limite, âge et verdicts en français", () => {
    const html = renderToStaticMarkup(
      <BlocTachesDeFond
        donnees={{
          ageS: 42,
          mesure: {
            t: "2026-12-19T03:00:00.000Z",
            rss: 500 * 1048576,
            heapUsed: 1,
            heapTotal: 1,
            external: 1,
            heapLimit: 1,
            cgCourant: 900 * 1048576,
            cgMax: 1024 * 1048576,
            cgBrut: false,
            oomKill: null,
            files: [],
          },
          redemarrages: [
            {
              t: "2026-12-19T02:00:00.000Z",
              type: "tue-memoire-haute",
              verdict: "tué sans trace, mémoire proche de la limite",
              detail: null,
              ageTraceS: 5,
              mesure: null,
            },
          ],
        }}
      />,
    );
    expect(html).toContain("900 Mo");
    expect(html).toContain("1");
    expect(html).toContain("il y a 42 s");
    expect(html).toContain("tué sans trace, mémoire proche de la limite");
    expect(html).toContain("la mémoire était presque pleine");
  });
});
