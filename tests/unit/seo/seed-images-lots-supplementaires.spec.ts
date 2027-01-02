/* eslint-disable @typescript-eslint/no-explicit-any -- lecture brute des fiches JSON */
// @vitest-environment node
//
// Les lots de fiches de la galerie (banque 2026-12, transformation, architecte IA, services, et
// « cas et logos », facultatif tant que la PR #4506 n'est pas fusionnée) sont semés avec le lot Williams : nombre de fiches, création seule, second passage sans effet,
// lot absent ignoré, premier slug gagnant. Le workflow copie les 4 fichiers dans le conteneur.

import { createRequire } from "node:module";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

type Lot = { dossier: string; nom: string; facultatif?: boolean };
type Fiche = { slug: string; subModule?: string | null; fiche?: Record<string, unknown> };
const chargerSeed = () =>
  createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
    LOTS_SUPPLEMENTAIRES: Lot[];
    lireToutesLesFiches: () => Fiche[];
    lireLotsDesLots: () => Array<{ nom: string; fiches: Fiche[] | null }>;
    semerFiches: (
      db: unknown,
      fiches: unknown[],
      journal?: { log: () => void; error: () => void },
    ) => Promise<{ crees: number; ignores: number; erreurs: number; attente: number }>;
  };
const seed = chargerSeed();
const RACINE = process.cwd();
const MUET = { log: () => undefined, error: () => undefined };

/** Lot facultatif : ses fiches arrivent avec la PR #4506. Tout doit marcher avec ou sans lui. */
const CAS_LOGOS = "banque-cas-logos-2026-12";
const CAS_LOGOS_PRESENT = existsSync(join(RACINE, "docs/image-bank", CAS_LOGOS, "fiches.json"));

const ATTENDU: Record<string, number> = {
  "banque-2026-12": 28,
  "banque-transfo-2026-12": 24,
  "banque-archi-2026-12": 8,
  "banque-services-2026-12": 8,
  "banque-2027-01": 12,
  ...(CAS_LOGOS_PRESENT ? { [CAS_LOGOS]: 8 } : {}),
};
const lireLot = (dossier: string): Fiche[] =>
  JSON.parse(readFileSync(join(RACINE, "docs/image-bank", dossier, "fiches.json"), "utf8"));

/** Faux client en mémoire : crée, retrouve, ne modifie jamais. */
function fauxClient() {
  const images = new Map<string, { id: string }>();
  const traductions = new Set<string>();
  const appels: string[] = [];
  const creations: Array<Record<string, unknown>> = [];
  return {
    images,
    traductions,
    appels,
    creations,
    imageAsset: {
      findUnique: async ({ where }: { where: { slug: string } }) => images.get(where.slug) ?? null,
      create: async ({ data }: { data: { slug: string } }) => {
        appels.push("create");
        creations.push(data);
        images.set(data.slug, { id: `id-${data.slug}` });
        traductions.add(`id-${data.slug}`);
      },
      update: async () => appels.push("update"),
      upsert: async () => appels.push("upsert"),
    },
    imageAssetTranslation: {
      findUnique: async ({ where }: { where: { imageId_languageCode: { imageId: string } } }) =>
        traductions.has(where.imageId_languageCode.imageId) ? { id: "t" } : null,
      create: async () => appels.push("create-traduction"),
      update: async () => appels.push("update-traduction"),
      upsert: async () => appels.push("upsert-traduction"),
    },
  };
}

