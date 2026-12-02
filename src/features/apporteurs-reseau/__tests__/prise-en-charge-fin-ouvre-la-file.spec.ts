// Art. 3.5 : la fin d'une prise en charge Société déclenche l'ouverture du premier rang. C'est
// automatique : l'ouverture relit le VRAI `perimetreOccupe`, qui compte la prise en charge. Ici
// seules la base et l'envoi d'e-mail sont simulés : l'e-mail du premier rang ne part qu'APRÈS la
// fin du repos de 30 jours (échue) ou de la protection (protégée), jamais avant.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerFaux, D, ligne, presentation } from "./file-attente-faux";

const m = vi.hoisted(() => ({
  prises: [] as Array<Record<string, unknown>>,
  envoyes: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
  };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationReservation: { findMany: vi.fn(async () => []) },
    presentationEntreprise: { findMany: vi.fn(async () => []) },
    // Le faux applique le filtre `enregistreeAt: { gte }` : sans lui, une prise en charge née AVANT
    // l'écartement du rang 1 serait comptée à tort.
    priseEnChargeSociete: {
      findMany: vi.fn(
        async (a?: {
          where?: { enregistreeAt?: { gte: Date }; OR?: Array<{ siret?: string | null }> };
        }) =>
          m.prises.filter(
            (l) =>
              (!a?.where?.enregistreeAt ||
                (l.enregistreeAt as Date).getTime() >= a.where.enregistreeAt.gte.getTime()) &&
              // Même filtre SIRET que la requête réelle : `siret` du rang OU `null` (tout le SIREN).
              // Le filtre d'échéance de `lirePrisesEnChargeVivantes` (#2699) est aussi un `OR`, sur
              // `echueAt` : seul un `OR` portant `siret` est le filtre de rang.
              (!a?.where?.OR ||
                !a.where.OR.some((c) => "siret" in c) ||
                a.where.OR.some((c) => c.siret === l.siret)),
          ),
      ),
    },
  },
}));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    m.envoyes.push(e);
    return "envoye";
  }),
}));

import { passerFileAttente } from "../file-attente";
import { finDeProtectionRendezVous } from "../regle-attribution";
import { finDuNiemeJourParis } from "../regles";

const bilan = () => ({ erreurs: 0 }) as { erreurs: number } & Record<string, number>;
const HEURE = 3_600_000;

function prise(o: Record<string, unknown>): Record<string, unknown> {
  return {
    siret: "12345678200017",
    enregistreeAt: D("2026-11-01T10:00:00Z"),
    reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
    protegeeJusquAt: null,
    echueAt: null,
    rendezVousPrisAt: null,
    ...o,
  };
}

beforeEach(() => {
  m.prises = [];
  m.envoyes = [];
});

