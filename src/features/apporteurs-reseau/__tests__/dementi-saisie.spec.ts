// « Qui le dit ? » : saisie, démenti, confirmation. La saisie ne bloque jamais le démenti, ne touche
// jamais une ligne confirmée ou émise. Seuls la saisie et l'envoi au CRM écrivent la table ; l'export
// RGPD et l'historique la lisent.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  create: vi.fn(),
  updateMany: vi.fn(),
  dementir: vi.fn(),
  sentry: vi.fn(),
  rafraichir: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: h.auth }));
vi.mock("next/cache", () => ({ revalidatePath: h.rafraichir }));
vi.mock("@sentry/nextjs", () => ({ captureException: h.sentry }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/admin/${p}` }));
vi.mock("@/lib/prisma", () => ({
  prisma: { crmReseauDementi: { create: h.create, updateMany: h.updateMany } },
}));
vi.mock("@/features/admin-calendly/acces", () => ({ peutVoirLesAppels: () => true }));
vi.mock("@/server/auth/habilitations", () => ({
  peutEngager: () => true,
  peutOuvrirRubriqueApporteurs: () => true,
}));
vi.mock("../presentations", () => ({ REPONSES: [], dementirPresentation: h.dementir }));
vi.mock("../contact-auto", () => ({}));
vi.mock("../annuaire", () => ({}));
vi.mock("../etablissement-presentation", () => ({}));
vi.mock("../file-attente-regles", () => ({}));
vi.mock("../manquement", () => ({}));
vi.mock("../validation-rendez-vous", () => ({}));
vi.mock("../interrupteur-rendez-vous", () => ({}));
vi.mock("@/lib/calendar-grid", () => ({}));
vi.mock("@/lib/email/templates/texte-libre-reseau", () => ({}));

import { dementirPresentationAction } from "../actions-presentations";

const ID = "11111111-1111-4111-8111-111111111111";

function noter(dementiPar?: string) {
  const f = new FormData();
  f.set("id", ID);
  f.set("confirmer", "oui");
  if (dementiPar !== undefined) f.set("dementiPar", dementiPar);
  return dementirPresentationAction({ etat: "initial" }, f);
}

const erreurPrisma = (code: string) => Object.assign(new Error(`détail ${ID}`), { code });

const SUCCES = { etat: "ok", message: "Notée comme démentie." };
const ordre = (f: ReturnType<typeof vi.fn>, n = 0) => f.mock.invocationCallOrder[n]!;

beforeEach(() => {
  vi.clearAllMocks();
  h.auth.mockResolvedValue({ user: { id: "u1", role: "admin" } });
  h.create.mockResolvedValue({});
  h.updateMany.mockResolvedValue({ count: 1 });
  h.dementir.mockResolvedValue({ ok: true });
});

describe("dementirPresentationAction : qui le dit", () => {
  it.each(["entreprise", "personne"])(
    "« %s » : saisie, puis démenti, puis confirmation",
    async (par) => {
      expect(await noter(par)).toEqual(SUCCES);
      expect(h.create).toHaveBeenCalledWith({
        data: { presentationId: ID, dementiPar: par, saisiLe: expect.any(Date) },
      });
      expect(h.dementir).toHaveBeenCalledWith(ID);
      expect(h.updateMany).toHaveBeenCalledTimes(1);
      expect(h.updateMany).toHaveBeenCalledWith({
        where: { presentationId: ID, confirmeLe: null, emisLe: null },
        data: { dementiPar: par, confirmeLe: expect.any(Date) },
      });
      expect(ordre(h.create)).toBeLessThan(ordre(h.dementir));
      expect(ordre(h.dementir)).toBeLessThan(ordre(h.updateMany));
      expect(h.sentry).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, "", "autre", "Entreprise"])(
    "choix absent ou inconnu (%s) : refusé, rien d'écrit",
    async (par) => {
      expect(await noter(par)).toEqual({
        etat: "erreur",
        message: "Indiquez qui le dit : l'entreprise ou la personne contactée.",
      });
      expect(h.create).not.toHaveBeenCalled();
      expect(h.updateMany).not.toHaveBeenCalled();
      expect(h.dementir).not.toHaveBeenCalled();
    },
  );

  it("démenti refusé : la saisie reste, jamais confirmée", async () => {
    h.dementir.mockResolvedValue({ ok: false, message: "Refusé." });
    expect(await noter("entreprise")).toEqual({ etat: "erreur", message: "Refusé." });
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("ligne déjà là : remplacée seulement si ni confirmée ni émise, sans autre écriture", async () => {
    h.create.mockRejectedValue(erreurPrisma("P2002"));
    expect(await noter("personne")).toEqual(SUCCES);
    // Les deux écritures portent le filtre : une ligne confirmée ou émise reste intacte.
    expect(h.updateMany.mock.calls.map((c) => c[0])).toEqual([
      {
        where: { presentationId: ID, confirmeLe: null, emisLe: null },
        data: { dementiPar: "personne", saisiLe: expect.any(Date) },
      },
      {
        where: { presentationId: ID, confirmeLe: null, emisLe: null },
        data: { dementiPar: "personne", confirmeLe: expect.any(Date) },
      },
    ]);
    expect(ordre(h.updateMany, 0)).toBeLessThan(ordre(h.dementir));
    expect(h.sentry).not.toHaveBeenCalled();
  });

  it.each(["P2021", "P2022", "P1001"])(
    "saisie impossible (%s) : démenti fait, succès habituel, pas de confirmation, alerte neutre",
    async (code) => {
      h.create.mockRejectedValue(erreurPrisma(code));
      expect(await noter("entreprise")).toEqual(SUCCES);
      expect(h.dementir).toHaveBeenCalledWith(ID);
      expect(h.updateMany).not.toHaveBeenCalled();
      expect(h.rafraichir).toHaveBeenCalled();
      expect(h.sentry).toHaveBeenCalledTimes(1);
      const [erreur, contexte] = h.sentry.mock.calls[0]!;
      expect(`${(erreur as Error).message} ${(erreur as Error).stack}`).not.toContain(ID);
      expect(contexte).toEqual({ tags: { action: "apporteurs-dementi-saisie" } });
    },
  );

  it("remplacement en échec : démenti fait, pas de confirmation", async () => {
    h.create.mockRejectedValue(erreurPrisma("P2002"));
    h.updateMany.mockRejectedValue(erreurPrisma("P1001"));
    expect(await noter("entreprise")).toEqual(SUCCES);
    expect(h.updateMany).toHaveBeenCalledTimes(1);
    expect(h.sentry).toHaveBeenCalledTimes(1);
  });

  it("confirmation impossible : succès habituel et alerte", async () => {
    h.updateMany.mockRejectedValue(erreurPrisma("P2022"));
    expect(await noter("entreprise")).toEqual(SUCCES);
    expect(h.sentry).toHaveBeenCalledTimes(1);
    expect(h.sentry.mock.calls[0]![1]).toEqual({
      tags: { action: "apporteurs-dementi-confirmation" },
    });
  });
});

describe("contre-témoin : une fraude ou un appel non retenu n'écrit rien dans cette table", () => {
  const sources = (readdirSync(join(process.cwd(), "src"), { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, "/"))
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.spec\.|\.test\./.test(f));
  const contenant = (motif: RegExp) =>
    sources.filter((f) => motif.test(readFileSync(join(process.cwd(), "src", f), "utf8")));

  it("seuls la saisie, l'export RGPD, l'envoi au CRM et l'historique nomment la table dans `src`", () => {
    expect(contenant(/crmReseauDementi|crm_reseau_dementi/).sort()).toEqual([
      "features/apporteurs-reseau/dementi-saisie.ts",
      "lib/rgpd-reseau-apporteur.ts",
      "server/crm-sync/reseau-dementi.ts",
      "server/crm-sync/reseau-historique.ts",
    ]);
  });

  it("seuls la saisie et l'envoi au CRM écrivent dans la table, sans jamais supprimer", () => {
    const ecriture =
      /crmReseauDementi\s*\.\s*(create|createMany|update|updateMany|upsert|delete|deleteMany)\b/;
    expect(contenant(ecriture).sort()).toEqual([
      "features/apporteurs-reseau/dementi-saisie.ts",
      "server/crm-sync/reseau-dementi.ts",
    ]);
    expect(contenant(/crmReseauDementi\s*\.\s*delete(Many)?\b/)).toEqual([]);
  });

  it("seule l'action de la console appelle ce module", () => {
    expect(contenant(/["'](\.|@\/features\/apporteurs-reseau)\/dementi-saisie["']/)).toEqual([
      "features/apporteurs-reseau/actions-presentations.ts",
    ]);
  });
});
