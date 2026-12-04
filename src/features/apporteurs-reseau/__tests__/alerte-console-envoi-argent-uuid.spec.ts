/**
 * ⛔ L'alerte console d'un e-mail d'argent non parti doit pouvoir s'ÉCRIRE.
 *
 * `alertes_systeme.cible_id` est un UUID : un `cibleId` qui n'en est pas un fait lever la première
 * requête de `creerOuDedup`. Ici `creerOuDedup` n'est PAS simulé : seul Prisma l'est, avec la
 * contrainte de Postgres (UUID ou null). Les deux codes sont aussi au catalogue, sans résolution
 * automatique, avec un guichet.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const APPORTEUR = "5b3f0c2e-7d1a-4c55-9a77-1f2e3d4c5b6a";
const d = vi.hoisted(() => ({ creees: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/prisma", () => {
  const verifier = (w: { cibleId?: string | null }) => {
    if (typeof w.cibleId === "string" && !UUID.test(w.cibleId))
      throw new Error(`invalid input syntax for type uuid: "${w.cibleId}"`);
  };
  return {
    prisma: {
      alerteSysteme: {
        findFirst: vi.fn(async (a: { where: { cibleId?: string | null } }) => {
          verifier(a.where);
          return null;
        }),
        create: vi.fn(async (a: { data: Record<string, unknown> }) => {
          verifier(a.data as { cibleId?: string });
          d.creees.push(a.data);
          return a.data;
        }),
      },
      activityLog: { create: vi.fn(), findMany: vi.fn(async () => []) },
      apporteurReseau: { findUnique: vi.fn() },
    },
  };
});
vi.mock("../../../server/qualiopi/alertes/evaluateur", () => ({ evaluerAlertesDetaille: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../envois", () => ({ envoyer: vi.fn(async () => "indisponible") }));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn(async () => false) }));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn(async () => false) }));

import { ALERTE_CATALOGUE } from "@/server/qualiopi/alertes/catalogue";
import { envoyerEmailArgent } from "../envoi-argent";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  d.creees.length = 0;
});

describe("alerte console d'un e-mail d'argent non parti", () => {
  it("s'écrit vraiment, avec un cibleId UUID, et porte la clé d'envoi dans metadata", async () => {
    await envoyerEmailArgent(
      {
        gabarit: "apporteur-releve",
        destinataire: "a@b.fr",
        entityType: "ApporteurReseau",
        entityId: APPORTEUR,
        jobId: "apporteur-releve-2026-0042",
        payload: { contactName: "A" },
      },
      { libelle: "Relevé", maintenant: new Date("2026-12-04T08:00:00Z") },
    );
    expect(d.creees).toHaveLength(1);
    const a = d.creees[0] as { cibleId?: string; metadata: { cleEnvoi?: string } };
    expect(a.cibleId).toBe(APPORTEUR);
    expect(a.metadata.cleEnvoi).toContain("apporteur-releve-2026-0042");
  });

  it("apporteur inconnu : cibleId absent, jamais une chaîne qui n'est pas un UUID", async () => {
    await envoyerEmailArgent(
      {
        gabarit: "apporteur-releve",
        destinataire: "a@b.fr",
        entityType: "Autre" as never,
        entityId: "x",
        jobId: "j1",
        payload: { contactName: "A" },
      },
      { libelle: "Relevé", maintenant: new Date() },
    );
    expect(d.creees).toHaveLength(1);
    const id = (d.creees[0] as { cibleId?: string | null }).cibleId;
    expect(id == null || UUID.test(id)).toBe(true);
  });

  it("les deux codes sont au catalogue : sans résolution auto, avec un guichet", () => {
    for (const code of [
      "apporteur_email_argent_non_parti",
      "apporteur_email_argent_renvoi_abandonne",
    ]) {
      expect(ALERTE_CATALOGUE[code], code).toBeDefined();
      expect(ALERTE_CATALOGUE[code]?.resolutionAuto).toBe(false);
      expect(ALERTE_CATALOGUE[code]?.guichet).toBeTruthy();
    }
  });

  it("queues.ts : l'alerte « corbeille indisponible » n'écrit plus un cibleId hors UUID", () => {
    const src = readFileSync(path.resolve(__dirname, "../../../server/queue/queues.ts"), "utf8");
    const bloc = src.slice(src.indexOf("async function signalerCorbeilleIndisponible"));
    expect(bloc.slice(0, bloc.indexOf("\n}\n"))).not.toMatch(/cibleId:\s*`/);
  });
});