describe("prise en charge terminée → ouverture du premier rang", () => {
  it("prise en charge ÉCHUE : aucun e-mail pendant les 30 jours de repos, un seul dès qu'il est fini", async () => {
    const echueAt = D("2026-12-31T10:00:00Z");
    const finRepos = finDuNiemeJourParis(echueAt, 30);
    m.prises = [prise({ echueAt })];
    const { etat, db } = creerFaux({
      file: [ligne({ id: "a" })],
      presentations: [presentation("P-a")],
    });

    await passerFileAttente(new Date(finRepos.getTime() - HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
    expect(etat.file.find((l) => l.id === "a")!.statut).toBe("en_attente");

    await passerFileAttente(new Date(finRepos.getTime() + HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(1);
    expect(etat.file.find((l) => l.id === "a")!.statut).toBe("informee");

    // Un second passage ne renvoie rien : le premier rang a déjà été informé.
    await passerFileAttente(new Date(finRepos.getTime() + 2 * HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(1);
  });

  it("prise en charge PROTÉGÉE : aucun e-mail tant que la protection court, un e-mail après", async () => {
    const protegeeJusquAt = finDeProtectionRendezVous(D("2026-12-15T10:00:00Z"));
    m.prises = [prise({ protegeeJusquAt })];
    const { db } = creerFaux({
      file: [ligne({ id: "a" })],
      presentations: [presentation("P-a")],
    });

    await passerFileAttente(new Date(protegeeJusquAt.getTime() - HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(0);

    await passerFileAttente(new Date(protegeeJusquAt.getTime() + HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(1);
  });

  it("prise en charge encore dans ses 60 jours : aucun e-mail", async () => {
    m.prises = [prise({})];
    const { db } = creerFaux({
      file: [ligne({ id: "a" })],
      presentations: [presentation("P-a")],
    });
    await passerFileAttente(D("2026-12-01T09:00:00Z"), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
  });
});

describe("prise en charge terminée → le rang SUIVANT est prévenu (art. 3.5, l. 214)", () => {
  it("rang 1 écarté, puis prise en charge née APRÈS l'écartement, puis échue et repos fini : le rang 2 est informé", async () => {
    const echueAt = D("2026-12-31T10:00:00Z");
    const finRepos = finDuNiemeJourParis(echueAt, 30);
    m.prises = [prise({ enregistreeAt: D("2026-11-13T10:00:00Z"), echueAt })];
    const { etat, db } = creerFaux({
      file: [
        ligne({
          id: "a",
          statut: "effacee",
          recueAt: D("2026-11-01T10:00:00Z"),
          clotureeAt: D("2026-11-10T10:00:00Z"),
        }),
        ligne({ id: "b", recueAt: D("2026-11-02T10:00:00Z") }),
      ],
      presentations: [presentation("P-a"), presentation("P-b")],
    });
    await passerFileAttente(new Date(finRepos.getTime() + HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(1);
    expect(etat.file.find((l) => l.id === "b")!.statut).toBe("informee");
  });

  it("cas négatif : prise en charge née AVANT l'écartement du rang 1 → le rang 2 n'est PAS informé", async () => {
    const echueAt = D("2026-12-31T10:00:00Z");
    const finRepos = finDuNiemeJourParis(echueAt, 30);
    // Prise en charge du 05/11, rang 1 écarté le 10/11 : elle n'est pas « née depuis l'écartement ».
    m.prises = [prise({ enregistreeAt: D("2026-11-05T10:00:00Z"), echueAt })];
    const { etat, db } = creerFaux({
      file: [
        ligne({
          id: "a",
          statut: "effacee",
          recueAt: D("2026-11-01T10:00:00Z"),
          clotureeAt: D("2026-11-10T10:00:00Z"),
        }),
        ligne({ id: "b", recueAt: D("2026-11-02T10:00:00Z") }),
      ],
      presentations: [presentation("P-a"), presentation("P-b")],
    });
    await passerFileAttente(new Date(finRepos.getTime() + HEURE), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
    expect(etat.file.find((l) => l.id === "b")!.statut).toBe("en_attente");
  });

  it("🔑 prise en charge née après l'écartement mais sur un AUTRE SIRET : ignorée, le rang 2 n'est PAS informé", async () => {
    const echueAt = D("2026-12-31T10:00:00Z");
    const finRepos = finDuNiemeJourParis(echueAt, 30);
    m.prises = [
      prise({ enregistreeAt: D("2026-11-13T10:00:00Z"), echueAt, siret: "12345678200025" }),
    ];
    const { etat, db } = creerFaux({
      file: [
        ligne({
          id: "a",
          statut: "effacee",
          recueAt: D("2026-11-01T10:00:00Z"),
          clotureeAt: D("2026-11-10T10:00:00Z"),
        }),
        ligne({ id: "b", recueAt: D("2026-11-02T10:00:00Z") }),
      ],
      presentations: [presentation("P-a"), presentation("P-b")],
    });
    await passerFileAttente(new Date(finRepos.getTime() + HEURE), bilan(), db);
    // L'autre établissement n'a rien à voir avec ce rang : sa prise en charge n'ouvre rien.
    expect(m.envoyes).toHaveLength(0);
    expect(etat.file.find((l) => l.id === "b")!.statut).toBe("en_attente");
  });
});
