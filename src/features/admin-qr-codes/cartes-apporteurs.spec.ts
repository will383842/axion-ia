// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));

import { etatAffiche } from "./cartes-apporteurs";
import { QR_CATEGORIES } from "./categories";

describe("QR des cartes de visite dans la console", () => {
  it("état : en ligne seulement si la cible n'est pas l'accueil et le code non désactivé", () => {
    expect(etatAffiche("/fr/equipe/jane-doe", false)).toBe("en-ligne");
    expect(etatAffiche("/fr", false)).toBe("accueil");
    expect(etatAffiche("/fr/equipe/jane-doe", true)).toBe("accueil");
  });
  it("catégorie dédiée ajoutée sans renommer les `value` existantes", () => {
    const valeurs = QR_CATEGORIES.map((c) => c.value);
    for (const v of ["catalogue-en-ligne", "avis-catalogue", "catalogue-formations", "general"])
      expect(valeurs).toContain(v);
    const c = QR_CATEGORIES.find((x) => x.value === "cartes-visite-apporteurs");
    expect(c?.label).toBe("Cartes de visite apporteurs");
    expect(
      existsSync(
        path.join(
          process.cwd(),
          "src/app/[locale]/(admin)/[adminPrefix]/qr-codes",
          c!.route,
          "page.tsx",
        ),
      ),
    ).toBe(true);
  });
  it("la page porte un bouton Désactiver relié à l'action", () => {
    const src = readFileSync(
      path.join(
        process.cwd(),
        "src/app/[locale]/(admin)/[adminPrefix]/qr-codes/cartes-apporteurs/page.tsx",
      ),
      "utf8",
    );
    expect(src).toContain("Désactiver");
    expect(src).toContain("basculerCarteApporteurAction");
  });
});
