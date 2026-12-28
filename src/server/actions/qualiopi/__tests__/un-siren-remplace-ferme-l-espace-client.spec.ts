/**
 * ADR 0086, point 13 : remplacer ou vider le SIREN d'une fiche, ou y écrire le SIRET d'une autre
 * entreprise, ferme son espace client, dans la même transaction que sa trace. Ici la décision, l'ordre des verrous et la trace ; les accès réellement
 * fermés et l'annulation se prouvent sur Postgres (`tests/integration/emails-manuels/espace-client-acces.spec.ts`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  ordre: [] as string[],
  /** Ce que la base rend HORS transaction, puis SOUS le verrou de la fiche. */
  avantVerrou: {} as Record<string, unknown>,
  sousVerrou: {} as Record<string, unknown>,
  retirer: vi.fn(),
  update: vi.fn(),
  /** `activityLog.create` du client de TRANSACTION : la seule voie admise pour la trace du SIREN. */
  trace: vi.fn(),
  /** Voie interdite : le client global. */
  traceHorsTransaction: vi.fn(),
  /** La ligne générale `qualiopi.client.update`, après la transaction. */
  log: vi.fn(),
  contexte: vi.fn(),
  fait: vi.fn(),
  tx: null as unknown,
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: async () => (m.ordre.push("verrou siren"), 1),
    $queryRaw: async (sql: TemplateStringsArray) => {
      m.ordre.push(
        /FROM clients .*FOR UPDATE$/.test(sql.join("?")) ? "verrou fiche" : "autre verrou",
      );
      return [];
    },
    activityLog: { create: (a: unknown) => (m.ordre.push("trace"), m.trace(a)) },
    client: {
      findUnique: async () => (m.ordre.includes("verrou fiche") ? m.sousVerrou : m.avantVerrou),
      findMany: async () => [],
      update: (a: unknown) => (m.ordre.push("écriture"), m.update(a), { type: "entreprise" }),
    },
  };
  m.tx = tx;
  return {
    prisma: {
      client: { findUnique: async () => m.avantVerrou },
      activityLog: { create: m.traceHorsTransaction },
      $transaction: async (fn: (t: unknown) => unknown) => {
        m.ordre.push("début");
        const rendu = await fn(tx);
        m.ordre.push("validée");
        return rendu;
      },
    },
  };
});
vi.mock("@/features/dossier-client/couper-acces-espace-client", () => ({
  verrouillerFichePourAcces: async () => void m.ordre.push("verrou trop faible"),
  retirerMembresEspaceClient: async (...a: unknown[]) => (m.ordre.push("retrait"), m.retirer(...a)),
  retirerMembresSansLeurAdresse: async () => 0,
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u1", role: "admin" }),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: (...a: unknown[]) => m.log(...a),
}));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: async () => null,
  emettreFaitClient: async () => (m.ordre.push("fait"), m.fait()),
}));
vi.mock("@/server/qualiopi/journal/contexte-requete", () => ({
  contexteRequeteQualiopi: async () => (m.ordre.push("contexte"), m.contexte()),
}));

import { filtrerChangesJournal } from "@/server/journal/journaliser";
import { updateClientAction } from "../clients";

const ID = "550e8400-e29b-41d4-a716-446655440099";
// Fictifs, clé de Luhn valide : ceux des specs voisins.
const SIREN_A = "732829320";
const SIRET_A = "73282932000074";
const SIRET_A2 = "73282932000009";
const SIREN_B = "552100554";

const enBase = (siren: string | null, siret: string | null) => {
  m.avantVerrou = m.sousVerrou = { type: "entreprise", siren, siret };
};
const modifier = async (champs: object) => {
  const r = await updateClientAction({ id: ID, ...champs });
  expect(r).toHaveProperty("data");
  return (r as { data: { avertissement?: string } }).data.avertissement;
};
/** Les `changes` de l'unique trace du SIREN ; `null` si aucune n'est écrite. */
const trace = () => {
  expect(m.traceHorsTransaction).not.toHaveBeenCalled();
  expect(m.trace.mock.calls.length).toBeLessThanOrEqual(1);
  const data = m.trace.mock.calls[0]?.[0].data;
  if (data === undefined) return null;
  expect(data).toMatchObject({
    action: "qualiopi.client.siren_change",
    targetType: "Client",
    targetId: ID,
    adminUserId: "u1",
    ipAddress: "0123456789abcdef",
    userAgent: "Navigateur de test",
  });
  return data.changes;
};
const FERMES = /accès à l'espace client ont été fermés/;

beforeEach(() => {
  vi.clearAllMocks();
  m.ordre.length = 0;
  m.retirer.mockResolvedValue(2);
  m.trace.mockResolvedValue({ id: "trace" });
  m.contexte.mockResolvedValue({ ipAddress: "0123456789abcdef", userAgent: "Navigateur de test" });
  enBase(null, null);
});

