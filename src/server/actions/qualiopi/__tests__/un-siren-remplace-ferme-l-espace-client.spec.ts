/**
 * ADR 0086, point 13 : remplacer ou vider le SIREN d'une fiche ferme son espace client, dans la même
 * transaction, avec une trace. Ici la décision, l'ordre des verrous et la trace ; les accès réellement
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
  log: vi.fn(),
  tx: null as unknown,
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: async () => (m.ordre.push("verrou siren"), 1),
    client: {
      findUnique: async () => (m.ordre.includes("verrou fiche") ? m.sousVerrou : m.avantVerrou),
      findMany: async () => [],
      update: (a: unknown) => (m.ordre.push("écriture"), m.update(a)),
    },
  };
  m.tx = tx;
  return {
    prisma: {
      client: { findUnique: async () => m.avantVerrou },
      $transaction: async (fn: (t: unknown) => unknown) => fn(tx),
    },
  };
});
vi.mock("@/features/dossier-client/couper-acces-espace-client", () => ({
  verrouillerFichePourAcces: async () => void m.ordre.push("verrou fiche"),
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
  emettreFaitClient: async () => undefined,
}));

import { filtrerChangesJournal } from "@/server/journal/journaliser";
import { updateClientAction } from "../clients";

const ID = "550e8400-e29b-41d4-a716-446655440099";
// Fictifs, clé de Luhn valide : ceux des specs voisins.
const SIREN_A = "732829320";
const SIRET_A = "73282932000074";
const SIREN_B = "552100554";

const enBase = (siren: string | null, siret: string | null) => {
  m.avantVerrou = m.sousVerrou = { type: "entreprise", siren, siret };
};
const modifier = async (champs: object) => {
  expect(await updateClientAction({ id: ID, ...champs })).toHaveProperty("data");
};
const trace = () => {
  const { sirenAvant, sirenApres, accesEspaceClientRetires } = m.log.mock.calls[0]?.[0].changes;
  return { sirenAvant, sirenApres, accesEspaceClientRetires };
};
const AUCUNE = {
  sirenAvant: undefined,
  sirenApres: undefined,
  accesEspaceClientRetires: undefined,
};

beforeEach(() => {
  vi.clearAllMocks();
  m.ordre.length = 0;
  m.retirer.mockResolvedValue(2);
  enBase(null, null);
});

describe("SIREN d'une fiche et accès à son espace client", () => {
  it("remplacé : accès coupés dans la même transaction, tracés ; SIREN, fiche, membres, puis écriture", async () => {
    enBase(SIREN_A, null);
    await modifier({ siren: SIREN_B });
    expect(m.retirer.mock.calls).toEqual([[m.tx, { clientId: ID }, "acces_coupes"]]);
    expect(m.ordre).toEqual(["verrou siren", "verrou fiche", "retrait", "écriture"]);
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

  it("aucun accès à couper : le changement se trace quand même, sans compte", async () => {
    m.retirer.mockResolvedValue(0);
    enBase(SIREN_A, null);
    await modifier({ siren: SIREN_B });
    expect(trace()).toEqual({ ...AUCUNE, sirenAvant: SIREN_A, sirenApres: SIREN_B });
  });

  it("premier SIREN posé : rien n'est coupé, mais il se trace", async () => {
    await modifier({ siren: SIREN_A });
    expect(m.retirer).not.toHaveBeenCalled();
    expect(trace()).toEqual({ ...AUCUNE, sirenAvant: null, sirenApres: SIREN_A });
  });

  it("même SIREN effectif : ni coupure ni trace", async () => {
    const cas: Array<[string | null, string | null, object]> = [
      [SIREN_A, null, { siren: SIREN_A }],
      [SIREN_A, null, { siret: SIRET_A }],
      [null, SIRET_A, { siren: SIREN_A }],
      [SIREN_A, SIRET_A, { siret: null }],
      // SIRET contraire au SIREN en base : le SIREN est conservé (lot A9).
      [SIREN_B, null, { siret: SIRET_A }],
    ];
    for (const [siren, siret, champs] of cas) {
      m.log.mockClear();
      enBase(siren, siret);
      await modifier(champs);
      expect(m.retirer, JSON.stringify(champs)).not.toHaveBeenCalled();
      expect(trace(), JSON.stringify(champs)).toEqual(AUCUNE);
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
    expect(m.ordre).toEqual(["écriture"]);
    expect(trace()).toEqual(AUCUNE);
  });

  it("le filtre du journal laisse les deux SIREN et le compte lisibles", () => {
    const changes = { sirenAvant: SIREN_A, sirenApres: SIREN_B, accesEspaceClientRetires: 2 };
    expect(filtrerChangesJournal(changes)).toEqual(changes);
  });
});
