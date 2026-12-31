/** La page « Sécurité » : des comptes, et jamais une bonne nouvelle sans preuve. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<{ action: string; changes: unknown; createdAt: Date }>,
  panne: false,
  version: null as unknown,
  passage: null as unknown,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      findMany: async ({ where }: { where: { action: string | { in: string[] } } }) => {
        if (h.panne) throw new Error("base");
        const actions = typeof where.action === "string" ? [where.action] : where.action.in;
        return h.lignes.filter((l) => actions.includes(l.action));
      },
      findFirst: async ({ where }: { where: { action: string } }) => {
        if (h.panne) throw new Error("base");
        return (
          h.lignes
            .filter((l) => l.action === where.action)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null
        );
      },
    },
  },
}));
vi.mock("@/server/careers/clamav", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/careers/clamav")>()),
  versionAntivirus: async () => h.version,
}));
vi.mock("../analyse-anciens", () => ({
  lireDernierPassage: async () => h.passage,
  lireBilanAnalyse: async () => ({ analyses: 3, sains: 1, infectes: 1, aRevoir: 1 }),
}));

import { peutVoirSecurite } from "@/server/auth/habilitations";
import { lireSyntheseSecurite } from "../synthese";

const maintenant = new Date("2026-12-30T12:00:00Z");
const l = (action: string, changes: unknown = {}) => ({ action, changes, createdAt: maintenant });
const lire = () => lireSyntheseSecurite(maintenant);

beforeEach(() => {
  h.lignes = [];
  h.panne = false;
  h.version = null;
  h.passage = null;
});

describe("synthèse de sécurité", () => {
  it("compte les 30 derniers jours", async () => {
    h.lignes = [
      l("auth.login.failed"),
      l("auth.login.failed", { code: "cumul", nombre: 900 }),
      l("auth.login.success", { appareilConnu: false }),
      l("auth.login.success", { appareilConnu: true }),
      l("securite.fichier.refuse", { code: "infecte" }),
      l("securite.honeypot.declenche"),
    ];
    const s = await lire();
    expect(s.connexionsRefusees).toEqual({ nombre: 1, auMoins: true });
    expect(s.appareilsNouveaux).toEqual({ nombre: 1, auMoins: false });
    expect(s.fichiersInfectes).toEqual({ nombre: 1, auMoins: false });
    expect(s.champPiege).toEqual({ nombre: 1, auMoins: false });
  });

  it("dit depuis quand chaque journal garde une trace", async () => {
    const premiere = new Date("2026-12-28T09:00:00Z");
    h.lignes = [
      l("auth.login.failed"),
      { action: "auth.login.failed", changes: {}, createdAt: premiere },
    ];
    const s = await lire();
    expect(s.depuis.connexionsRefusees).toEqual(premiere);
    expect(s.depuis.fichiersInfectes).toBeNull();
  });

  it("journal illisible : aucun zéro inventé", async () => {
    h.panne = true;
    const s = await lire();
    expect(s.connexionsRefusees).toBeNull();
    expect(s.champPiege).toBeNull();
  });

  it("antivirus muet, contrôle serveur non relié, analyse jamais lancée", async () => {
    const s = await lire();
    expect(s.signatures).toEqual({ etat: "sans-reponse" });
    expect(s.controleServeur).toBeNull();
    expect(s.analyse).toEqual({ etat: "jamais" });
  });

  it("signatures : à jour, trop vieilles, ou âge inconnu", async () => {
    h.version = { moteur: "1", signaturesLe: new Date("2026-12-30T00:00:00Z") };
    expect((await lire()).signatures.etat).toBe("recentes");
    h.version = { moteur: "1", signaturesLe: new Date("2026-12-20T00:00:00Z") };
    expect((await lire()).signatures.etat).toBe("anciennes");
    h.version = { moteur: "1", signaturesLe: null };
    expect((await lire()).signatures.etat).toBe("inconnu");
  });

  it("analyse commencée : son compte rendu", async () => {
    h.lignes = [l("securite.analyse_anciens.debut")];
    expect((await lire()).analyse).toMatchObject({ etat: "commencee", analyses: 3, aRevoir: 1 });
  });

  it("analyse commencée : le dernier passage est rendu avec ses trous", async () => {
    h.lignes = [l("securite.analyse_anciens.debut")];
    h.passage = {
      le: maintenant,
      restants: 5,
      nonLus: 5,
      illisibles: ["dossier des candidatures"],
    };
    expect((await lire()).analyse).toMatchObject({ dernierPassage: h.passage });
  });

  it("réservée au super-administrateur et à l'administrateur", () => {
    expect(["super_admin", "admin"].map(peutVoirSecurite)).toEqual([true, true]);
    for (const r of ["responsable_qualite", "secretaire", "editor", "reader", null]) {
      expect(peutVoirSecurite(r)).toBe(false);
    }
  });
});
