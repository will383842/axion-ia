import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown> & {
  id: string;
  apporteurId: string;
  statut: string;
  numero: number;
};
type Arg = {
  where: Record<string, unknown> & {
    id?: string;
    apporteurId?: string;
    statut?: unknown;
    enregistreAt?: unknown;
  };
  data: Record<string, unknown>;
  orderBy?: unknown;
};
const lignes: Ligne[] = [];
let seq = 0;

vi.mock("@/lib/prisma", () => {
  const actif = (l: Ligne) => ["propose", "accepte", "enregistre"].includes(l.statut);
  return {
    prisma: {
      apporteurAvenant: {
        findFirst: vi.fn(async ({ where, orderBy }: Arg) => {
          let r = lignes.filter((l) => l.apporteurId === where.apporteurId);
          if (typeof where.statut === "string") r = r.filter((l) => l.statut === where.statut);
          else if (where.statut) {
            const dans = (where.statut as { in: string[] }).in;
            r = r.filter((l) => dans.includes(l.statut));
          }
          if (orderBy) r = [...r].sort((a, b) => b.numero - a.numero);
          return r[0] ?? null;
        }),
        findUnique: vi.fn(async ({ where }: Arg) => lignes.find((l) => l.id === where.id) ?? null),
        findMany: vi.fn(async ({ where }: Arg) => {
          const ids = (where.apporteurId as { in: string[] } | undefined)?.in ?? [];
          return lignes.filter(
            (l) => ids.includes(l.apporteurId) && (!where.statut || l.statut === where.statut),
          );
        }),
        create: vi.fn(async ({ data }: Arg) => {
          if (
            lignes.some(
              (l) => l.apporteurId === data.apporteurId && actif(l) && actif(data as Ligne),
            )
          ) {
            throw Object.assign(new Error("unique"), { code: "P2002" });
          }
          const l = { id: `id-${++seq}`, enregistreAt: null, ...data } as unknown as Ligne;
          lignes.push(l);
          return l;
        }),
        updateMany: vi.fn(async ({ where, data }: Arg) => {
          const l = lignes.find(
            (x) =>
              x.id === where.id &&
              x.statut === where.statut &&
              (where.enregistreAt !== null || x.enregistreAt === null),
          );
          if (!l) return { count: 0 };
          Object.assign(l, data);
          return { count: 1 };
        }),
      },
    },
  };
});

import {
  AvenantErreur,
  STATUTS_AVENANT,
  avenantActif,
  changerStatut,
  creerProposition,
  lireAvenantEnregistre,
  lireAvenantsEnregistres,
  transitionAutorisee,
} from "../depot";

const A = "00000000-0000-4000-8000-000000000001";
const entree = (apporteurId = A) => ({
  apporteurId,
  versionCible: "2.8",
  versionDepart: "2.6",
  texteAvenant: "Texte fictif de l'avenant.",
  texteAvenantSha256: "a".repeat(64),
  texteContratSha256: "b".repeat(64),
});

beforeEach(() => {
  lignes.length = 0;
  seq = 0;
});

describe("transitions de statut", () => {
  const permises = new Set([
    "propose>accepte",
    "propose>decline",
    "propose>retire",
    "accepte>enregistre",
    "accepte>retire",
  ]);
  for (const de of STATUTS_AVENANT)
    for (const vers of STATUTS_AVENANT)
      it(`${de} → ${vers} : ${permises.has(`${de}>${vers}`) ? "permise" : "interdite"}`, () => {
        expect(transitionAutorisee(de, vers)).toBe(permises.has(`${de}>${vers}`));
      });
});

