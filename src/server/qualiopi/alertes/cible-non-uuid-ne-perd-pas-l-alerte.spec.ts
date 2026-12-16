/**
 * Garde générale : `alertes_systeme.cible_id` est un UUID. Ce test ne simule PAS `creerOuDedup` :
 * c'est le vrai service qui tourne, devant une base factice qui refuse un non-UUID comme Postgres
 * (« invalid input syntax for type uuid ») — pour le `findFirst` comme pour le `create`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const lignes: Array<Record<string, unknown>> = [];
  const exiger = (v: unknown) => {
    if (typeof v === "string" && !UUID.test(v)) {
      throw new Error('invalid input syntax for type uuid: "' + v + '"');
    }
  };
  return {
    lignes,
    findFirst: async ({ where }: { where: Record<string, unknown> }) => {
      exiger(where["cibleId"]);
      return (
        lignes.find(
          (l) =>
            l["code"] === where["code"] &&
            l["resolue"] === false &&
            l["cibleId"] === (where["cibleId"] ?? null),
        ) ?? null
      );
    },
    create: async ({ data }: { data: Record<string, unknown> }) => {
      exiger(data["cibleId"]);
      const l = { id: String(lignes.length), resolue: false, ...data };
      lignes.push(l);
      return l;
    },
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: { alerteSysteme: { findFirst: base.findFirst, create: base.create } },
}));
vi.mock("./evaluateur", () => ({ evaluerAlertesDetaille: vi.fn() }));

import { creerOuDedup } from "./alertes-service";

const alerte = (cibleId: string) => ({
  code: "email_rebond_dur",
  niveau: "important" as const,
  titre: "t",
  message: "m",
  cibleType: "EmailLog",
  cibleId,
});

describe("creerOuDedup — une cible qui n'est pas un UUID ne perd plus l'alerte", () => {
  beforeEach(() => {
    base.lignes.length = 0;
    delete process.env["DATABASE_URL"];
  });

  it.each(["jean@domaine.fr", "webhook-inconnu", "a".repeat(64), "inconnu"])(
    "« %s » : l'alerte est écrite, avec un UUID, et la valeur d'origine en metadata",
    async (cible) => {
      const r = await creerOuDedup(alerte(cible));
      expect(r).not.toBeNull();
      expect(base.lignes).toHaveLength(1);
      expect(base.lignes[0]!["cibleId"]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-/);
      expect(base.lignes[0]!["metadata"]).toMatchObject({ cibleIdOrigine: cible });
    },
  );

  it("la déduplication tient : même valeur = une seule alerte ; valeurs différentes = deux", async () => {
    await creerOuDedup(alerte("jean@domaine.fr"));
    expect(await creerOuDedup(alerte("jean@domaine.fr"))).toBeNull();
    await creerOuDedup(alerte("autre@domaine.fr"));
    expect(base.lignes).toHaveLength(2);
  });

  it("un UUID passe tel quel, sans metadata ajoutée", async () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    await creerOuDedup(alerte(id));
    expect(base.lignes[0]!["cibleId"]).toBe(id);
    expect(base.lignes[0]!["metadata"]).toEqual({});
  });
});
