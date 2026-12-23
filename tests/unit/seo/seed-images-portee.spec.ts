// @vitest-environment node
//
// Portée du semis : la plus sûre par défaut (« nouvelles-seulement »), jamais de réécriture,
// essai à blanc pour toutes les portées.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  seed: (
    db: unknown,
    portee?: string,
    o?: { aBlanc?: boolean; sauvegardeSeule?: boolean },
  ) => Promise<void>;
  main: () => Promise<void>;
  verifierArguments: (argv: string[]) => void;
  IMAGE_ENTRIES: { slug: string }[];
  lirePortee: (env?: Record<string, string>, argv?: string[]) => string;
  lireToutesLesFiches: () => { slug: string }[];
};

function fauxClient() {
  const appels: string[] = [];
  const trace =
    (nom: string, retour: unknown = null) =>
    async () => {
      appels.push(nom);
      return retour;
    };
  return {
    appels,
    imageAsset: {
      upsert: trace("imageAsset.upsert", { id: "x" }),
      update: trace("imageAsset.update"),
      updateMany: trace("imageAsset.updateMany"),
      findUnique: trace("imageAsset.findUnique"),
      create: trace("imageAsset.create"),
    },
    imageAssetTranslation: {
      upsert: trace("translation.upsert", { id: "t" }),
      update: trace("translation.update"),
      updateMany: trace("translation.updateMany"),
      findUnique: trace("translation.findUnique"),
      create: trace("translation.create"),
    },
  };
}

describe("portée du semis", () => {
  it("nouvelles-seulement : aucun upsert/update, seules des créations", async () => {
    const db = fauxClient();
    await seed.seed(db, "nouvelles-seulement");
    expect(db.appels.filter((a) => /upsert|update/.test(a))).toEqual([]);
    expect(db.appels.filter((a) => a === "imageAsset.upsert")).toHaveLength(0);
    // Seules les fiches des lots sont lues (findUnique) : jamais une ancienne.
    expect(db.appels.filter((a) => a === "imageAsset.findUnique")).toHaveLength(
      seed.lireToutesLesFiches().length,
    );
  });

  it("sans portée : c'est « nouvelles-seulement », aucune ancienne image n'est lue", async () => {
    const db = fauxClient();
    await seed.seed(db);
    expect(db.appels.filter((a) => a === "imageAsset.findUnique")).toHaveLength(
      seed.lireToutesLesFiches().length,
    );
  });

  it("toutes : lit aussi les 133 anciennes, sans jamais upsert ni update", async () => {
    const db = fauxClient();
    await seed.seed(db, "toutes");
    expect(seed.IMAGE_ENTRIES).toHaveLength(133);
    expect(db.appels.filter((a) => a === "imageAsset.create")).toHaveLength(
      133 + seed.lireToutesLesFiches().length,
    );
    expect(db.appels.filter((a) => /upsert|update/.test(a))).toEqual([]);
  });

  it.each(["toutes", "nouvelles-seulement"])("%s à blanc : lit, n'écrit rien", async (portee) => {
    const db = fauxClient();
    await seed.seed(db, portee, { aBlanc: true });
    expect(db.appels.length).toBeGreaterThan(0);
    expect(db.appels.filter((a) => !a.endsWith("findUnique"))).toEqual([]);
  });

  it("à blanc : une image présente sans traduction FR ne reçoit aucune écriture", async () => {
    const db = fauxClient();
    db.imageAsset.findUnique = async () => {
      db.appels.push("imageAsset.findUnique");
      return { id: "x", isActive: true, deletedAt: null };
    };
    await seed.seed(db, "nouvelles-seulement", { aBlanc: true });
    expect(db.appels.filter((a) => a === "translation.findUnique")).toHaveLength(
      seed.lireToutesLesFiches().length,
    );
    expect(db.appels.filter((a) => !a.endsWith("findUnique"))).toEqual([]);
  });

  it("main() contrôle les arguments avant d'ouvrir la base", async () => {
    const argv = process.argv;
    process.argv = ["node", "seed-images.cjs", "--ablanc"];
    try {
      await expect(seed.main()).rejects.toThrow(/argument inconnu : --ablanc/);
    } finally {
      process.argv = argv;
    }
  });

  it("--sauvegarde-seule hors « maj-textes-lots » est refusé (il écrirait pour de vrai)", async () => {
    const db = fauxClient();
    await expect(seed.seed(db, "toutes", { sauvegardeSeule: true })).rejects.toThrow(
      /sauvegarde-seule/,
    );
    expect(db.appels).toEqual([]);
  });

  it("un argument inconnu est refusé : un --a-blanc mal écrit n'écrit jamais", () => {
    expect(() => seed.verifierArguments(["--ablanc"])).toThrow(/argument inconnu/);
    expect(() => seed.verifierArguments(["--portee=toutes", "--a-blanc"])).not.toThrow();
  });

  it("lit la portée de --portee= puis de l'environnement, défaut nouvelles-seulement", () => {
    expect(seed.lirePortee({}, [])).toBe("nouvelles-seulement");
    expect(seed.lirePortee({ SEED_PORTEE: "toutes" }, [])).toBe("toutes");
    expect(seed.lirePortee({}, ["--portee=toutes"])).toBe("toutes");
    expect(() => seed.lirePortee({}, ["--portee=tout"])).toThrow(/portée inconnue/);
  });
});