describe("dépôt des avenants", () => {
  it("crée une proposition numérotée à partir de 1", async () => {
    const l = await creerProposition(entree());
    expect(l.statut).toBe("propose");
    expect(l.numero).toBe(1);
    expect((await avenantActif(A))?.id).toBe(l.id);
  });

  it("refuse une seconde ligne active pour le même apporteur", async () => {
    await creerProposition(entree());
    await expect(creerProposition(entree())).rejects.toMatchObject({ code: "deja_actif" });
  });

  it("traduit un refus de l'index unique en erreur claire", async () => {
    await creerProposition(entree());
    // l'index partiel gagne la course même si la lecture ne voyait rien
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.apporteurAvenant.findFirst)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    await expect(creerProposition(entree())).rejects.toBeInstanceOf(AvenantErreur);
  });

  it("deux lignes (n° 1 enregistré, n° 2 en cours) : la ligne en cours est rendue d'abord, quel que soit l'ordre", async () => {
    const un = await creerProposition(entree());
    await changerStatut(un.id, "accepte", { preuve: {} });
    await changerStatut(un.id, "enregistre", { enregistreAt: new Date("2026-12-01T00:00:00Z") });
    expect((await avenantActif(A))?.id).toBe(un.id);
    // Posée quand l'interrupteur était allumé (éteint, la proposition d'une seconde ligne est refusée).
    const deux = {
      id: "id-deux",
      apporteurId: A,
      numero: 2,
      statut: "propose",
      enregistreAt: null,
    } as unknown as (typeof lignes)[number];
    lignes.push(deux);
    expect((await avenantActif(A))?.id).toBe(deux.id);
    lignes.reverse();
    expect((await avenantActif(A))?.id).toBe(deux.id);
    // le n° 2 retiré : la ligne enregistrée reprend la main
    await changerStatut(deux.id, "retire");
    expect((await avenantActif(A))?.id).toBe(un.id);
  });

  it("autorise une nouvelle proposition après un refus, numéro suivant", async () => {
    const l = await creerProposition(entree());
    await changerStatut(l.id, "decline");
    expect(await avenantActif(A)).toBeNull();
    const l2 = await creerProposition(entree());
    expect(l2.numero).toBe(2);
  });

  it("une autre personne n'est pas gênée", async () => {
    await creerProposition(entree());
    await expect(
      creerProposition(entree("00000000-0000-4000-8000-000000000002")),
    ).resolves.toBeTruthy();
  });

  it("refuse les transitions interdites", async () => {
    const l = await creerProposition(entree());
    await expect(changerStatut(l.id, "enregistre")).rejects.toMatchObject({
      code: "transition_interdite",
    });
    await changerStatut(l.id, "decline");
    await expect(changerStatut(l.id, "accepte")).rejects.toMatchObject({
      code: "transition_interdite",
    });
  });

  it("introuvable", async () => {
    await expect(changerStatut("nope", "retire")).rejects.toMatchObject({ code: "introuvable" });
  });

  it("refus : la preuve transmise est écrite ; sans preuve, rien n'est ajouté", async () => {
    const l = await creerProposition(entree());
    const preuve = { refuseAt: "2027-01-05T10:00:00.000Z", empreinteTexte: "a" };
    expect((await changerStatut(l.id, "decline", { preuve }))?.preuve).toEqual(preuve);
    const autre = await creerProposition(entree());
    expect((await changerStatut(autre.id, "decline"))?.preuve ?? null).toBeNull();
  });

  it("accepte puis enregistre : preuve gardée, date d'effet fixée une seule fois", async () => {
    const l = await creerProposition(entree());
    const acc = await changerStatut(l.id, "accepte", { preuve: { cases: [true, true] } });
    expect(acc?.accepteAt).toBeInstanceOf(Date);
    expect(acc?.preuve).toEqual({ cases: [true, true] });
    const effet = new Date("2026-12-01T00:00:00Z");
    const enr = await changerStatut(l.id, "enregistre", {
      enregistreAt: effet,
      pdfCle: "cle/x.pdf",
    });
    expect(enr?.enregistreAt).toEqual(effet);
    expect(enr?.pdfCle).toBe("cle/x.pdf");
    // enregistré : plus aucune sortie, la date d'effet ne bouge pas
    await expect(changerStatut(l.id, "retire")).rejects.toMatchObject({
      code: "transition_interdite",
    });
    expect(lignes[0]?.enregistreAt).toEqual(effet);
  });

  it("signale une ligne modifiée entre la lecture et l'écriture", async () => {
    const l = await creerProposition(entree());
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.apporteurAvenant.updateMany).mockResolvedValueOnce({ count: 0 });
    await expect(changerStatut(l.id, "retire")).rejects.toMatchObject({ code: "ligne_changee" });
  });
});

describe("lecture partagée des avenants ENREGISTRÉS", () => {
  const B = "00000000-0000-4000-8000-000000000002";

  it("ne rend que les lignes enregistrées, par apporteur", async () => {
    const l = await creerProposition(entree());
    await changerStatut(l.id, "accepte");
    // Accepté, pas encore enregistré : absent de la carte.
    expect((await lireAvenantsEnregistres([A])).has(A)).toBe(false);
    await changerStatut(l.id, "enregistre", { enregistreAt: new Date("2026-12-01T00:00:00Z") });
    const carte = await lireAvenantsEnregistres([A, B]);
    expect([...carte.keys()]).toEqual([A]);
    // La lecture rend la LISTE des avenants enregistrés (un seul ici).
    expect((await lireAvenantEnregistre(A)) as { statut: string }[]).toMatchObject([
      { statut: "enregistre" },
    ]);
    expect(await lireAvenantEnregistre(B)).toBeNull();
  });

  it("un apporteur à deux avenants enregistrés : la carte porte les DEUX, du plus ancien au plus récent", async () => {
    // Deux lignes enregistrées (n° 1 puis n° 2), insérées dans le désordre : jamais « le dernier seul ».
    lignes.push(
      {
        id: "n2",
        apporteurId: A,
        statut: "enregistre",
        numero: 2,
        enregistreAt: new Date("2027-02-01T10:00:00Z"),
        versionCible: "2.11",
      },
      {
        id: "n1",
        apporteurId: A,
        statut: "enregistre",
        numero: 1,
        enregistreAt: new Date("2026-12-01T10:00:00Z"),
        versionCible: "2.8",
      },
    );
    const liste = (await lireAvenantsEnregistres([A])).get(A) as { id: string }[];
    expect(liste).toHaveLength(2);
    expect(new Set(liste.map((l) => l.id))).toEqual(new Set(["n1", "n2"]));
    const { prisma } = await import("@/lib/prisma");
    expect(vi.mocked(prisma.apporteurAvenant.findMany)).toHaveBeenLastCalledWith(
      expect.objectContaining({ orderBy: { enregistreAt: "asc" } }),
    );
  });

  it("liste vide : aucune requête, carte vide", async () => {
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.apporteurAvenant.findMany).mockClear();
    expect((await lireAvenantsEnregistres([])).size).toBe(0);
    expect(prisma.apporteurAvenant.findMany).not.toHaveBeenCalled();
  });

  it("table absente (migration pas encore passée) : carte vide, jamais une erreur", async () => {
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.apporteurAvenant.findMany).mockRejectedValueOnce(
      Object.assign(new Error("table absente"), { code: "P2021" }),
    );
    expect((await lireAvenantsEnregistres([A])).size).toBe(0);
  });
});
