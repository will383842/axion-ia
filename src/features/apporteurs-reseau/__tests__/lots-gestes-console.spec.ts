// Lot 5-G1 : les gestes de console sur un lot. Super administrateur seul, côté serveur, réglages allumés.
import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

const LOT = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const h = vi.hoisted(() => ({
  role: "super_admin" as string | null,
  gestes: [] as string[],
  journal: [] as Array<Record<string, unknown>>,
  refus: null as string | null,
}));

vi.mock("@/auth", () => ({
  auth: async () => (h.role ? { user: { id: "adm-1", role: h.role } } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`vers ${u}`);
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => void h.journal.push(a.data),
    },
  },
}));
vi.mock("../challenge-recompenses", () => {
  const geste = (nom: string) => async (id: string) => {
    h.gestes.push(nom);
    return h.refus ? { ok: false, code: h.refus } : { ok: true, id };
  };
  return {
    annulerRemiseLot: geste("annuler"),
    marquerLotCommande: geste("commander"),
    marquerLotRemis: geste("remettre"),
    refuserLot: geste("refuser"),
  };
});

import * as actions from "../actions-primes-console";

const GESTES = [
  ["commander", actions.marquerLotCommandeAction],
  ["remettre", actions.marquerLotRemisAction],
  ["refuser", actions.refuserLotAction],
  ["annuler", actions.annulerRemiseLotAction],
] as const;

const lancer = (action: (fd: FormData) => Promise<void>) => {
  const fd = new FormData();
  fd.set("lotId", LOT);
  return action(fd).then(
    () => "",
    (e: Error) => e.message,
  );
};

beforeEach(() => {
  process.env["APPORTEUR_CHALLENGES_CONSOLE_ENABLED"] = "true";
  process.env["APPORTEUR_CHALLENGES_PRIMES_ENABLED"] = "true";
  h.role = "super_admin";
  h.gestes = [];
  h.journal = [];
  h.refus = null;
});

describe.each(GESTES)("%s un lot", (nom, action) => {
  it("super administrateur : fait et inscrit au journal, sous l'identifiant du lot", async () => {
    expect(await lancer(action)).toContain("retour=lot");
    expect(h.gestes).toEqual([nom]);
    expect(h.journal[0]).toMatchObject({ targetType: "challenge_lot", targetId: LOT });
  });

  it("refus du geste : la console reçoit SA raison, rien au journal", async () => {
    h.refus = "commande_a_annuler";
    expect(await lancer(action)).toContain("erreur=lot_commande_a_annuler");
    expect(h.journal).toEqual([]);
  });

  it.each(["admin", "editor", "reader", null])("%s : refusé avant tout geste", async (role) => {
    h.role = role;
    expect(await lancer(action)).toMatch(/erreur=(role|session)/);
    expect(h.gestes).toEqual([]);
    expect(h.journal).toEqual([]);
  });
});

it("chaque raison de refus d'un lot a son message sur la page des primes", () => {
  const lire = (f: string) => readFileSync(f, "utf8");
  const type = /export type CodeErreurLot =([^;]+);/.exec(
    lire("src/features/apporteurs-reseau/challenge-recompenses.ts"),
  )![1]!;
  const codes = [...type.matchAll(/"(\w+)"/g)].map((m) => m[1]!);
  const page = lire(
    "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page.tsx",
  );
  expect(codes.length).toBeGreaterThan(5);
  expect(codes.filter((c) => !page.includes(` lot_${c}:`))).toEqual([]);
});