describe("workflow image-bank-seed.yml", () => {
  // Pas de lecteur YAML dans le dépôt : les étapes sont découpées sur leur « - name: ».
  const y = readFileSync(join(process.cwd(), ".github/workflows/image-bank-seed.yml"), "utf8");
  const etapes = y.split(/\n {6}- name: /).slice(1);
  const etape = (debut: string) => {
    const trouvees = etapes.filter((x) => x.replace(/^"/, "").startsWith(debut));
    expect(trouvees, debut).toHaveLength(1);
    return trouvees[0]!;
  };
  const condition = (e: string) => /^ {8}if: (.+)$/m.exec(e)?.[1];
  const entree = (nom: string) => new RegExp(`\\n {6}${nom}:\\n(?: {8}.*\\n)+`).exec(y)?.[0] ?? "";

  it("défauts sûrs : essai à blanc et « nouvelles-seulement », aussi sans saisie", () => {
    expect(entree("dry_run")).toContain('default: "true"');
    expect(entree("portee")).toContain('default: "nouvelles-seulement"');
    expect(entree("portee")).toContain(
      'options: ["nouvelles-seulement", "toutes", "maj-textes-lots", "corriger-dimensions"]',
    );
    expect(etape("Exécuter le semis")).toContain(
      "PORTEE: ${{ inputs.portee || 'nouvelles-seulement' }}",
    );
  });

  it("l'essai à blanc lance le script pour toutes les portées, avec --a-blanc", () => {
    const e = etape("Exécuter le semis");
    expect(condition(e)).toBe(
      "inputs.portee != 'corriger-dimensions' && inputs.retablir_run == ''",
    );
    expect(e).toContain("A_BLANC: ${{ inputs.dry_run == 'true' && '--a-blanc' || '' }}");
    expect(e).toContain("--portee=$PORTEE $A_BLANC");
    expect(condition(etape("Copier seed-images.cjs"))).toBeUndefined();
  });

  it("nettoyage disque et enrichissement payant : « toutes » en écriture seulement", () => {
    for (const nom of ["Libérer espace disque", "Copier enrich-images", "Enrichissement SEO"]) {
      expect(condition(etape(nom)), nom).toContain("inputs.portee == 'toutes'");
      expect(condition(etape(nom)), nom).toContain("inputs.dry_run != 'true'");
    }
  });

  it("corriger-dimensions : essai, sauvegarde, artefact, puis écriture, dans cet ordre", () => {
    const suite = etapes.filter((e) => e.startsWith("Corriger les dimensions"));
    expect(suite).toHaveLength(4);
    expect(suite[0]).not.toContain("--appliquer");
    expect(suite[1]).toContain("--sauvegarder-seulement");
    expect(suite[2]).toContain("artefact");
    expect(suite[3]).toContain("--appliquer --sauvegarde");
    expect(condition(suite[0]!)).toBe("inputs.portee == 'corriger-dimensions'");
    for (const e of suite.slice(1)) {
      expect(condition(e)).toBe(
        "inputs.portee == 'corriger-dimensions' && inputs.dry_run != 'true'",
      );
    }
  });
});
