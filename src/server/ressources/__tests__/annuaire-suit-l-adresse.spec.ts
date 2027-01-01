/**
 * Changement d'adresse d'un formateur : sa ligne d'annuaire reçoit la nouvelle adresse, ses
 * liens en attente sont fermés, ses sessions ouvertes tombent. Fausse base en mémoire qui
 * applique vraiment les filtres.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface Fiche {
  id: string;
  email: string;
  trainerId: string | null;
}
interface Lien {
  recipientId: string;
  usedAt: Date | null;
}

const h = vi.hoisted(() => ({
  fiches: [] as unknown[],
  liens: [] as unknown[],
  cookie: null as string | null,
  panne: false,
  trace: vi.fn(),
  operations: vi.fn((): unknown[] => []),
}));

vi.mock("@/lib/prisma", () => {
  const fiches = () => h.fiches as Fiche[];
  const liens = () => h.liens as Lien[];
  return {
    prisma: {
      documentRecipient: {
        findMany: async (a: { where: { trainerId: string } }) =>
          fiches().filter((f) => f.trainerId === a.where.trainerId),
        findFirst: async (a: { where: { email: string; id: { notIn: string[] } } }) =>
          fiches().find(
            (f) =>
              f.email.toLowerCase() === a.where.email.toLowerCase() &&
              !a.where.id.notIn.includes(f.id),
          ) ?? null,
        findUnique: async (a: { where: { id: string } }) => {
          const f = fiches().find((x) => x.id === a.where.id);
          return f ? { ...f, nom: null, role: "formateur", actif: true } : null;
        },
        updateMany: async (a: { where: { id: { in: string[] } }; data: { email: string } }) => {
          if (h.panne) throw new Error("base indisponible");
          for (const f of fiches()) if (a.where.id.in.includes(f.id)) f.email = a.data.email;
        },
      },
      ressourcesMagicLink: {
        updateMany: async (a: {
          where: { recipientId: { in: string[] }; usedAt: null };
          data: { usedAt: Date };
        }) => {
          for (const l of liens())
            if (a.where.recipientId.in.includes(l.recipientId) && l.usedAt === a.where.usedAt)
              l.usedAt = a.data.usedAt;
        },
      },
      $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
    },
  };
});
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTraceRemplacement: h.trace,
  operationsTrace: h.operations,
}));
vi.mock("@/server/ressources/cookie", () => ({ getRessourcesToken: async () => h.cookie }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { signFormateurSession } from "@/lib/formateur-session";
import { empreinteSessionFormateur } from "@/server/qualiopi/formateurs-independants/version-session";
import { getRecipientSession } from "../guard";
import { suivreAdresseFormateur } from "../suivre-adresse-formateur";

const ANCIENNE = "camille@exemple.test";
const NOUVELLE = "nouvelle@exemple.test";
const fiches = () => h.fiches as Fiche[];
const liens = () => h.liens as Lien[];
const ouvrir = (empreinte?: string) =>
  signFormateurSession("r1", "ressources", undefined, undefined, empreinte);

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-0123456789abcdef0123456789";
});

beforeEach(() => {
  h.fiches = [
    { id: "r1", email: ANCIENNE, trainerId: "t1" },
    { id: "r2", email: "sam@exemple.test", trainerId: "t2" },
  ];
  h.liens = [
    { recipientId: "r1", usedAt: null },
    { recipientId: "r2", usedAt: null },
  ];
  h.cookie = null;
  h.panne = false;
  h.trace.mockReset().mockResolvedValue([]);
  h.operations.mockClear();
});

describe("l'annuaire ressources suit l'adresse du formateur", () => {
  it("la ligne liée reçoit la nouvelle adresse, les autres ne bougent pas", async () => {
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(fiches().map((f) => f.email)).toEqual([NOUVELLE, "sam@exemple.test"]);
    expect(h.trace).toHaveBeenCalledWith(
      { adresses: [ANCIENNE], fiches: [{ entiteType: "Trainer", entiteId: "t1" }] },
      "formateur_adresse",
      "t1",
    );
  });

  it("une ligne effacée n'est pas réécrite, la ligne normale à côté suit", async () => {
    const effacee = "ERASED:0123abcd@Erased.Local";
    fiches().push({ id: "r3", email: effacee, trainerId: "t1" });
    liens().push({ recipientId: "r3", usedAt: null });
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(fiches().map((f) => f.email)).toEqual([NOUVELLE, "sam@exemple.test", effacee]);
    expect(liens()[0]!.usedAt).toBeInstanceOf(Date);
    expect(liens()[2]!.usedAt).toBeNull();
    expect(h.trace).toHaveBeenCalledWith(
      { adresses: [ANCIENNE], fiches: [{ entiteType: "Trainer", entiteId: "t1" }] },
      "formateur_adresse",
      "t1",
    );
  });

  it("que des lignes effacées : aucune écriture ni trace", async () => {
    const effacee = "erased:0123abcd@erased.local";
    fiches()[0]!.email = effacee;
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(fiches()[0]!.email).toBe(effacee);
    expect(liens()[0]!.usedAt).toBeNull();
    expect(h.trace).not.toHaveBeenCalled();
    expect(h.operations).not.toHaveBeenCalled();
  });

  it("la trace de l'ancienne adresse est écrite avec le changement", async () => {
    const lignes = [{ empreinte: "e" }];
    h.trace.mockResolvedValue(lignes);
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(h.operations).toHaveBeenCalledWith(expect.anything(), lignes);
  });

  it("ses liens en attente sont fermés, pas ceux des autres", async () => {
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(liens()[0]!.usedAt).toBeInstanceOf(Date);
    expect(liens()[1]!.usedAt).toBeNull();
  });

  it("la session ouverte sous l'ancienne adresse tombe", async () => {
    h.cookie = await ouvrir(empreinteSessionFormateur(ANCIENNE)!);
    expect(await getRecipientSession()).not.toBeNull();
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(await getRecipientSession()).toBeNull();
  });

  it("une session sans empreinte reste acceptée", async () => {
    h.cookie = await ouvrir();
    await suivreAdresseFormateur("t1", NOUVELLE);
    expect(await getRecipientSession()).not.toBeNull();
  });

  it("même adresse à la casse près : rien n'est écrit", async () => {
    await suivreAdresseFormateur("t1", "Camille@Exemple.test");
    expect(fiches()[0]!.email).toBe(ANCIENNE);
    expect(liens()[0]!.usedAt).toBeNull();
  });

  it("adresse déjà portée par une autre ligne : la ligne liée suit, l'autre ne bouge pas", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
    await suivreAdresseFormateur("t1", "SAM@exemple.test");
    expect(fiches()).toEqual([
      { id: "r1", email: "SAM@exemple.test", trainerId: "t1" },
      { id: "r2", email: "sam@exemple.test", trainerId: "t2" },
    ]);
    expect(liens()[0]!.usedAt).toBeInstanceOf(Date);
    expect(liens()[1]!.usedAt).toBeNull();
    expect(journal).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(journal.mock.calls)).not.toContain("@");
    journal.mockRestore();
  });

  it.each(["trace", "base"])("panne (%s) : ne lève pas, journal sans adresse", async (ou) => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    if (ou === "trace") h.trace.mockRejectedValue(new Error("trace impossible"));
    else h.panne = true;
    await expect(suivreAdresseFormateur("t1", NOUVELLE)).resolves.toBeUndefined();
    expect(fiches()[0]!.email).toBe(ANCIENNE);
    expect(journal).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(journal.mock.calls)).not.toContain("@");
    journal.mockRestore();
  });
});
