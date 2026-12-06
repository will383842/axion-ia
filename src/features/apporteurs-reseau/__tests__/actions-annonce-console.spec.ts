// A6 : geste EXPLICITE, rôle le plus élevé seul, jamais d'envoi depuis la console.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  decider: vi.fn(async (..._a: unknown[]) => ({ ok: true as const })),
  journal: vi.fn(async (..._a: unknown[]) => ({})),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: h.journal } } }));
vi.mock("../challenge-donnees", () => ({ deciderAnnonce: h.decider }));

import { deciderAnnonceAction } from "../actions-annonce-console";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const fd = (o: Record<string, string> = { confirmer: "oui" }) => {
  const f = new FormData();
  f.set("id", ID);
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const lancer = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: Error) => e.message,
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED = "true";
});

describe("deciderAnnonceAction", () => {
  it("rôle le plus élevé + case : décision écrite et tracée", async () => {
    expect(await lancer(deciderAnnonceAction(fd()))).toContain("retour=annonce_decidee");
    expect(h.decider).toHaveBeenCalledTimes(1);
    expect(h.journal.mock.calls[0]![0]).toMatchObject({
      data: { action: "challenge_apporteur.annonce_decidee", targetId: ID },
    });
  });
  it.each(["admin", "secretaire", "editor", "reader", undefined])(
    "🔴 rôle « %s » : refus, rien d'écrit",
    async (r) => {
      h.role = r;
      expect(await lancer(deciderAnnonceAction(fd()))).toContain("erreur=role_annonce");
      expect(h.decider).not.toHaveBeenCalled();
    },
  );
  it("sans la case : refus", async () => {
    expect(await lancer(deciderAnnonceAction(fd({})))).toContain("erreur=cases");
    expect(h.decider).not.toHaveBeenCalled();
  });
  it.each([
    "APPORTEUR_CHALLENGES_ANNONCE_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
  ])("interrupteur %s éteint : refus", async (cle) => {
    delete process.env[cle];
    expect(await lancer(deciderAnnonceAction(fd()))).toContain("erreur=");
    expect(h.decider).not.toHaveBeenCalled();
  });
  it("décision déjà posée, ou challenge terminé : le refus de la couche données remonte", async () => {
    h.decider.mockResolvedValueOnce({
      ok: false,
      code: "annonce_deja_decidee",
      message: "x",
    } as never);
    expect(await lancer(deciderAnnonceAction(fd()))).toContain("erreur=annonce_deja_decidee");
  });
  it("le fichier n'envoie rien : ni enqueueEmail, ni import de ./envois", () => {
    const src = readFileSync(`${__dirname}/../actions-annonce-console.ts`, "utf8");
    expect(src).not.toMatch(/enqueueEmail|from "\.\/envois"|nodemailer|sendMail/);
  });
});