describe("lots supplémentaires de la galerie", () => {
  it("déclare les 6 lots, noms uniques ; seul « cas et logos » peut manquer", () => {
    expect(seed.LOTS_SUPPLEMENTAIRES.map((l) => l.dossier)).toEqual([
      "banque-2026-12",
      "banque-transfo-2026-12",
      "banque-archi-2026-12",
      "banque-services-2026-12",
      "banque-2027-01",
      CAS_LOGOS,
    ]);
    expect(new Set(seed.LOTS_SUPPLEMENTAIRES.map((l) => l.nom)).size).toBe(6);
    expect(seed.LOTS_SUPPLEMENTAIRES.filter((l) => l.facultatif)).toEqual([
      { dossier: CAS_LOGOS, nom: "fiches-cas-logos-2026-12.json", facultatif: true },
    ]);
    for (const l of seed.LOTS_SUPPLEMENTAIRES.filter((x) => !x.facultatif)) {
      expect(existsSync(join(RACINE, "docs/image-bank", l.dossier, "fiches.json"))).toBe(true);
    }
  });

  it("le nombre de fiches de chaque lot est celui attendu (28 + 24 + 8 + 8 + 12, puis 8)", () => {
    for (const [dossier, n] of Object.entries(ATTENDU)) expect(lireLot(dossier)).toHaveLength(n);
  });

  it("lireToutesLesFiches : Williams + les lots, aucun slug en double", () => {
    const toutes = seed.lireToutesLesFiches();
    const slugs = toutes.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const dossier of Object.keys(ATTENDU)) {
      for (const e of lireLot(dossier)) expect(slugs).toContain(e.slug);
    }
    expect(toutes.length).toBe(
      lireLot("williams").length + Object.values(ATTENDU).reduce((a, b) => a + b, 0),
    );
  });

  it("chaque fiche pointe vers ses fichiers publics (webp, avif, vignette)", () => {
    for (const dossier of Object.keys(ATTENDU)) {
      for (const { slug } of lireLot(dossier)) {
        for (const f of [`${slug}.webp`, `${slug}.avif`, `${slug}-thumb.webp`]) {
          expect(existsSync(join(RACINE, "public/images", f)), f).toBe(true);
        }
      }
    }
  });

  it("création seule : 1er passage crée tout sans update/upsert, 2e passage n'écrit rien", async () => {
    const fiches = seed.lireToutesLesFiches();
    const db = fauxClient();
    const un = await seed.semerFiches(db, fiches, MUET);
    expect(un.erreurs).toBe(0);
    expect(un.attente).toBe(0);
    expect(un.crees + un.attente).toBe(fiches.length);
    expect(db.appels.filter((a) => /update|upsert/.test(a))).toEqual([]);
    const ecritures = db.appels.length;
    const deux = await seed.semerFiches(db, fiches, MUET);
    expect(deux.crees).toBe(0);
    expect(deux.erreurs).toBe(0);
    expect(deux.ignores).toBe(un.crees);
    expect(db.appels.length).toBe(ecritures);
  });

  it("un slug déjà en base n'est jamais modifié", async () => {
    const fiches = seed.lireToutesLesFiches();
    const db = fauxClient();
    const existante = fiches[10]!;
    db.images.set(existante.slug, { id: "id-existant" });
    db.traductions.add("id-existant"); // traduction FR déjà en base
    const b = await seed.semerFiches(db, [existante], MUET);
    expect(b.ignores).toBe(1);
    expect(b.crees).toBe(0);
    expect(db.appels).toEqual([]); // ni create, ni create-traduction, ni update, ni upsert
    expect(db.images.get(existante.slug)).toEqual({ id: "id-existant" });
  });

  it("un lot absent est ignoré sans erreur ; un slug repris par un autre lot : le premier gagne", () => {
    // Le script lit à côté de lui d'abord (conteneur), puis le dépôt : on le copie dans un
    // dossier sans docs/ pour simuler le conteneur sans aucun lot, sauf un lot posé à la main.
    const dossier = mkdtempSync(join(tmpdir(), "seed-lots-"));
    try {
      const copie = join(dossier, "scripts");

      mkdirSync(copie);
      copyFileSync(join(RACINE, "scripts/seed-images.cjs"), join(copie, "seed-images.cjs"));
      const williams = lireLot("williams");
      writeFileSync(join(copie, "fiches-williams-8.json"), JSON.stringify(williams));
      const s = createRequire(import.meta.url)(join(copie, "seed-images.cjs")) as ReturnType<
        typeof chargerSeed
      >;
      // aucun lot supplémentaire : seul Williams, pas d'erreur
      expect(s.lireToutesLesFiches().map((e) => e.slug)).toEqual(williams.map((e) => e.slug));
      // « maj-textes-lots » : un lot obligatoire absent est signalé, comme les anciennes fiches ;
      // le lot facultatif non
      expect(s.lireLotsDesLots().map((l) => [l.nom, l.fiches])).toEqual([
        ...seed.LOTS_SUPPLEMENTAIRES.filter((l) => !l.facultatif).map((l) => [l.dossier, null]),
        ["anciennes-fiches", null],
      ]);
      // présent, le lot facultatif est lu comme les autres
      const nouvelle = { slug: "axion-ia-nouvelle-du-lot-cas-logos" };
      writeFileSync(join(copie, "fiches-cas-logos-2026-12.json"), JSON.stringify([nouvelle]));
      expect(s.lireToutesLesFiches()).toContainEqual(nouvelle);
      expect(s.lireLotsDesLots()).toContainEqual({ nom: CAS_LOGOS, fiches: [nouvelle] });
      rmSync(join(copie, "fiches-cas-logos-2026-12.json"));
      // un lot qui répète un slug Williams : ignoré (premier gagnant), le reste ajouté
      const services = lireLot("banque-services-2026-12");
      writeFileSync(
        join(copie, "fiches-services-2026-12.json"),
        JSON.stringify([{ ...services[0]!, slug: williams[0]!.slug }, ...services]),
      );
      const slugs = s.lireToutesLesFiches().map((e) => e.slug);
      expect(slugs).toHaveLength(williams.length + services.length);
      expect(slugs.filter((x) => x === williams[0]!.slug)).toHaveLength(1);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it("le workflow copie les fiches.json de tous les lots à côté du script, sous les noms attendus", () => {
    const y = readFileSync(join(RACINE, ".github/workflows/image-bank-seed.yml"), "utf8");
    for (const l of seed.LOTS_SUPPLEMENTAIRES) {
      expect(y).toContain(`${l.dossier}:${l.nom.replace(/\.json$/, "")}`);
    }
    // La boucle (for … done) doit contenir scp ET docker cp, pour chacun des noms.
    const boucle = /for LOT in ([^;]+); do([\s\S]*?)\n\s*done/.exec(y);
    expect(boucle, "boucle de copie des lots").not.toBeNull();
    const [, liste, corps] = boucle!;
    const paires = liste!.trim().split(/\s+/);
    expect(paires).toEqual(
      seed.LOTS_SUPPLEMENTAIRES.map((l) => `${l.dossier}:${l.nom.replace(/\.json$/, "")}`),
    );
    expect(corps).toMatch(
      /scp [\s\S]*docs\/image-bank\/\$DOSSIER\/fiches\.json[\s\S]*\/tmp\/\$NOM\.json/,
    );
    expect(corps).toMatch(/docker cp \/tmp\/\$NOM\.json '\$CONTAINER':\/tmp\/\$NOM\.json/);
    expect(y).toContain("$NB_LOTS lot(s) de fiches copiés");
  });

  it("subModule est écrit à la création (valeur de la fiche, sinon null)", async () => {
    const [avec, sans] = [
      { slug: "axion-ia-x-banniere", module: "m", subModule: "sous-mod", width: 10, height: 10 },
      { slug: "axion-ia-y-banniere", module: "m", width: 10, height: 10 },
    ].map((e) => ({ ...e, copyright: "c", fiche: { title: "t", alt: "a" } }));
    const db = fauxClient();
    const b = await seed.semerFiches(db, [avec, sans], MUET);
    expect(b.crees + b.attente).toBe(2);
    if (b.attente === 0) {
      expect(db.creations.map((c) => c.subModule)).toEqual(["sous-mod", null]);
    }
  });

  it("chaque champ de chaque fiche tient dans sa colonne Prisma (@db.VarChar lus dans le schéma)", () => {
    const schema = readFileSync(join(RACINE, "prisma/schema.prisma"), "utf8");
    const bloc = (nom: string) =>
      new RegExp(`model ${nom} \\{([\\s\\S]*?)\\n\\}`).exec(schema)![1]!;
    const maxi = (modele: string, champ: string): number => {
      const m = new RegExp(`^\\s*${champ}\\s+\\S+\\s.*@db\\.VarChar\\((\\d+)\\)`, "m").exec(
        bloc(modele),
      );
      expect(m, `${modele}.${champ} VarChar`).not.toBeNull();
      return Number(m![1]);
    };
    const traduction = [
      "title",
      "alt",
      "caption",
      "metaTitle",
      "metaDescription",
      "ogTitle",
      "ogDescription",
      "embedTitle",
    ];
    const limites = {
      traduction: Object.fromEntries(traduction.map((c) => [c, maxi("ImageAssetTranslation", c)])),
      slug: maxi("ImageAsset", "slug"),
      slugTraduction: maxi("ImageAssetTranslation", "slug"),
      keywordsPrimary: maxi("ImageAsset", "keywordsPrimary"),
      module: maxi("ImageAsset", "module"),
      subModule: maxi("ImageAsset", "subModule"),
      targetCity: maxi("ImageAsset", "targetCity"),
      copyrightHolder: maxi("ImageAsset", "copyrightHolder"),
    };
    const dossiers = [...Object.keys(ATTENDU), "williams"];
    const hors: string[] = [];
    let total = 0;
    for (const dossier of dossiers) {
      for (const e of lireLot(dossier) as unknown as Array<Record<string, any>>) {
        total++;
        const verifier = (champ: string, v: unknown, max: number) => {
          if (typeof v === "string" && v.length > max) {
            hors.push(`${e.slug} : ${champ} ${v.length} > ${max}`);
          }
        };
        verifier("slug", e.slug, Math.min(limites.slug, limites.slugTraduction));
        verifier("module", e.module, limites.module);
        verifier("subModule", e.subModule, limites.subModule);
        verifier("villeSlug", e.villeSlug, limites.targetCity);
        verifier("copyright", e.copyright, limites.copyrightHolder);
        verifier("keywordsPrimary", e.fiche.keywordsPrimary, limites.keywordsPrimary);
        for (const [champ, max] of Object.entries(limites.traduction)) {
          verifier(champ, e.fiche[champ], max);
        }
      }
    }
    expect(total).toBe(80 + 7 + (CAS_LOGOS_PRESENT ? 8 : 0));
    expect(hors).toEqual([]);
  });
});
