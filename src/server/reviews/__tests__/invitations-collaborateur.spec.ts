/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  reglage: vi.fn(),
  createMany: vi.fn(),
  update: vi.fn(),
  findUnique: vi.fn(),
  alerte: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewInvitation: { createMany: m.createMany, update: m.update },
    apporteurReseau: { findUnique: m.findUnique },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v == null ? v : `enc:${Buffer.from(v).toString("base64")}`),
  decryptPii: (v: string | null) =>
    v == null ? v : Buffer.from(v.replace(/^enc:/, ""), "base64").toString("utf8"),
  isDecryptedEmailUsable: (v: string | null) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
}));
vi.mock("../demandes-reglages", () => ({ lireReglageDemandes: m.reglage }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: m.alerte }));

import { demanderAvisCollaborateur } from "../invitations";
import { demanderAvisApresContresignature } from "../a-la-contresignature";
import { brancherEnvoiAvis, debrancherEnvoiAvis, type EnvoiAvisPort } from "../envoi-avis";

const DEPUIS = new Date("2026-12-10T08:00:00Z");
const APRES = new Date("2026-12-11T10:00:00Z");
const AVANT = new Date("2026-12-09T10:00:00Z");

const port = {
  demanderAvis: vi.fn(),
  refusAvis: vi.fn(),
} satisfies EnvoiAvisPort;

const base = {
  role: "apporteur",
  entiteType: "ApporteurReseau",
  entiteId: "11111111-1111-4111-8111-111111111111",
  email: "Julie@Exemple.fr",
  prenom: "Julie",
  dateEvenement: APRES,
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SITE_URL = "https://axion-ia.com";
  m.reglage.mockResolvedValue({ actif: true, depuis: DEPUIS });
  m.createMany.mockResolvedValue({ count: 1 });
  m.update.mockResolvedValue({});
  port.demanderAvis.mockResolvedValue("mis_en_file");
  brancherEnvoiAvis(port);
});

