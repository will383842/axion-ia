import { afterEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({ role: "admin", journal: [] as unknown[], lectures: 0 }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: h.role } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: async (a: unknown) => {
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
      courbe: null,
      cohortes: [{ mois: "2027-01", effectif: 4, points: [{ rang: 1, etat: "masque" }] }],
      incoherences: [{ regle: "signe-sans-date", libelle: "Sans date", nombre: 1, fiches: [] }],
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
    expect(JSON.stringify(h.journal)).toContain("apporteur.pilotage_exporte");
  });
});