describe("SIREN d'une fiche et accès à son espace client", () => {
  it("remplacé : accès coupés dans la même transaction, tracés ; SIREN, fiche, membres, puis écriture", async () => {
    enBase(SIREN_A, null);
    await modifier({ siren: SIREN_B });
    expect(m.retirer.mock.calls).toEqual([[m.tx, { clientId: ID }, "entreprise_changee", "u1"]]);
    expect(m.ordre).toEqual([
      "contexte",
      "début",
      "verrou siren",
      "verrou fiche",
      "retrait",
      "écriture",
      "trace",
      "fait",
      "validée",
    ]);
    expect(trace()).toEqual({
      sirenAvant: SIREN_A,
      sirenApres: SIREN_B,
      accesEspaceClientRetires: 2,
    });
  });

  it("vidé : coupé aussi, sinon vider puis ressaisir contournerait la règle", async () => {
    enBase(SIREN_A, null);
    await modifier({ siren: null });
    expect(m.retirer).toHaveBeenCalledOnce();
    expect(trace()).toMatchObject({ sirenAvant: SIREN_A, sirenApres: null });
  });

  it("SIRET seul, sur une fiche sans SIREN : effacé, il emporte le SIREN qu'il donnait", async () => {
    enBase(null, SIRET_A);
    await modifier({ siret: null });
    expect(m.retirer).toHaveBeenCalledOnce();
    expect(trace()).toMatchObject({ sirenAvant: SIREN_A, sirenApres: null });
  });

  it("aucun accès à couper : le changement se trace quand même, avec zéro", async () => {
    m.retirer.mockResolvedValue(0);
    enBase(SIREN_A, null);
    await modifier({ siren: SIREN_B });
    expect(trace()).toEqual({
      sirenAvant: SIREN_A,
      sirenApres: SIREN_B,
      accesEspaceClientRetires: 0,
    });
  });

  it("premier SIREN posé : rien n'est coupé, mais il se trace", async () => {
    await modifier({ siren: SIREN_A });
    expect(m.retirer).not.toHaveBeenCalled();
    expect(trace()).toEqual({
      sirenAvant: null,
      sirenApres: SIREN_A,
      accesEspaceClientRetires: 0,
    });
  });

  it("même SIREN effectif : ni coupure ni trace", async () => {
    const cas: Array<[string | null, string | null, object]> = [
      [SIREN_A, null, { siren: SIREN_A }],
      [SIREN_A, null, { siret: SIRET_A }],
      [null, SIRET_A, { siren: SIREN_A }],
      [SIREN_A, SIRET_A, { siret: null }],
      // SIRET contraire DÉJÀ en base, réenregistré tel quel : chaque « Enregistrer » couperait les accès.
      [SIREN_B, SIRET_A, { siret: SIRET_A }],
      [SIREN_B, "732 829 320 00074", { siret: SIRET_A }],
      // Autre établissement de la même entreprise.
      [SIREN_A, SIRET_A, { siret: SIRET_A2 }],
    ];
    for (const [siren, siret, champs] of cas) {
      m.trace.mockClear();
      enBase(siren, siret);
      await modifier(champs);
      expect(m.retirer, JSON.stringify(champs)).not.toHaveBeenCalled();
      expect(trace(), JSON.stringify(champs)).toBeNull();
    }
  });

  it("un SIREN posé entre la lecture et le verrou compte : c'est la relecture qui décide", async () => {
    m.sousVerrou = { type: "entreprise", siren: SIREN_A, siret: null };
    await modifier({ siren: SIREN_B });
    expect(m.retirer).toHaveBeenCalledOnce();
    expect(trace()).toMatchObject({ sirenAvant: SIREN_A, sirenApres: SIREN_B });
  });

  it("ni SIREN ni SIRET transmis : la fiche n'est pas verrouillée", async () => {
    enBase(SIREN_A, null);
    await modifier({ notes: "x" });
    expect(m.ordre).toEqual(["début", "écriture", "fait", "validée"]);
    expect(trace()).toBeNull();
  });

  it("la ligne générale reste, après la transaction, sans redire la trace", async () => {
    enBase(SIREN_A, null);
    m.log.mockImplementation(() => m.ordre.push("ligne générale"));
    await modifier({ siren: SIREN_B });
    expect(m.ordre.at(-1)).toBe("ligne générale");
    expect(m.log).toHaveBeenCalledOnce();
    expect(m.log.mock.calls[0]?.[0]).toMatchObject({
      action: "qualiopi.client.update",
      changes: { siren: SIREN_B },
    });
    expect(m.log.mock.calls[0]?.[0].changes).not.toHaveProperty("sirenAvant");
  });

  it("le filtre du journal laisse les identifiants et le compte lisibles", () => {
    const changes = {
      sirenAvant: SIREN_A,
      sirenAvantBrut: "12AB",
      sirenApres: SIREN_B,
      siretAvant: SIRET_A,
      siretApres: SIRET_A2,
      accesEspaceClientRetires: 2,
    };
    expect(filtrerChangesJournal(changes)).toEqual(changes);
  });
});

