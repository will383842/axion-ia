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

  const mesureBase = {
    t: "2026-12-19T03:00:00.000Z",
    rss: 700 * 1048576,
    heapUsed: 600 * 1048576,
    heapTotal: 650 * 1048576,
    external: 1,
    heapLimit: 640 * 1048576,
    cgCourant: 900 * 1048576,
    cgMax: 1024 * 1048576,
    cgBrut: false,
    oomKill: null,
  };

  it("ligne de détail : tas, mémoire totale, conteneur et files, pour la mesure et le redémarrage", () => {
    const html = renderToStaticMarkup(
      <BlocTachesDeFond
        donnees={{
          ageS: 5,
          mesure: { ...mesureBase, files: ["emails", "visio"] },
          redemarrages: [
            {
              t: "2026-12-19T02:00:00.000Z",
              type: "tas-plein",
              verdict: "tas V8 plein",
              detail: null,
              ageTraceS: 5,
              mesure: { ...mesureBase, files: ["visio"] },
            },
          ],
        }}
      />,
    );
    expect(html).toContain("Mémoire de travail du programme : 600 Mo sur 640 Mo");
    expect(html).toContain("mémoire totale du programme : 700 Mo");
    expect(html).toMatch(/mémoire du conteneur : 900 Mo sur 1\s024 Mo/);
    expect(html).toContain("files en cours : emails, visio");
    expect(html).toContain("Dernière mesure avant l&#x27;arrêt");
    expect(html).toContain("files en cours : visio");
  });

  it("files vides : « aucune file en cours »", () => {
    const html = renderToStaticMarkup(
      <BlocTachesDeFond
        donnees={{ ageS: 5, mesure: { ...mesureBase, files: [] }, redemarrages: [] }}
      />,
    );
    expect(html).toContain("aucune file en cours");
  });

  it("files absent (ancienne trace sans ce champ) : pas d'erreur, « aucune file en cours »", () => {
    // `files` volontairement absent : le type l'exige, la donnée stockée peut ne pas l'avoir.
    const html = renderToStaticMarkup(
      <BlocTachesDeFond donnees={{ ageS: 5, mesure: mesureBase as never, redemarrages: [] }} />,
    );
    expect(html).toContain("aucune file en cours");
  });

  it("sans mesure : aucune ligne de détail, ni pour la mesure ni pour le redémarrage", () => {
    const html = renderToStaticMarkup(
      <BlocTachesDeFond
        donnees={{
          ageS: null,
          mesure: null,
          redemarrages: [
            {
              t: "2026-12-19T02:00:00.000Z",
              type: "sigterm",
              verdict: "arrêt demandé",
              detail: null,
              ageTraceS: null,
              mesure: null,
            },
          ],
        }}
      />,
    );
    expect(html).not.toContain("Mémoire de travail du programme");
    expect(html).not.toContain("taches-fond-mesure-detail");
    expect(html).not.toContain("taches-fond-redemarrage-detail");
  });
});
