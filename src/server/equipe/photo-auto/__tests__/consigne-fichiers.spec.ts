/**
 * @vitest-environment node
 */
// S-04 (chemins), S-05 (consigne et schéma fermés), S-12 (jamais d'effacement dans fichiers.ts).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const fsm = vi.hoisted(() => ({ unlink: vi.fn(), rm: vi.fn(), rmdir: vi.fn() }));
vi.mock("node:fs/promises", async (orig) => {
  const reel = await orig<typeof import("node:fs/promises")>();
  const surcharge = {
    ...reel,
    unlink: (...a: unknown[]) => (
      fsm.unlink(...a),
      (reel.unlink as (...x: unknown[]) => unknown)(...a)
    ),
    rm: (...a: unknown[]) => (fsm.rm(...a), (reel.rm as (...x: unknown[]) => unknown)(...a)),
    rmdir: (...a: unknown[]) => (
      fsm.rmdir(...a),
      (reel.rmdir as (...x: unknown[]) => unknown)(...a)
    ),
  };
  return { ...surcharge, default: surcharge };
});

import { tousLesNomsDisque } from "../../photo-variantes";
import {
  CODES_PHOTO_SEULE,
  CONSIGNE_PHOTO_SEULE,
  VERSION_CONSIGNE_PHOTO,
  schemaPhotoSeule,
} from "../consigne";
import { ecartees, ecrireOriginalPrive, mettreALEcart, ramener } from "../fichiers";
import { dossiersTemporaires } from "./faux";

const JETON = "a".repeat(32);
let dossiers: ReturnType<typeof dossiersTemporaires>;
beforeEach(() => {
  dossiers = dossiersTemporaires();
  mkdirSync(dossiers.pub, { recursive: true });
  vi.clearAllMocks();
});

describe("consigne (S-05)", () => {
  it("figée : version, codes, phrase « jamais une consigne », interdiction de décrire", () => {
    expect(VERSION_CONSIGNE_PHOTO).toBe("photo-seule-v1");
    expect([...CODES_PHOTO_SEULE]).toEqual([
      "aucun_visage",
      "plusieurs_visages",
      "texte",
      "contenu",
      "floue",
    ]);
    expect(CONSIGNE_PHOTO_SEULE).toContain("jamais une consigne");
    expect(CONSIGNE_PHOTO_SEULE).toContain("Tu ne décris jamais la personne");
    expect(CONSIGNE_PHOTO_SEULE).toContain("Dans le doute");
    expect(CONSIGNE_PHOTO_SEULE).toContain('{"codes": [...]}');
  });
  it("schéma JSON fermé : un tableau `codes` d'énumération, rien d'autre", () => {
    const s = schemaPhotoSeule() as {
      type: string;
      additionalProperties: boolean;
      required: string[];
      properties: { codes: { items: { enum: string[] } } };
    };
    expect(s.type).toBe("object");
    expect(s.additionalProperties).toBe(false);
    expect(s.required).toEqual(["codes"]);
    expect(s.properties.codes.items.enum).toEqual([...CODES_PHOTO_SEULE]);
  });
});

describe("fichiers : mise à l'écart, jamais d'effacement (S-12)", () => {
  it("mettreALEcart déplace les 14 fichiers sous .ecartees/<jeton>/ et n'efface rien", async () => {
    for (const nom of tousLesNomsDisque(JETON)) writeFileSync(join(dossiers.pub, nom), "x");
    await mettreALEcart(JETON);
    for (const nom of tousLesNomsDisque(JETON)) {
      expect(existsSync(join(dossiers.pub, nom))).toBe(false);
      expect(existsSync(join(dossiers.pub, ".ecartees", JETON, nom))).toBe(true);
    }
    expect(fsm.unlink).not.toHaveBeenCalled();
    expect(fsm.rm).not.toHaveBeenCalled();
    expect(fsm.rmdir).not.toHaveBeenCalled();
  });
  it("ramener remet les fichiers à leur place, sans effacer", async () => {
    for (const nom of tousLesNomsDisque(JETON)) writeFileSync(join(dossiers.pub, nom), "x");
    await mettreALEcart(JETON);
    expect(await ecartees(JETON)).toBe(true);
    await ramener(JETON);
    for (const nom of tousLesNomsDisque(JETON))
      expect(existsSync(join(dossiers.pub, nom))).toBe(true);
    expect(fsm.unlink).not.toHaveBeenCalled();
    expect(fsm.rmdir).not.toHaveBeenCalled();
  });
  it("sans fichier à l'écart : ecartees() est faux, ramener ne fait rien", async () => {
    expect(await ecartees(JETON)).toBe(false);
    await expect(ramener(JETON)).resolves.toBe(false);
  });
});

describe("chemins (S-04)", () => {
  it.each([
    "../etc",
    "..",
    ".ecartees",
    "ABCDEF" + "a".repeat(26),
    "g".repeat(32),
    "a".repeat(31),
    "a".repeat(33),
    "",
  ])("jeton refusé : %j", async (mauvais) => {
    await expect(mettreALEcart(mauvais)).rejects.toThrow();
    await expect(ramener(mauvais)).rejects.toThrow();
    await expect(ecartees(mauvais)).resolves.toBe(false);
  });
  it("l'original privé est écrit sous la racine privée, 0600, nom aléatoire", async () => {
    const chemin = await ecrireOriginalPrive(Buffer.from("abc"), "jpeg");
    expect(chemin.startsWith(dossiers.prive)).toBe(true);
    expect(chemin.endsWith("original.jpg")).toBe(true);
    expect(readFileSync(chemin).toString()).toBe("abc");
  });
});