describe("demanderAvisCollaborateur", () => {
  it("contresignature → 1 invitation + 1 job, envoyee_at posé", async () => {
    const r = await demanderAvisCollaborateur(base, APRES);
    expect(r.statut).toBe("creee");
    expect(m.createMany).toHaveBeenCalledTimes(1);
    expect(port.demanderAvis).toHaveBeenCalledTimes(1);
    const job = port.demanderAvis.mock.calls[0]![0];
    expect(job.gabarit).toBe("apporteur-demande-avis");
    expect(job.etape).toBe("demande");
    expect(job.destinataire).toBe("julie@exemple.fr");
    expect(job.lien).toMatch(/\/fr\/avis\/collaborateur\/[0-9a-f-]{36}\/\d+\.[\w-]{43}$/);
    expect(job.jobId).toBe(`avis-invit-${job.invitationId}`);
    expect(m.update).toHaveBeenCalledWith({
      where: { id: job.invitationId },
      data: { envoyeeAt: APRES },
    });
  });

  it("ne stocke jamais l'adresse en clair", async () => {
    await demanderAvisCollaborateur(base, APRES);
    const data = m.createMany.mock.calls[0]![0].data[0] as Record<string, unknown>;
    expect(JSON.stringify(data)).not.toContain("julie@exemple.fr");
    expect(data["publicCible"]).toBe("collaborateur");
    expect(data["motif"]).toBe("contresignature");
    expect(data["skipDuplicates"]).toBeUndefined();
    expect(m.createMany.mock.calls[0]![0].skipDuplicates).toBe(true);
  });

  it("rejouer (clé unique déjà prise) → aucun second job", async () => {
    m.createMany.mockResolvedValue({ count: 0 });
    const r = await demanderAvisCollaborateur(base, APRES);
    expect(r).toEqual({ statut: "deja_demandee" });
    expect(port.demanderAvis).not.toHaveBeenCalled();
  });

  it("interrupteur éteint → 0 ligne, 0 job", async () => {
    m.reglage.mockResolvedValue({ actif: false, depuis: null });
    const r = await demanderAvisCollaborateur(base, APRES);
    expect(r).toEqual({ statut: "refusee", raison: "interrupteur_eteint" });
    expect(m.createMany).not.toHaveBeenCalled();
    expect(port.demanderAvis).not.toHaveBeenCalled();
  });

  it("contrat contresigné avant la date d'allumage → 0", async () => {
    const r = await demanderAvisCollaborateur({ ...base, dateEvenement: AVANT }, APRES);
    expect(r).toEqual({ statut: "refusee", raison: "avant_activation" });
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("rôle non branché (formateur) ou inconnu → 0", async () => {
    for (const role of ["formateur", "inconnu"]) {
      const r = await demanderAvisCollaborateur({ ...base, role }, APRES);
      expect(r).toEqual({ statut: "refusee", raison: "role_non_branche" });
    }
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("sans adresse exploitable → 0", async () => {
    const r = await demanderAvisCollaborateur({ ...base, email: "  " }, APRES);
    expect(r).toEqual({ statut: "refusee", raison: "adresse_absente" });
  });

  it("interface non branchée : la ligne existe mais rien ne part et envoyee_at reste vide", async () => {
    debrancherEnvoiAvis();
    const r = await demanderAvisCollaborateur(base, APRES);
    expect(r).toMatchObject({ statut: "creee", envoi: "non_branche" });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("envoi retenu (opposition) : pas d'envoyee_at", async () => {
    port.demanderAvis.mockResolvedValue("retenu");
    const r = await demanderAvisCollaborateur(base, APRES);
    expect(r).toMatchObject({ statut: "creee", envoi: "retenu" });
    expect(m.update).not.toHaveBeenCalled();
  });
});

describe("demanderAvisApresContresignature (accroche de verification.ts)", () => {
  const apporteur = {
    statut: "signe",
    prenom: `enc:${Buffer.from("Julie").toString("base64")}`,
    email: `enc:${Buffer.from("julie@exemple.fr").toString("base64")}`,
    signeParSocieteAt: APRES,
    resilieAt: null,
    effaceLe: null,
  };

  it("apporteur contresigné → une demande", async () => {
    m.findUnique.mockResolvedValue(apporteur);
    const r = await demanderAvisApresContresignature("11111111-1111-4111-8111-111111111111", APRES);
    expect(r?.statut).toBe("creee");
    expect(port.demanderAvis).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["statut ≠ signe", { statut: "a_completer" }],
    ["résilié", { resilieAt: new Date() }],
    ["effacé", { effaceLe: new Date() }],
  ])("aucun appel : %s", async (_n, surcharge) => {
    m.findUnique.mockResolvedValue({ ...apporteur, ...surcharge });
    const r = await demanderAvisApresContresignature("x", APRES);
    expect(r).toBeNull();
    expect(m.createMany).not.toHaveBeenCalled();
  });

  it("apporteur introuvable → rien", async () => {
    m.findUnique.mockResolvedValue(null);
    expect(await demanderAvisApresContresignature("x", APRES)).toBeNull();
  });

  it("erreur dans la demande → jamais d'exception, l'erreur est signalée", async () => {
    m.findUnique.mockResolvedValue(apporteur);
    m.createMany.mockRejectedValue(new Error("base en panne"));
    await expect(demanderAvisApresContresignature("x", APRES)).resolves.toBeNull();
    expect(m.alerte).toHaveBeenCalledTimes(1);
  });

  it("erreur de l'interface d'envoi → jamais d'exception", async () => {
    m.findUnique.mockResolvedValue(apporteur);
    port.demanderAvis.mockRejectedValue(new Error("file en panne"));
    await expect(demanderAvisApresContresignature("x", APRES)).resolves.toBeNull();
    expect(m.alerte).toHaveBeenCalledTimes(1);
  });
});
