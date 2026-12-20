/**
 * Le logo d'Axion-IA.com n'est plus incrusté dans la photo servie : c'est un calque du gabarit.
 * Quel que soit l'interrupteur `equipe.logo_photo`, la variante lue est SANS logo, et l'étiquette HTTP
 * de la route de la photo n'en dépend plus.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lu: string[] = [];
vi.mock("node:fs/promises", () => ({
  readFile: vi.fn(async (chemin: string) => {
    lu.push(chemin);
    return Buffer.from("octets");
  }),
}));
const actif = vi.fn(async () => true);
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: (...a: unknown[]) => (actif as (...x: unknown[]) => unknown)(...a),
}));

import { lireVariantePublique } from "../photo-logo";
import { nomDisque } from "../photo-variantes";

const JETON = "1a2b3c4d" + "5".repeat(24);

describe("lireVariantePublique", () => {
  beforeEach(() => {
    lu.length = 0;
    actif.mockClear();
  });
  it("interrupteur allumé : toujours la variante sans logo", async () => {
    actif.mockResolvedValue(true);
    await lireVariantePublique("/photos", JETON, 1024 as never, "webp" as never);
    expect(lu).toEqual([join("/photos", nomDisque(JETON, 1024 as never, "webp" as never, false))]);
    expect(lu[0]).not.toMatch(/-l\./);
  });
  it("interrupteur éteint : la même variante", async () => {
    actif.mockResolvedValue(false);
    await lireVariantePublique("/photos", JETON, 1024 as never, "webp" as never);
    expect(lu[0]).toBe(join("/photos", nomDisque(JETON, 1024 as never, "webp" as never, false)));
  });
  it("l'interrupteur n'est même plus lu", async () => {
    await lireVariantePublique("/photos", JETON, 1024 as never, "webp" as never);
    expect(actif).not.toHaveBeenCalled();
  });
});

describe("route de la photo : étiquette indépendante de l'interrupteur", () => {
  const source = readFileSync(
    join(process.cwd(), "src/app/equipe/photo/[fichier]/route.ts"),
    "utf8",
  );
  it("l'étiquette est calculée sans lire l'interrupteur", () => {
    expect(source).toContain("etagPhoto(nom.version, nom.largeur, nom.format, false)");
    expect(source).not.toContain("interrupteurEquipeActif");
  });
});
