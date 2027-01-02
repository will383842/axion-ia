// @vitest-environment node
/**
 * Licence par fiche : le semis n'offre jamais un logo sous licence libre, refuse une valeur
 * inconnue, et n'écrit que des licences que le site sait afficher.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { estPhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import {
  LICENCE_DROITS_RESERVES_PRESSE,
  LICENCE_NON_ANNONCEE,
  LICENCE_TOUS_DROITS_RESERVES,
} from "@/server/image-bank/droits-reserves";
import { DEFAULT_LICENSE_TYPE, DEFAULT_LICENSE_URL } from "@/server/image-bank/constants";
import { libelleLicence } from "@/server/image-bank/taxonomy";

type Entree = { slug: string; module: string; licence?: unknown; [c: string]: unknown };
type Creee = { slug: string; module: string; licenseType: string; licenseUrl: string | null };
const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  LICENCES: Record<string, string | null>;
  lireToutesLesFiches: () => Entree[];
  semerFiches: (db: unknown, f: Entree[], j: unknown) => Promise<{ erreurs: number }>;
  semerAnciennes: (db: unknown, j: unknown) => Promise<unknown>;
  semerNouvellesControle: (db: unknown, f: Entree[], o: object) => Promise<unknown>;
};
const muet = { log: vi.fn(), error: vi.fn() };

function base(connues: string[] = []) {
  const creees: Creee[] = [];
  return {
    creees,
    imageAsset: {
      findUnique: async ({ where }: { where: { slug: string } }) =>
        connues.includes(where.slug) ? { id: "x", isActive: true, deletedAt: null } : null,
      create: async ({ data }: { data: Creee }) => void creees.push(data),
    },
    imageAssetTranslation: { findUnique: async () => ({ id: "t" }) },
  };
}

// Une vraie fiche (ses 3 fichiers existent), présentée comme un logo officiel de #4506.
const modele = seed.lireToutesLesFiches().find((f) => f.module === "proposition") as Entree;
const logo: Entree = { ...modele, module: "logo" };
const photoFondateur = seed.lireToutesLesFiches().find((f) => estPhotoDuFondateur(f)) as Entree;

async function semer(entree: Entree) {
  const db = base();
  const bilan = await seed.semerFiches(db, [entree], muet);
  return { bilan, creee: db.creees[0] };
}

describe("licence écrite par le semis", () => {
  it("logo sans champ : droits réservés, usage de presse, aucune adresse CC BY", async () => {
    const { creee } = await semer(logo);
    expect(creee).toMatchObject({ licenseType: LICENCE_DROITS_RESERVES_PRESSE, licenseUrl: null });
  });

  it("autre image : CC BY 4.0 par défaut, ou la licence de sa fiche", async () => {
    expect((await semer(modele)).creee).toMatchObject({
      licenseType: DEFAULT_LICENSE_TYPE,
      licenseUrl: DEFAULT_LICENSE_URL,
    });
    expect((await semer({ ...modele, licence: "all-rights-reserved" })).creee).toMatchObject({
      licenseType: LICENCE_TOUS_DROITS_RESERVES,
      licenseUrl: null,
    });
  });

  it("photo du fondateur sans champ : réservée, sans autorisation de presse", async () => {
    const db = base();
    await seed.semerFiches(db, [{ ...photoFondateur, licence: undefined }], muet);
    expect(db.creees[0]).toMatchObject({
      licenseType: LICENCE_TOUS_DROITS_RESERVES,
      licenseUrl: null,
    });
  });

  it.each([
    ["valeur inconnue", { ...modele, licence: "libre" }, /inconnue/],
    ["valeur nulle", { ...modele, licence: null }, /inconnue/],
    ["clé héritée d'Object", { ...modele, licence: "toString" }, /inconnue/],
    ["logo sous CC BY", { ...logo, licence: "cc-by-4.0" }, /logo/],
    ["photo du fondateur sous CC BY", { ...photoFondateur, licence: "cc-by-4.0" }, /fondateur/],
    [
      "photo du fondateur avec usage de presse",
      { ...photoFondateur, licence: "all-rights-reserved-press" },
      /fondateur/,
    ],
    ["logo sans usage de presse", { ...logo, licence: "all-rights-reserved" }, /logo/],
  ])("refus sans création : %s", async (_n, entree, motif) => {
    const { bilan, creee } = await semer(entree);
    expect(creee).toBeUndefined();
    expect(bilan.erreurs).toBe(1);
    // L'import automatique l'annonce dès l'essai à blanc et refuse tout le passage.
    const connue = { ...modele, slug: "deja-la" };
    await expect(
      seed.semerNouvellesControle(base(["deja-la"]), [connue, entree], {
        plafond: 40,
        aBlanc: true,
        masquees: new Set(),
        journal: muet,
      }),
    ).rejects.toThrow(motif);
  });

  it("toutes les images semées : logos et photos du fondateur réservés, les autres en CC BY", async () => {
    const db = base();
    expect((await seed.semerFiches(db, seed.lireToutesLesFiches(), muet)).erreurs).toBe(0);
    await seed.semerAnciennes(db, muet);
    const reservee = (i: Creee) => i.module === "logo" || estPhotoDuFondateur(i);
    const logos = db.creees.filter(reservee);
    expect(logos.filter(estPhotoDuFondateur)).toHaveLength(7);
    expect(logos.length).toBeGreaterThan(0);
    // Anciens logos comme les nouveaux : même licence. Les autres anciennes images n'ont pas bougé.
    expect(
      logos.filter(
        (i) =>
          i.licenseUrl !== null ||
          i.licenseType !==
            (estPhotoDuFondateur(i)
              ? LICENCE_TOUS_DROITS_RESERVES
              : LICENCE_DROITS_RESERVES_PRESSE),
      ),
    ).toEqual([]);
    // Origine non prouvée (lot banque-2027-01) : aucune licence, aucune adresse.
    const sans = db.creees.filter((i) => i.licenseType === LICENCE_NON_ANNONCEE);
    expect(sans).toHaveLength(12);
    expect(sans.filter((i) => i.licenseUrl !== null)).toEqual([]);
    const autres = db.creees.filter((i) => !reservee(i) && i.licenseType !== LICENCE_NON_ANNONCEE);
    expect(
      autres.filter(
        (i) => i.licenseType !== DEFAULT_LICENSE_TYPE || i.licenseUrl !== DEFAULT_LICENSE_URL,
      ),
    ).toEqual([]);
  });

  it("les licences du semis sont celles que le site connaît", () => {
    expect(seed.LICENCES).toEqual({
      [DEFAULT_LICENSE_TYPE]: DEFAULT_LICENSE_URL,
      [LICENCE_TOUS_DROITS_RESERVES]: null,
      [LICENCE_DROITS_RESERVES_PRESSE]: null,
      [LICENCE_NON_ANNONCEE]: null,
    });
    for (const l of Object.keys(seed.LICENCES)) expect(libelleLicence(l)).not.toBe(l);
  });
});
