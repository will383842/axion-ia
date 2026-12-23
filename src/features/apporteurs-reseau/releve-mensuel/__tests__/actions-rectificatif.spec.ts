// Garde serveur du rectificatif : droit « facturer », case de confirmation, lien du PDF.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  etablir: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../rectificatif", () => ({ etablirRectificatif: (...a: unknown[]) => h.etablir(...a) }));

import { etablirRectificatifAction } from "../actions-rectificatif";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const fd = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  h.session = { user: { id: "adm", role: "admin" } };
  h.etablir.mockResolvedValue({ ok: true, id: "x", numero: "REL-2026-10-0004-R1" });
});

describe("etablirRectificatifAction", () => {
  it("sans la case de confirmation : refusé, rien n'est établi", async () => {
    const r = await etablirRectificatifAction({ etat: "initial" }, fd({ id: ID }));
    expect(r.etat).toBe("erreur");
    expect(h.etablir).not.toHaveBeenCalled();
  });

  it("rôle sans le droit : refusé", async () => {
    h.session = { user: { id: "u", role: "secretaire" } };
    const r = await etablirRectificatifAction(
      { etat: "initial" },
      fd({ id: ID, confirmer: "oui" }),
    );
    expect(r.etat).toBe("erreur");
    expect(h.etablir).not.toHaveBeenCalled();
  });

  it("confirmé : le message porte le lien du PDF du rectificatif", async () => {
    const r = await etablirRectificatifAction(
      { etat: "initial" },
      fd({ id: ID, confirmer: "oui" }),
    );
    expect(r).toMatchObject({
      etat: "ok",
      pdfHref: "/fr/adm/apporteurs/releves/2026-10/pdf?numero=REL-2026-10-0004-R1",
    });
  });
});
