/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  interrupteurs: vi.fn(),
  createMany: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  retrait: vi.fn(),
  alerte: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewInvitation: {
      createMany: m.createMany,
      findFirst: m.findFirst,
      updateMany: m.updateMany,
    },
    apporteurReseau: { findUnique: m.findUnique },
    apporteurReseauRetrait: { findUnique: m.retrait },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v == null ? v : `enc:${Buffer.from(v).toString("base64")}`),
  decryptPii: (v: string | null) =>
    v == null ? v : Buffer.from(v.replace(/^enc:/, ""), "base64").toString("utf8"),
  isDecryptedEmailUsable: (v: string | null) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
}));
vi.mock("../interrupteurs-demandes", () => ({ lireInterrupteursDemandes: m.interrupteurs }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: m.alerte }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));

import { demanderAvisApresContresignature } from "../a-la-contresignature";

const DEPUIS = new Date("2026-12-10T08:00:00Z");
const APRES = new Date("2026-12-11T10:00:00Z");
const AVANT = new Date("2026-12-09T10:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";

const apporteur = {
  statut: "signe",
  prenom: `enc:${Buffer.from("Julie").toString("base64")}`,
  email: `enc:${Buffer.from("julie@exemple.fr").toString("base64")}`,
  signeParSocieteAt: APRES,
  resilieAt: null,
  effaceLe: null,
};

/** Ligne telle que `envoyerInvitation` la relit après la création. */
function ligne(id: string) {
  return {
    id,
    publicCible: "collaborateur",
    role: "apporteur",
    motif: "contresignature",
    entiteType: "apporteur_reseau",
    entiteId: ID,
    offre: null,
    emailEnc: apporteur.email,
    emailHash: "h",
    prenomEnc: apporteur.prenom,
    creeAt: APRES,
    envoyeeAt: null,
    relanceAt: null,
    relanceCount: 0,
    utiliseeAt: null,
    expireAt: new Date(APRES.getTime() + 90 * 86_400_000),
    revoqueeAt: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SITE_URL = "https://axion-ia.com";
  m.interrupteurs.mockResolvedValue({
    collaborateurs: { actif: true, depuis: DEPUIS },
    clients: { actif: false, depuis: null },
  });
  m.createMany.mockResolvedValue({ count: 1 });
  m.findFirst.mockImplementation(async (a: { where: { id?: string } }) =>
    a.where.id ? ligne(a.where.id) : null,
  );
  m.updateMany.mockResolvedValue({ count: 1 });
  m.enqueue.mockResolvedValue({ enqueued: true });
  m.findUnique.mockResolvedValue(apporteur);
  m.retrait.mockResolvedValue(null);
});

describe("collaborateur retiré du réseau (réserve 2, mêmes refus que envois.ts)", () => {
  it("retiré (remis_le nul) → ligne révoquée, aucun job", async () => {
    m.retrait.mockResolvedValue({ remisLe: null });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("retenue");
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ revocationMotif: "autre" }) }),
    );
  });

  it("retiré puis remis → sollicitable", async () => {
    m.retrait.mockResolvedValue({ remisLe: new Date() });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("envoyee");
  });

  it("table de retrait absente (P2021) → comme personne n'est retiré", async () => {
    m.retrait.mockRejectedValue({ code: "P2021" });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("envoyee");
  });

  it("erreur de lecture du retrait → échec fermé : rien en file", async () => {
    m.retrait.mockRejectedValue(new Error("db"));
    await demanderAvisApresContresignature(ID, APRES);
    expect(m.enqueue).not.toHaveBeenCalled();
  });
});

describe("demanderAvisApresContresignature → service réel du lot L8", () => {
  it("apporteur contresigné → 1 invitation, 1 job `apporteur-demande-avis`", async () => {
    const r = await demanderAvisApresContresignature(ID, APRES);
    expect(r).toBe("envoyee");
    expect(m.createMany).toHaveBeenCalledTimes(1);
    expect(m.enqueue).toHaveBeenCalledTimes(1);
    const [gabarit, to, , payload, opts] = m.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("apporteur-demande-avis");
    expect(to).toBe("julie@exemple.fr");
    expect(payload.etape).toBe("demande");
    expect(payload.lien).toMatch(/\/fr\/avis\/collaborateur\/[0-9a-f-]{36}\/\d+\.[\w-]{43}$/);
    expect(opts.jobId).toMatch(/^avis-invit-/);
  });

  it("ne stocke jamais l'adresse en clair", async () => {
    await demanderAvisApresContresignature(ID, APRES);
    const data = m.createMany.mock.calls[0]![0].data[0] as Record<string, unknown>;
    expect(JSON.stringify(data)).not.toContain("julie@exemple.fr");
    expect(data["publicCible"]).toBe("collaborateur");
    expect(data["motif"]).toBe("contresignature");
    expect(m.createMany.mock.calls[0]![0].skipDuplicates).toBe(true);
  });

  it("rejeu (clé unique déjà prise, ligne déjà envoyée) → aucun second job", async () => {
    m.createMany.mockResolvedValue({ count: 0 });
    m.updateMany.mockResolvedValue({ count: 0 });
    m.findFirst.mockResolvedValue(ligne("existante"));
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("deja_demandee");
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("interrupteur éteint → 0 ligne, 0 job", async () => {
    m.interrupteurs.mockResolvedValue({
      collaborateurs: { actif: false, depuis: null },
      clients: { actif: false, depuis: null },
    });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("interrupteur_eteint");
    expect(m.createMany).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("contrat contresigné avant la date d'allumage → 0", async () => {
    m.findUnique.mockResolvedValue({ ...apporteur, signeParSocieteAt: AVANT });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("anterieure_a_la_date");
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("file en échec : la prise est rendue, le balayage rattrapera", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBe("en_attente");
    expect(m.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { envoyeeAt: null } }),
    );
  });

  it.each([
    ["statut ≠ signe", { statut: "a_completer" }],
    ["résilié", { resilieAt: new Date() }],
    ["effacé", { effaceLe: new Date() }],
    ["sans date de contresignature", { signeParSocieteAt: null }],
  ])("aucun appel : %s", async (_n, surcharge) => {
    m.findUnique.mockResolvedValue({ ...apporteur, ...surcharge });
    expect(await demanderAvisApresContresignature(ID, APRES)).toBeNull();
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("apporteur introuvable → rien", async () => {
    m.findUnique.mockResolvedValue(null);
    expect(await demanderAvisApresContresignature(ID, APRES)).toBeNull();
  });

  it("erreur de lecture de l'apporteur → jamais d'exception, l'erreur est signalée", async () => {
    m.findUnique.mockRejectedValue(new Error("base en panne"));
    await expect(demanderAvisApresContresignature(ID, APRES)).resolves.toBeNull();
    expect(m.alerte).toHaveBeenCalledTimes(1);
  });

  it("erreur dans le service (base) → échec doux, jamais d'exception", async () => {
    m.createMany.mockRejectedValue(new Error("base en panne"));
    await expect(demanderAvisApresContresignature(ID, APRES)).resolves.toBe("erreur");
  });
});
