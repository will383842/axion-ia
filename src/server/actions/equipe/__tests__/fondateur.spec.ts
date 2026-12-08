/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  ss: { upsert: vi.fn() },
  log: { create: vi.fn() },
}));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/lib/prisma", () => ({ prisma: { siteSetting: m.ss, activityLog: m.log } }));

import { enregistrerContenuFondateurAction } from "../fondateur";

const ID = "11111111-1111-4111-8111-111111111111";
const session = (role: string) => m.auth.mockResolvedValue({ user: { id: ID, role } });
function fd(o: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}

describe("enregistrerContenuFondateurAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.ss.upsert.mockResolvedValue({});
    m.log.create.mockResolvedValue({});
  });

  it("admin simple ou sans session : refusée", async () => {
    session("admin");
    expect((await enregistrerContenuFondateurAction(null, fd({}))).ok).toBe(false);
    m.auth.mockResolvedValue(null);
    expect((await enregistrerContenuFondateurAction(null, fd({}))).ok).toBe(false);
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });

  it("super_admin : écrit la clé, la trace, journalise sans le texte, revalide la page", async () => {
    session("super_admin");
    const r = await enregistrerContenuFondateurAction(
      null,
      fd({ declic: "Un déclic réel.", refus: "Refus un\nRefus deux" }),
    );
    expect(r).toEqual({ ok: true });
    const arg = m.ss.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ key: "equipe.fondateur.contenu" });
    expect(arg.create.value.declic).toBe("Un déclic réel.");
    expect(arg.create.updatedByAdminId).toBe(ID);
    const j = m.log.create.mock.calls[0]![0].data;
    expect(j.action).toBe("equipe.fondateur_contenu");
    expect(JSON.stringify(j.changes)).not.toContain("déclic");
    expect(j.changes.refus).toBe(2);
    expect(j.changes.cle).toBe("equipe.fondateur.contenu");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe/williams");
  });

  it("contenu invalide : refus, rien d'écrit", async () => {
    session("super_admin");
    const r = await enregistrerContenuFondateurAction(null, fd({ declic: "Notre réseau" }));
    expect(r.ok).toBe(false);
    expect(m.ss.upsert).not.toHaveBeenCalled();
  });

  it("journal en échec : le contenu reste écrit, mais l'échec est signalé", async () => {
    session("super_admin");
    m.log.create.mockRejectedValue(new Error("x"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await enregistrerContenuFondateurAction(null, fd({}))).ok).toBe(true);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
