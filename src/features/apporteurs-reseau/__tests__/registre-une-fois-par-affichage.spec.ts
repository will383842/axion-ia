import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// La fiche apporteur lit le registre public UNE fois par affichage : la demande de pièces et le
// bloc « nom et entreprise » se partagent la réponse (cache du rendu serveur de React).
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({ siren: vi.fn(), siret: vi.fn() }));

vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  // Même contrat que React.cache : mémoïsation par arguments, le temps d'un rendu.
  cache: <A extends unknown[], R>(fn: (...a: A) => R) => {
    const memo = new Map<string, R>();
    return (...a: A) => {
      const k = JSON.stringify(a);
      if (!memo.has(k)) memo.set(k, fn(...a));
      return memo.get(k)!;
    };
  },
}));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: (...a: unknown[]) => h.siren(...a),
  lireRegistre: (...a: unknown[]) => h.siret(...a),
}));

import { lireRegistreUneFois } from "../registre-une-fois";

beforeEach(() => {
  vi.clearAllMocks();
  h.siren.mockResolvedValue({ ok: false, raison: "indisponible" });
  h.siret.mockResolvedValue({ ok: false, raison: "indisponible" });
});

describe("une lecture du registre par affichage", () => {
  it("deux lecteurs, même SIREN : un seul appel, même réponse", async () => {
    const a = await lireRegistreUneFois("552032534", null);
    const b = await lireRegistreUneFois("552032534", null);
    expect(a).toBe(b);
    expect(h.siren).toHaveBeenCalledTimes(1);
    expect(h.siret).not.toHaveBeenCalled();
  });

  it("avec un SIRET : lecture de l'établissement, une seule fois", async () => {
    await lireRegistreUneFois("552032534", "55203253400037");
    await lireRegistreUneFois("552032534", "55203253400037");
    expect(h.siret).toHaveBeenCalledTimes(1);
    expect(h.siren).not.toHaveBeenCalled();
  });

  it("les deux lecteurs de la fiche passent par ce module, jamais par le registre en direct", () => {
    for (const f of [
      "src/features/apporteurs-reseau/verification.ts",
      "src/components/admin/apporteurs/fiche/NomEtEntreprise.tsx",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toContain("lireRegistreUneFois");
      expect(src, f).not.toMatch(/\blireRegistre\(|\blireEntrepriseParSiren\(/);
    }
  });
});
