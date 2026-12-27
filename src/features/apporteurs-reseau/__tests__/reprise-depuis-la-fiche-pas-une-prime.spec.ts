// Une prime versée est acquise : « Enregistrer une reprise » (fiche de l'apporteur) la refuse. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const APP = "a1000000-0000-4000-8000-000000000001";
const COM = "c0000000-0000-4000-8000-000000000001";
const h = vi.hoisted(() => ({
  role: "admin",
  activite: "prime_challenge",
  panne: false,
  reprise: vi.fn(async () => ({ ok: true, message: "Reprise enregistrée." })),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(decodeURIComponent(url));
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../resiliation", async (original) => ({
  ...(await original<typeof import("../resiliation")>()),
  enregistrerReprise: h.reprise,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findUnique: async () => {
        if (h.panne) throw new Error("base muette");
        return { activite: h.activite };
      },
    },
  },
}));

import { enregistrerRepriseAction } from "../actions-commissions";

const envoyer = () => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    apporteurId: APP,
    commissionId: COM,
    montant: "10",
    confirmer: "oui",
    annulationLe: "2027-02-01",
    motif: "essai",
  }))
    fd.set(k, v);
  return enregistrerRepriseAction(fd).then(
    () => "",
    (e: Error) => e.message,
  );
};

beforeEach(() => {
  h.reprise.mockClear();
  h.role = "admin";
  h.activite = "prime_challenge";
  h.panne = false;
});

describe("enregistrer une reprise depuis la fiche", () => {
  it.each(["admin", "super_admin"])(
    "prime versée, rôle %s : refus, rien n'est repris",
    async (r) => {
      h.role = r;
      expect(await envoyer()).toContain("Une prime versée est acquise");
      expect(h.reprise).not.toHaveBeenCalled();
    },
  );
  it("commission ordinaire : reprise comme avant", async () => {
    h.activite = "formation";
    expect(await envoyer()).toContain("Reprise enregistrée.");
    expect(h.reprise).toHaveBeenCalledTimes(1);
  });
  it("lecture en panne : refus, rien n'est repris", async () => {
    h.panne = true;
    expect(await envoyer()).toContain("Enregistrement impossible");
    expect(h.reprise).not.toHaveBeenCalled();
  });
});
