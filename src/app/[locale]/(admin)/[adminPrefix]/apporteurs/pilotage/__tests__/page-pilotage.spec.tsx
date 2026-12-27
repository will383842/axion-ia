import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const h = vi.hoisted(() => ({
  vue: null as unknown,
  lectures: 0,
  role: "reader",
  options: null as unknown,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role, peutEcrire: false }),
}));
vi.mock("@/features/apporteurs-reseau/console/pilotage/lecture", () => ({
  lirePilotage: async (_p: unknown, _m: unknown, options: unknown) => {
    h.options = options;
    h.lectures += 1;
    return h.vue;
  },
}));

import PilotagePage from "../page";

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await PilotagePage({
      params: Promise.resolve({ adminPrefix: "console" }),
      searchParams: Promise.resolve(sp),
    }),
  );

afterEach(() => vi.unstubAllEnvs());

describe("page de pilotage", () => {
  it("éteinte : page introuvable, rien n'est lu", async () => {
    h.lectures = 0;
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lectures).toBe(0);
  });

  it("allumée : chiffres, définitions, « trop peu de cas »", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    const peu = { cas: 1, valeur: null };
    h.vue = {
      recrutement: null,
      activite: {
        actifs: 1,
        ventesHtCents: 12_300,
        premiersCa: 1,
        delaiJours: peu,
        venteMoyenneHtCents: peu,
        verseCents: -500,
        verseMoyenCents: peu,
      },
      courbe: [{ cle: "2027-03", libelle: "mars", cents: 0 }],
      cohortes: [
        { mois: "2027-01", effectif: 4, points: [{ rang: 1, etat: "masque" }] },
        { mois: "2026-08", effectif: 1, points: [] },
      ],
      incoherences: [],
    };
    const html = await rendre();
    expect(html).toContain("Apporteurs actifs");
    expect(html).toContain("Au moins 1 € de vente");
    expect(html).toContain("Trop peu de cas pour conclure");
    expect(html).toContain("moins 5");
    expect(html).toContain("non mesuré");
    expect(html).not.toContain("Dates illisibles");
    expect(html).toContain("Contrats de janvier 2027");
    expect(html).toContain("Contrats d&#x27;août 2026");
    expect(html).toContain("taux masqué");
    expect(html).not.toContain("taux masqué (");
    expect(html).toContain("Aucun écart");
    // Lecteur : les noms ne sont pas demandés, l'export ne lui est pas proposé.
    expect(h.options).toEqual({ avecNoms: false });
    expect(html).not.toContain("pilotage/export");
  });

  it("rôle qui ouvre les fiches : nom, lien et export", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.role = "admin";
    h.vue = {
      recrutement: null,
      activite: null,
      courbe: null,
      cohortes: null,
      incoherences: [
        {
          regle: "versee-sans-autofacture",
          libelle: "Commission versée sans autofacture",
          nombre: 2,
          fiches: [{ id: "abc", nom: "Nom Fictif" }],
        },
      ],
    };
    const html = await rendre();
    h.role = "reader";
    expect(h.options).toEqual({ avecNoms: true });
    expect(html).toContain('href="/fr/console/apporteurs/abc"');
    expect(html).toContain("Nom Fictif");
    expect(html).toContain("pilotage/export?periode=mois");
    expect(html).not.toContain("Des nombres seulement");
  });

  it("les dates ont leur propre formulaire, qui demande toujours la période « libre »", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.vue = {
      recrutement: null,
      activite: null,
      courbe: null,
      cohortes: null,
      incoherences: null,
    };
    const formulaires = (await rendre()).match(/<form[\s\S]*?<\/form>/g) ?? [];
    expect(formulaires).toHaveLength(2);
    expect(formulaires[0]).toContain('<select name="periode"');
    expect(formulaires[0]).not.toContain('type="date"');
    expect(formulaires[1]).toContain('<input type="hidden" name="periode" value="libre"/>');
    expect(formulaires[1]).toContain('name="du"');
    expect(formulaires[1]).toContain('name="au"');
  });

  it("dates à l'envers : le dire", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.vue = {
      recrutement: null,
      activite: null,
      courbe: null,
      cohortes: null,
      incoherences: null,
    };
    expect(await rendre({ periode: "libre", du: "2027-02-02", au: "2027-02-01" })).toContain(
      "Dates illisibles",
    );
  });
});
