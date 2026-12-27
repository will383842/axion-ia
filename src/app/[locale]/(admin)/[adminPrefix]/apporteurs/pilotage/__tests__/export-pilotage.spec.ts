import { afterEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  role: "admin",
  journal: [] as unknown[],
  lectures: 0,
  panne: false,
  vide: false,
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: h.role } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: async (a: unknown) => {
        if (h.panne) throw new Error("journal muet");
        h.journal.push(a);
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/console/pilotage/lecture", () => ({
  lirePilotage: async () => {
    h.lectures += 1;
    return {
      recrutement: null,
      activite: null,
      courbe: [{ cle: "2027-03", libelle: "mars", cents: 1250 }],
      cohortes: h.vide
        ? []
        : [{ mois: "2027-01", effectif: 4, points: [{ rang: 1, etat: "masque" }] }],
      incoherences: h.vide
        ? []
        : [{ regle: "signe-sans-date", libelle: "Sans date", nombre: 1, fiches: [] }],
    };
  },
}));

import { GET } from "../export/route";

const appeler = () => {
  const url = new URL("https://exemple.test/x?periode=mois");
  return GET(Object.assign(new Request(url), { nextUrl: url }) as unknown as NextRequest, {
    params: Promise.resolve({ locale: "fr", adminPrefix: "console" }),
  });
};

afterEach(() => {
  vi.unstubAllEnvs();
  h.role = "admin";
  h.panne = false;
  h.vide = false;
  h.journal.length = 0;
  h.lectures = 0;
});

describe("export du pilotage", () => {
  it("éteint : introuvable, rien n'est lu", async () => {
    expect((await appeler()).status).toBe(404);
    expect(h.lectures).toBe(0);
  });

  it.each(["reader", "editor"])("« %s » : refusé, rien n'est lu ni noté", async (role) => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.role = role;
    expect((await appeler()).status).toBe(403);
    expect(h.lectures + h.journal.length).toBe(0);
  });

  it("des nombres, inscrits au journal avant l'envoi", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    const reponse = await appeler();
    const texte = await reponse.text();
    expect(texte).toContain("2027-01 : actifs au mois +1 (%);masqué");
    expect(texte).toContain("Incohérences;Sans date;1");
    expect(texte).toContain("non mesuré");
    expect(texte).toContain("Période;Du;");
    expect(texte).toContain('Versé par mois (euros HT);2027-03;"12,50"');
    expect(JSON.stringify(h.journal)).toContain("apporteur.pilotage_exporte");
  });

  it("rien à signaler : le fichier le dit, au lieu de se taire", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.vide = true;
    const texte = await (await appeler()).text();
    expect(texte).toContain("Incohérences;Aucun écart;0");
    expect(texte).toContain("Groupes de départ;Aucun contrat signé;0");
  });

  it("journal en panne : aucun fichier ne part", async () => {
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.panne = true;
    await expect(appeler()).rejects.toThrow("journal muet");
  });
});