describe("SIRET d'une autre entreprise, SIREN en base conservé (lot A9)", () => {
  it("écrit : accès fermés, les deux SIRET tracés, SIREN intact, l'avertissement le dit", async () => {
    enBase(SIREN_B, null);
    const avertissement = await modifier({ siret: SIRET_A });
    expect(m.retirer.mock.calls).toEqual([[m.tx, { clientId: ID }, "entreprise_changee", "u1"]]);
    expect(trace()).toEqual({
      sirenAvant: SIREN_B,
      sirenApres: SIREN_B,
      siretAvant: null,
      siretApres: SIRET_A,
      accesEspaceClientRetires: 2,
    });
    expect(m.update.mock.calls[0]?.[0].data).toMatchObject({ siret: SIRET_A });
    expect(m.update.mock.calls[0]?.[0].data).not.toHaveProperty("siren");
    expect(avertissement).toMatch(/SIREN ne correspond pas au SIRET/);
    expect(avertissement).toMatch(FERMES);
  });

  it("aucun accès à fermer : tracé, mais l'avertissement ne parle pas d'accès", async () => {
    m.retirer.mockResolvedValue(0);
    enBase(SIREN_B, null);
    const avertissement = await modifier({ siret: SIRET_A });
    expect(trace()).toMatchObject({ siretApres: SIRET_A, accesEspaceClientRetires: 0 });
    expect(avertissement).toMatch(/SIREN ne correspond pas au SIRET/);
    expect(avertissement).not.toMatch(FERMES);
  });

  it("le SIRET comparé est celui lu SOUS le verrou", async () => {
    enBase(SIREN_B, SIRET_A);
    m.sousVerrou = { type: "entreprise", siren: SIREN_B, siret: SIRET_A2 };
    await modifier({ siret: SIRET_A });
    expect(m.retirer).toHaveBeenCalledOnce();
    expect(trace()).toMatchObject({ siretAvant: SIRET_A2, siretApres: SIRET_A });
  });
});

describe("SIREN mal formé en base", () => {
  it("compte comme vide, rien n'est fermé ; la trace garde la valeur brute", async () => {
    enBase("12AB", null);
    await modifier({ siren: SIREN_A });
    expect(m.retirer).not.toHaveBeenCalled();
    expect(trace()).toEqual({
      sirenAvant: null,
      sirenAvantBrut: "12AB",
      sirenApres: SIREN_A,
      accesEspaceClientRetires: 0,
    });
  });

  it("un SIREN bien formé n'a pas de valeur brute à garder", async () => {
    enBase(SIREN_A, null);
    await modifier({ siren: SIREN_B });
    expect(trace()).not.toHaveProperty("sirenAvantBrut");
  });
});

describe("sans trace, pas de changement", () => {
  const refus = { error: expect.stringMatching(/pas été enregistrée.*trace/) };

  it("trace en échec : refus lisible, transaction annulée, ni fait ni ligne générale", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // Le message d'une erreur de base peut citer les valeurs écrites.
    m.trace.mockRejectedValue(new Error(`échec sur ${SIREN_A}`));
    enBase(SIREN_A, null);
    const r = await updateClientAction({ id: ID, siren: SIREN_B });
    expect(r).toEqual(refus);
    expect(m.ordre).not.toContain("validée");
    expect(m.fait).not.toHaveBeenCalled();
    expect(m.log).not.toHaveBeenCalled();
    expect(JSON.stringify([r, erreurs.mock.calls])).not.toContain(SIREN_A);
    erreurs.mockRestore();
  });

  it("contexte de requête illisible : même refus, aucune transaction ouverte", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.contexte.mockRejectedValue(new Error("en-têtes"));
    enBase(SIREN_A, null);
    expect(await updateClientAction({ id: ID, siren: SIREN_B })).toEqual(refus);
    expect(m.ordre).not.toContain("début");
    erreurs.mockRestore();
  });

  it("une autre panne remonte telle quelle", async () => {
    m.fait.mockRejectedValueOnce(new Error("file en panne"));
    enBase(SIREN_A, null);
    await expect(updateClientAction({ id: ID, siren: SIREN_B })).rejects.toThrow("file en panne");
  });
});
