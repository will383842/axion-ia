import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  count: vi.fn(),
  findFirst: vi.fn(),
  lock: vi.fn(),
  classer: vi.fn(),
  apres: vi.fn(),
  create: vi.fn(),
  logCreate: vi.fn(),
  retrait: vi.fn(),
  ordre: [] as string[],
  envoyer: vi.fn(),
  origine: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: (...a: unknown[]) => {
      h.ordre.push("verrou");
      return h.lock(...a);
    },
    apporteurReseauRetrait: {
      findUnique: (...a: unknown[]) => {
        h.ordre.push("retrait");
        return h.retrait(...a);
      },
    },
    apporteurReseau: { findUnique: (...a: unknown[]) => h.findUnique(...a) },
    apporteurAppel: {
      create: (...a: unknown[]) => h.create(...a),
      count: (...a: unknown[]) => h.count(...a),
      findFirst: (...a: unknown[]) => h.findFirst(...a),
    },
    activityLog: { create: (...a: unknown[]) => h.logCreate(...a) },
  };
  // Le verrou de transaction : les transactions passent l'une après l'autre.
  let file: Promise<unknown> = Promise.resolve();
  return {
    prisma: {
      apporteurReseau: { findUnique: (...a: unknown[]) => h.findUnique(...a) },
      $transaction: (f: (t: typeof tx) => Promise<unknown>) => {
        const run = file.then(() => f(tx));
        file = run.catch(() => undefined);
        return run;
      },
    },
  };
});
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (s: string) => `enc:${s}` }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  MOTIF_MIN: 3,
  MOTIF_MAX: 500,
  classerDansTransaction: (...a: unknown[]) => h.classer(...a),
  apresClassement: (...a: unknown[]) => h.apres(...a),
}));
vi.mock("@/features/apporteurs-reseau/verification", () => ({
  envoyerLien: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/features/apporteurs-reseau/expiration-lien", () => ({
  origineEnBase: (...a: unknown[]) => h.origine(...a),
  dernierJourDuLien: (d: Date) => new Date(d.getTime() + 29 * 86_400_000),
}));

import { noterAppel } from "../appels-relance";

const ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-11T10:00:00Z");
const AUTEUR = { adminId: "adm-1", nom: "Will" };
const base = {
  apporteurId: ID,
  joint: true,
  notes: "Il a un RDV banque",
  decision: "rappeler",
  revoirLe: "2026-12-14",
};

beforeEach(() => {
  vi.clearAllMocks();
  h.ordre.length = 0;
  h.findUnique.mockResolvedValue({
    id: ID,
    statut: "dossier_en_cours",
    signeParApporteurAt: null,
    submissionId: null,
    effaceLe: null,
  });
  h.count.mockResolvedValue(0);
  h.findFirst.mockResolvedValue(null);
  h.retrait.mockResolvedValue(null);
  h.create.mockResolvedValue({ id: "ap-1" });
  h.classer.mockResolvedValue({ ok: true, message: "ok" });
  h.envoyer.mockResolvedValue({ ok: true, message: "ok" });
  h.origine.mockResolvedValue(null);
});

