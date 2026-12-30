// @vitest-environment node
// Règle 2 (Williams, 04/12/2026) : lecture seule du contrat et des pièces pour la qualité et le
// secrétariat ; écriture jamais.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  session: null as unknown,
  deposer: vi.fn(),
  appliquer: vi.fn(),
  fiche: vi.fn(),
  log: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(m.session) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/features/apporteurs-reseau/verification", () => ({
  lireContratPdf: async () => Buffer.from("%PDF"),
  appliquerDecision: m.appliquer,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  lireOctetsPiece: async () => ({
    type: "rib",
    typeMime: "application/pdf",
    nomFichier: "f",
    octets: Buffer.from("x"),
  }),
}));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: async () => ({ issue: "sain" }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: m.fiche },
    apporteurChangementIban: { count: async () => 0 },
    activityLog: { create: m.log, findMany: async () => [] },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ deposerPiece: m.deposer }));

import { GET as contrat } from "../contrat/route";
import { GET as piece } from "../pieces/[pieceId]/route";
import {
  appliquerDecisionAction,
  deposerPieceAdminAction,
  jugerPieceAction,
} from "@/features/apporteurs-reseau/actions-apporteurs";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const PIECE = "7a2a7a2a-7a2a-4a2a-8a2a-7a2a7a2a7a2a";
const ctx = () => ({
  params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", id: ID, pieceId: PIECE }),
});
const req = () => new Request("https://exemple.test/x?quel=signe");
const U = "11111111-1111-4111-8111-111111111111";

type Cas = [string, string | null, boolean];
const CAS: Cas[] = [
  ["admin", "admin", true],
  ["super_admin", "super_admin", true],
  ["responsable_qualite", "responsable_qualite", true],
  ["secretaire", "secretaire", true],
  ["rôle non autorisé (reader)", "reader", false],
  ["rôle non autorisé (editor)", "editor", false],
  ["non connecté", null, false],
];

beforeEach(() => {
  vi.clearAllMocks();
  m.log.mockResolvedValue({});
  m.fiche.mockResolvedValue({ id: ID, statut: "signe" });
});

describe.each(CAS)("lecture — %s", (_n, role, autorise) => {
  beforeEach(() => {
    m.session = role ? { user: { id: U, role } } : null;
  });
  it("contrat", async () => {
    const r = await contrat(req(), ctx());
    expect(r.status).toBe(autorise ? 200 : role ? 403 : 401);
  });
  it("pièce justificative", async () => {
    const r = await piece(req(), ctx());
    expect(r.status).toBe(autorise ? 200 : role ? 403 : 401);
    if (autorise) expect(m.log.mock.calls[0]![0].data.changes.role).toBe(role);
    else expect(m.log).not.toHaveBeenCalled();
  });
});

describe.each(["responsable_qualite", "secretaire"])("écriture — %s", (role) => {
  beforeEach(() => {
    m.session = { user: { id: U, role } };
  });
  it("dépôt de pièce refusé, aucune écriture", async () => {
    const fd = new FormData();
    fd.set("id", ID);
    fd.set("type", "identite");
    fd.set("fichier", new File(["a"], "p.jpg"));
    expect((await deposerPieceAdminAction(fd)).ok).toBe(false);
    expect(m.deposer).not.toHaveBeenCalled();
  });
  it("validation d'une pièce refusée", async () => {
    const r = await jugerPieceAction({
      apporteurId: ID,
      pieceId: PIECE,
      verdict: "conforme",
      motif: null,
    });
    expect(r.ok).toBe(false);
    expect(m.fiche).not.toHaveBeenCalled();
  });
});

// Refus SERVEUR de la décision (contresigner, à compléter, refuser) : la fiche ne montre plus les
// boutons à qui ne peut pas engager, mais l'action reste appelable directement.
describe.each([
  ["responsable_qualite", "responsable_qualite"],
  ["secretaire", "secretaire"],
  ["rôle non autorisé (reader)", "reader"],
  ["rôle non autorisé (editor)", "editor"],
])("décision — %s", (_n, role) => {
  beforeEach(() => {
    m.session = { user: { id: U, role } };
  });
  it.each(["contresigner", "a_completer", "refuser"] as const)(
    "appliquerDecisionAction(%s) refusée, rien n'est appliqué",
    async (decision) => {
      const r = await appliquerDecisionAction({ apporteurId: ID, decision, note: null });
      expect(r.ok).toBe(false);
      expect(m.appliquer).not.toHaveBeenCalled();
    },
  );
});

describe("décision — rôle autorisé et session absente", () => {
  it("sans session : refusée", async () => {
    m.session = null;
    const r = await appliquerDecisionAction({
      apporteurId: ID,
      decision: "a_completer",
      note: null,
    });
    expect(r.ok).toBe(false);
    expect(m.appliquer).not.toHaveBeenCalled();
  });
  it("admin : la décision est bien appliquée (le refus ci-dessus vient de la garde)", async () => {
    m.session = { user: { id: U, role: "admin" } };
    m.appliquer.mockResolvedValue({ ok: true });
    const r = await appliquerDecisionAction({
      apporteurId: ID,
      decision: "a_completer",
      note: null,
    });
    expect(r.ok).toBe(true);
    expect(m.appliquer).toHaveBeenCalledTimes(1);
  });
});
