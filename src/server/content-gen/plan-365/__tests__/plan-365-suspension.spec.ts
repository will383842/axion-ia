/** Suspension du plan 365 : super_admin seul, confirmation explicite requise, rien au chargement. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  superAdmin: vi.fn(),
  suspendre: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireSuperAdminWriteRateLimited: m.superAdmin,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({ Queue: vi.fn(() => ({})) }));
vi.mock("@/server/content-gen/audit-log", () => ({ writeAuditLog: m.audit }));
vi.mock("../suspension-io", () => ({ suspendreJobsEnFilePlan365: m.suspendre }));

import { suspendreJobsEnFilePlan365Action } from "../plan-365-suspension";

const SA = { userId: "u1", email: "sa@example.test", role: "super_admin" };
const BILAN = { trouves: 3, suspendus: 2, ignores: 1 };

function form(o: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://stub.invalid:6379";
  m.superAdmin.mockResolvedValue(SA);
  m.suspendre.mockResolvedValue(BILAN);
  m.audit.mockResolvedValue(undefined);
});

describe("suspendreJobsEnFilePlan365Action", () => {
  it("refuse sans être super administrateur, sans rien suspendre", async () => {
    m.superAdmin.mockRejectedValue(new Error("forbidden"));
    const r = await suspendreJobsEnFilePlan365Action(null, form({ confirme: "oui" }));
    expect(r.ok).toBe(false);
    expect(m.suspendre).not.toHaveBeenCalled();
  });

  it("refuse sans confirmation explicite, sans rien suspendre", async () => {
    const r = await suspendreJobsEnFilePlan365Action(null, form({}));
    expect(r.ok).toBe(false);
    expect(m.suspendre).not.toHaveBeenCalled();
    const r2 = await suspendreJobsEnFilePlan365Action(null, form({ confirme: "non" }));
    expect(r2.ok).toBe(false);
    expect(m.suspendre).not.toHaveBeenCalled();
  });

  it("suspend, journalise et rend le bilan quand tout est confirmé", async () => {
    const r = await suspendreJobsEnFilePlan365Action(null, form({ confirme: "oui" }));
    expect(m.suspendre).toHaveBeenCalledTimes(1);
    expect(m.audit).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(true);
    expect(r.message).toContain("2");
  });
});

describe("surface : bouton de l'écran plan 2027", () => {
  const dossier = join(
    process.cwd(),
    "src/app/[locale]/(admin)/[adminPrefix]/content-gen/plan-2027",
  );
  const bouton = readFileSync(join(dossier, "ReglagesPlan2027.tsx"), "utf8");
  const page = readFileSync(join(dossier, "page.tsx"), "utf8");

  it("le bouton appelle l'action, derrière une confirmation navigateur", () => {
    expect(bouton).toContain("suspendreJobsEnFilePlan365Action");
    expect(bouton).toMatch(/ConfirmSubmitButton|window\.confirm/);
  });

  it("la page le monte réservé au super administrateur et n'appelle rien au chargement", () => {
    expect(page).toMatch(/BoutonSuspensionPlan[\s\S]{0,80}peutEcrire=\{peutEcrire\}/);
    expect(page).not.toContain("suspendreJobsEnFilePlan365");
  });
});