describe("noter un appel", () => {
  it("rappeler : enregistre, notes chiffrées, rien de personnel dans le journal", async () => {
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r.ok).toBe(true);
    const data = h.create.mock.calls[0]![0].data;
    expect(data.notes).toBe("enc:Il a un RDV banque");
    const log = JSON.stringify(h.logCreate.mock.calls[0]![0]);
    expect(log).not.toContain("RDV banque");
    expect(log).not.toContain("Will");
    expect(h.logCreate.mock.calls[0]![0].data.action).toBe("apporteur.appel_note");
    expect(h.classer).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("le 2e appel tranche : rappeler refusé", async () => {
    h.count.mockResolvedValue(1);
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r).toEqual({
      ok: false,
      message: "Deuxième appel : décision définitive (Il signe ou Clore).",
    });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("date de rappel : demain à J+60 seulement, obligatoire hors clore", async () => {
    expect((await noterAppel({ ...base, revoirLe: "2026-12-11" }, AUTEUR, NOW)).ok).toBe(false);
    expect((await noterAppel({ ...base, revoirLe: "2027-03-01" }, AUTEUR, NOW)).ok).toBe(false);
    expect((await noterAppel({ ...base, revoirLe: undefined }, AUTEUR, NOW)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("clore : motif obligatoire, puis retirerDuReseau, jamais d'envoi", async () => {
    expect(
      (await noterAppel({ ...base, decision: "clore", revoirLe: undefined }, AUTEUR, NOW)).ok,
    ).toBe(false);
    const r = await noterAppel(
      { ...base, decision: "clore", revoirLe: undefined, motif: "Ne souhaite pas" },
      AUTEUR,
      NOW,
    );
    expect(r.ok).toBe(true);
    expect(h.classer).toHaveBeenCalledWith(expect.anything(), ID, "adm-1", "Ne souhaite pas");
    expect(h.apres).toHaveBeenCalledWith(ID);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.create.mock.calls[0]![0].data.revoirLe).toBeNull();
  });

  it("clore : le classement échoue → rien n'est écrit, jamais de « clore » seul", async () => {
    h.classer.mockResolvedValue({ ok: false, message: "Contrat en cours" });
    const r = await noterAppel(
      { ...base, decision: "clore", revoirLe: undefined, motif: "abc" },
      AUTEUR,
      NOW,
    );
    expect(r).toEqual({
      ok: false,
      message: "Le classement a échoué : Contrat en cours",
    });
    expect(h.create).not.toHaveBeenCalled();
    expect(h.logCreate).not.toHaveBeenCalled();
    expect(h.apres).not.toHaveBeenCalled();
  });

  it("il va signer + renvoyer le lien : envoyerLien confirmé, clé d'envoi fixe", async () => {
    const r = await noterAppel(
      { ...base, decision: "va_signer", renvoyerLien: true, revoirLe: "2026-12-18" },
      AUTEUR,
      NOW,
    );
    expect(r.ok).toBe(true);
    expect(h.envoyer).toHaveBeenCalledWith(
      ID,
      null,
      undefined,
      true,
      "apporteur-appel-renvoi-ap-1",
    );
  });

  it("il va signer sans renvoi, lien qui expire avant la date : le dit", async () => {
    h.origine.mockResolvedValue(new Date("2026-11-20T10:00:00Z")); // dernier jour : 19/12
    const r = await noterAppel(
      { ...base, decision: "va_signer", revoirLe: "2026-12-20" },
      AUTEUR,
      NOW,
    );
    expect(r).toEqual({ ok: true, message: "Appel noté. Le lien expire le 19/12 : renvoyez-le." });
  });

  it("refuse un dossier signé, classé ou introuvable", async () => {
    h.findUnique.mockResolvedValue({
      id: ID,
      statut: "a_verifier",
      signeParApporteurAt: NOW,
      submissionId: null,
      effaceLe: null,
    });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    h.findUnique.mockResolvedValue({
      id: ID,
      statut: "dossier_en_cours",
      signeParApporteurAt: null,
      submissionId: null,
      effaceLe: null,
    });
    h.retrait.mockResolvedValue({ remisLe: null });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    h.findUnique.mockResolvedValue(null);
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("noter un appel : course, reprise, effacement", () => {
  it("deux appels simultanés : un seul « Rappeler » est accepté comme premier appel", async () => {
    // Le décompte lit la « base » : sans verrou les deux liraient 0.
    const lignes: unknown[] = [];
    h.count.mockImplementation(async () => lignes.length);
    h.create.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 5));
      lignes.push({});
      return { id: `ap-${lignes.length}` };
    });
    const [r1, r2] = await Promise.all([
      noterAppel(base, AUTEUR, NOW),
      noterAppel(base, { adminId: "adm-2", nom: "Autre" }, NOW),
    ]);
    expect([r1.ok, r2.ok].sort()).toEqual([false, true]);
    expect(lignes).toHaveLength(1);
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.lock).toHaveBeenCalledTimes(2);
  });

  it("le verrou est pris avant le décompte, dans la transaction", async () => {
    const ordre: string[] = [];
    h.lock.mockImplementation(async () => ordre.push("verrou"));
    h.count.mockImplementation(async () => {
      ordre.push("décompte");
      return 0;
    });
    await noterAppel(base, AUTEUR, NOW);
    expect(ordre).toEqual(["verrou", "décompte"]);
  });

  it("reprise : même décision du même administrateur il y a moins de 10 min → aucune nouvelle ligne", async () => {
    h.findFirst.mockResolvedValue({ id: "ap-0", revoirLe: new Date("2026-12-14T00:00:00Z") });
    h.count.mockResolvedValue(1); // sans la reprise, le rappel serait refusé (2e appel)
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r).toEqual({ ok: true, message: "Appel déjà noté." });
    expect(h.create).not.toHaveBeenCalled();
    expect(h.logCreate).not.toHaveBeenCalled();
    const where = h.findFirst.mock.calls[0]![0].where;
    expect(where.parAdminId).toBe("adm-1");
    expect(where.decision).toBe("rappeler");
    expect(where.appeleAt.gte).toEqual(new Date(NOW.getTime() - 10 * 60_000));
  });

  it("le renvoi du lien échoue, puis réessai : même clé d'envoi, aucune seconde ligne", async () => {
    const entree = { ...base, decision: "va_signer", renvoyerLien: true, revoirLe: "2026-12-18" };
    h.envoyer.mockResolvedValueOnce({ ok: false, message: "Relais indisponible." });
    const r1 = await noterAppel(entree, AUTEUR, NOW);
    expect(r1.ok).toBe(false);
    expect(h.create).toHaveBeenCalledTimes(1);
    h.findFirst.mockResolvedValue({ id: "ap-1", revoirLe: new Date("2026-12-18T00:00:00Z") });
    const r2 = await noterAppel(entree, AUTEUR, NOW);
    expect(r2).toEqual({ ok: true, message: "Appel noté. Lien renvoyé." });
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.envoyer.mock.calls[1]![4]).toBe("apporteur-appel-renvoi-ap-1");
  });

  it("clore : jamais de ligne « clore » sans classement (ordre : classement puis écriture)", async () => {
    const ordre: string[] = [];
    h.classer.mockImplementation(async () => {
      ordre.push("classer");
      return { ok: true, message: "ok" };
    });
    h.create.mockImplementation(async () => {
      ordre.push("écrire");
      return { id: "ap-1" };
    });
    await noterAppel(
      { ...base, decision: "clore", revoirLe: undefined, motif: "Ne souhaite pas" },
      AUTEUR,
      NOW,
    );
    expect(ordre).toEqual(["classer", "écrire"]);
  });

  it("dossier effacé (RGPD) : refusé, hors et dans la transaction", async () => {
    h.findUnique.mockResolvedValue({
      id: ID,
      statut: "dossier_en_cours",
      signeParApporteurAt: null,
      submissionId: null,
      effaceLe: NOW,
    });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    // Effacé entre la première lecture et le verrou.
    h.findUnique
      .mockResolvedValueOnce({
        id: ID,
        statut: "dossier_en_cours",
        signeParApporteurAt: null,
        submissionId: null,
        effaceLe: null,
      })
      .mockResolvedValueOnce({
        statut: "dossier_en_cours",
        signeParApporteurAt: null,
        effaceLe: NOW,
      });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("signé entre la première lecture et le verrou : refusé sous le verrou", async () => {
    h.findUnique
      .mockResolvedValueOnce({
        id: ID,
        statut: "dossier_en_cours",
        signeParApporteurAt: null,
        submissionId: null,
        effaceLe: null,
      })
      .mockResolvedValueOnce({ statut: "a_verifier", signeParApporteurAt: NOW, effaceLe: null });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("sous le verrou", () => {
  it("le retrait est relu APRÈS le verrou, dans la transaction : un classement tardif refuse l'appel", async () => {
    h.retrait.mockResolvedValue({ remisLe: null });
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r).toEqual({ ok: false, message: "Ce dossier est classé." });
    expect(h.ordre).toEqual(["verrou", "retrait"]);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("un dossier remis dans le réseau (remisLe posé) peut de nouveau être appelé", async () => {
    h.retrait.mockResolvedValue({ remisLe: new Date() });
    expect((await noterAppel(base, AUTEUR, NOW)).ok).toBe(true);
  });
});

describe("reprise < 10 min", () => {
  it("même date : « Appel déjà noté », rien d'écrit", async () => {
    h.findFirst.mockResolvedValue({ id: "ap-0", revoirLe: new Date("2026-12-14T00:00:00Z") });
    const r = await noterAppel(base, AUTEUR, NOW);
    expect(r).toEqual({ ok: true, message: "Appel déjà noté." });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("autre date : refusée avec un message clair, jamais ignorée en silence", async () => {
    h.findFirst.mockResolvedValue({ id: "ap-0", revoirLe: new Date("2026-12-14T00:00:00Z") });
    const r = await noterAppel({ ...base, revoirLe: "2026-12-20" }, AUTEUR, NOW);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("14/12");
    expect(r.message).toContain("nouvelle date n'a pas été enregistrée");
    expect(h.create).not.toHaveBeenCalled();
  });
});
