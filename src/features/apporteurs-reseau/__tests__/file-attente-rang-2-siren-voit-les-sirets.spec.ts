// Le rang 2 qui vise tout le SIREN doit voir le rang 1 posé sur un SIRET : sinon il serait prévenu
// dès le lendemain de l'écartement, sans attendre une nouvelle période libre (30 jours de repos).
import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerFaux, D, JOUR, ligne, presentation } from "./file-attente-faux";

const m = vi.hoisted(() => ({
  occupe: false,
  envoyes: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../occupation", () => ({ perimetreOccupe: vi.fn(async () => m.occupe) }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    m.envoyes.push(e);
    return "envoye";
  }),
}));

import { passerFileAttente } from "../file-attente";

const SIREN = "123456782";
const SIRET = "12345678200017";
const EFFACEMENT = D("2026-11-16T10:00:00Z");
const bilan = () => ({ erreurs: 0 }) as { erreurs: number } & Record<string, number>;

const rang1SurSiret = () =>
  ligne({
    id: "rang1",
    presentationId: "P-rang1",
    siret: SIRET,
    cleFile: SIRET,
    statut: "effacee",
    recueAt: D("2026-11-01T10:00:00Z"),
    clotureeAt: EFFACEMENT,
  });

const rang2SurSiren = () =>
  ligne({
    id: "rang2",
    presentationId: "P-rang2",
    siret: null,
    cleFile: SIREN,
    recueAt: D("2026-11-02T10:00:00Z"),
  });

beforeEach(() => {
  m.occupe = false;
  m.envoyes = [];
});

describe("le rang 2 qui vise tout le SIREN voit les SIRET de l'entreprise", () => {
  it("n'est pas prévenu tant qu'aucune occupation n'est née depuis l'écartement du rang 1", async () => {
    const { etat, db } = creerFaux({
      file: [rang1SurSiret(), rang2SurSiren()],
      presentations: [presentation("P-rang1"), presentation("P-rang2")],
    });
    await passerFileAttente(new Date(EFFACEMENT.getTime() + JOUR), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
    expect(etat.file.find((l) => l.id === "rang2")!.statut).toBe("en_attente");
  });

  it("attend la fin des 30 jours de repos de la nouvelle occupation, puis est prévenu", async () => {
    const { etat, db } = creerFaux({
      file: [rang1SurSiret(), rang2SurSiren()],
      presentations: [presentation("P-rang1"), presentation("P-rang2")],
    });
    const ouverture = new Date(EFFACEMENT.getTime() + 2 * JOUR);
    etat.presentations.push(
      presentation("P-nouvelle", {
        statut: "terminee",
        recueAt: ouverture,
        protegeeJusquAt: new Date(ouverture.getTime() + 30 * JOUR),
      }),
    );
    // Les 30 jours de repos : l'entreprise est occupée, rien ne part.
    m.occupe = true;
    await passerFileAttente(new Date(ouverture.getTime() + 10 * JOUR), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
    expect(etat.file.find((l) => l.id === "rang2")!.statut).toBe("en_attente");
    // Repos fini : le rang 2 est prévenu, une seule fois.
    m.occupe = false;
    await passerFileAttente(new Date(ouverture.getTime() + 31 * JOUR), bilan(), db);
    expect(m.envoyes).toHaveLength(1);
    expect(m.envoyes[0]!.entityId).toBe("P-rang2");
    expect(etat.file.find((l) => l.id === "rang2")!.statut).toBe("informee");
  });

  it("le cas symétrique (rang 1 sur tout le SIREN, rang 2 sur un SIRET) reste inchangé", async () => {
    const { etat, db } = creerFaux({
      file: [
        ligne({
          id: "rang1",
          presentationId: "P-rang1",
          siret: null,
          cleFile: SIREN,
          statut: "effacee",
          recueAt: D("2026-11-01T10:00:00Z"),
          clotureeAt: EFFACEMENT,
        }),
        ligne({
          id: "rang2",
          presentationId: "P-rang2",
          siret: SIRET,
          cleFile: SIRET,
          recueAt: D("2026-11-02T10:00:00Z"),
        }),
      ],
      presentations: [presentation("P-rang1"), presentation("P-rang2")],
    });
    await passerFileAttente(new Date(EFFACEMENT.getTime() + JOUR), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
    expect(etat.file.find((l) => l.id === "rang2")!.statut).toBe("en_attente");
  });
});
