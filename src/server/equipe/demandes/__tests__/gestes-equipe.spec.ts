/**
 * Gestes de l'équipe : l'ordre d'accès (session, rôle, interrupteur, validation) se tient AVANT toute lecture de la
 * base, et le fichier n'écrit ni suppression ni opposition. Les écritures sont prouvées sur Postgres réel
 * (`tests/integration/apporteurs/gestes-equipe-postgres.spec.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  MESSAGES_GESTES,
  completerSiret,
  depsGestesParDefaut,
  exclureDesRelances,
  interrupteurGestesEteint,
  reprendreDemandeAppel,
  type DepsGestes,
} from "../gestes-equipe";

const D = "11111111-1111-4111-8111-111111111111";
const chemin = (s: string) => s;
const explose = () => {
  throw new Error("la base ne doit pas être lue");
};
function deps(o: Partial<DepsGestes> = {}): DepsGestes {
  return {
    session: async () => ({ userId: "u", role: "admin" }),
    interrupteur: async () => true,
    db: new Proxy({}, { get: explose }) as never,
    revalider: vi.fn(),
    maintenant: () => new Date("2026-12-21T10:00:00Z"),
    ...o,
  };
}
const gestes = [
  (d: DepsGestes) => reprendreDemandeAppel({ demandeId: D }, d, chemin),
  (d: DepsGestes) => exclureDesRelances({ demandeId: D }, d, chemin),
  (d: DepsGestes) => completerSiret({ demandeId: D, siret: "73282932000074" }, d, chemin),
];

describe("gestes de l'équipe : ordre d'accès", () => {
  it.each(gestes.map((g, i) => [i, g] as const))(
    "geste %i : sans session = refus, base intacte",
    async (_i, g) => {
      expect(await g(deps({ session: async () => null }))).toMatchObject({ code: "acces_refuse" });
    },
  );
  it.each(gestes.map((g, i) => [i, g] as const))(
    "geste %i : rôle non administrateur = refus",
    async (_i, g) => {
      for (const role of ["editor", "viewer", "", "collaborateur"]) {
        expect(await g(deps({ session: async () => ({ userId: "u", role }) }))).toMatchObject({
          code: "acces_refuse",
        });
      }
    },
  );
  it.each(gestes.map((g, i) => [i, g] as const))(
    "geste %i : le rôle est vérifié AVANT l'interrupteur",
    async (_i, g) => {
      const interrupteur = vi.fn(async () => true);
      await g(deps({ session: async () => ({ userId: "u", role: "editor" }), interrupteur }));
      expect(interrupteur).not.toHaveBeenCalled();
    },
  );
  it.each(gestes.map((g, i) => [i, g] as const))(
    "geste %i : interrupteur éteint ou en panne = refus",
    async (_i, g) => {
      expect(await g(deps({ interrupteur: async () => false }))).toMatchObject({
        code: "interrupteur_eteint",
      });
      expect(
        await g(
          deps({
            interrupteur: async () => {
              throw new Error("x");
            },
          }),
        ),
      ).toMatchObject({ code: "interrupteur_eteint" });
    },
  );
  it("super_admin est accepté (la base est alors lue : la panne devient un refus net)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await reprendreDemandeAppel(
      { demandeId: D },
      deps({ session: async () => ({ userId: "u", role: "super_admin" }) }),
      chemin,
    );
    spy.mockRestore();
    expect(r).toMatchObject({ ok: false, code: "erreur" });
  });
  it("validation avant toute lecture", async () => {
    expect(await reprendreDemandeAppel({ demandeId: "x" }, deps(), chemin)).toMatchObject({
      code: "saisie_invalide",
    });
    expect(await exclureDesRelances({ demandeId: D, plus: 1 }, deps(), chemin)).toMatchObject({
      code: "saisie_invalide",
    });
    expect(await completerSiret({ demandeId: D, siret: "12" }, deps(), chemin)).toMatchObject({
      code: "siret_invalide",
    });
    expect(await completerSiret({ demandeId: D }, deps(), chemin)).toMatchObject({
      code: "saisie_invalide",
    });
  });
  it("par défaut l'interrupteur est éteint", async () => {
    expect(await interrupteurGestesEteint()).toBe(false);
    const d = depsGestesParDefaut({ session: async () => null, revalider: () => undefined });
    expect(await d.interrupteur()).toBe(false);
  });
});

describe("gestes de l'équipe : messages et source", () => {
  it("chaque code a un message en français simple, sans mot technique", () => {
    for (const m of Object.values(MESSAGES_GESTES)) {
      expect(m.length).toBeGreaterThan(10);
      expect(m).not.toMatch(/SIREN|transaction|Serializable|appel_v4|null|undefined|index/i);
    }
  });
  it("la source n'écrit aucune suppression, aucune opposition, aucune présentation", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/equipe/demandes/gestes-equipe.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/\.delete\(|\.deleteMany\(|DELETE FROM/);
    expect(src).not.toMatch(/enregistrerOpposition|emailOpposition|presentationEntreprise\.create/);
    expect(src).not.toMatch(/personneJointe: *e\.|note: *e\./);
  });
});
