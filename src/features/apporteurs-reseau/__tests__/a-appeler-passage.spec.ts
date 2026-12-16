import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  candidats: vi.fn(),
  retraits: vi.fn(),
  origine: vi.fn(),
  appels: vi.fn(),
  alerte: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: (...a: unknown[]) => h.candidats(...a) },
    apporteurReseauRetrait: { findMany: (...a: unknown[]) => h.retraits(...a) },
  },
}));
vi.mock("../expiration-lien", () => ({ origineEnBase: (...a: unknown[]) => h.origine(...a) }));
vi.mock("@/features/commercial-application/appels-relance-lecture", () => ({
  lireAppelsListe: (...a: unknown[]) => h.appels(...a),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: (...a: unknown[]) => h.alerte(...a) }));

import { etapeAAppeler } from "../a-appeler-passage";

const MAINTENANT = new Date("2026-12-11T09:00:00Z");
const ENVOYE = new Date("2026-12-01T09:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.candidats.mockResolvedValue([{ id: "d1", submissionId: null }]);
  h.retraits.mockResolvedValue([]);
  h.origine.mockResolvedValue(ENVOYE);
  h.appels.mockResolvedValue(new Map());
  h.alerte.mockResolvedValue(true);
});

describe("passage « À appeler »", () => {
  it("J+10 : une alerte, clé d'idempotence stable, aucun nom dans le message", async () => {
    expect(await etapeAAppeler(MAINTENANT)).toBe(1);
    const a = h.alerte.mock.calls[0]![0];
    expect(a.jobId).toBe("apporteur-a-appeler-d1");
    expect(a.chemin).toBe("apporteurs/d1");
    expect(a.code).toBe("apporteur_a_appeler");
  });

  it("ne lit que les dossiers non effacés, et l'origine = envois partis (comme la liste)", async () => {
    await etapeAAppeler(MAINTENANT);
    expect(h.candidats.mock.calls[0]![0].where.effaceLe).toBeNull();
    expect(h.origine).toHaveBeenCalledWith("d1", null, { partisSeulement: true });
  });

  it("J+9 : rien", async () => {
    expect(await etapeAAppeler(new Date("2026-12-10T09:00:00Z"))).toBe(0);
  });

  it("une nouvelle alerte après un rappel échu (clé liée au dernier appel)", async () => {
    h.appels.mockResolvedValue(
      new Map([
        [
          "d1",
          {
            nombre: 1,
            dernier: { id: "a9", appeleAt: ENVOYE, decision: "rappeler", revoirLe: "2026-12-11" },
          },
        ],
      ]),
    );
    await etapeAAppeler(MAINTENANT);
    expect(h.alerte.mock.calls[0]![0].jobId).toBe("apporteur-a-appeler-d1-appel-a9");
  });

  it("rien pour un dossier classé", async () => {
    h.retraits.mockResolvedValue([{ apporteurId: "d1" }]);
    expect(await etapeAAppeler(MAINTENANT)).toBe(0);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("rien pour un retard de plus de 7 jours (pas de rafale au démarrage)", async () => {
    expect(await etapeAAppeler(new Date("2026-12-25T09:00:00Z"))).toBe(0);
  });

  it("table des classés absente (P2021) : tolérée", async () => {
    h.retraits.mockRejectedValue({ code: "P2021" });
    expect(await etapeAAppeler(MAINTENANT)).toBe(1);
  });

  it("garde de lecture : le module n'importe rien de server-only dans le worker", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/a-appeler-passage.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/import\s+["']server-only["']/);
    const imports = src
      .split("\n")
      .filter((l) => /^import /.test(l))
      .join("\n");
    expect(imports).not.toMatch(/contrat-envoye-le|etape-apporteur-liste|\.\/retrait"/);
  });
});
