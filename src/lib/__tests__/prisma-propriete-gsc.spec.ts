/**
 * P-gsc-12 B3 (étape 1) : tant qu'une 2e propriété n'a pas ses clés, toute lecture, mise à jour ou
 * suppression des tables `gsc_*` est bornée à la propriété du site (`propriete = ''`).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../prisma/generated/client";
import { bornerAuSite, MODELES_GSC, PROPRIETE_DU_SITE } from "../prisma-propriete-gsc";

const OPERATIONS_A_FILTRE = [
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
];

const modelesGsc = Prisma.dmmf.datamodel.models.filter((m) => m.name.startsWith("Gsc"));

describe("modèles Gsc*", () => {
  it("les 8 sont tous bornés, et portent la colonne avec la valeur du site par défaut", () => {
    expect([...MODELES_GSC].sort()).toEqual(modelesGsc.map((m) => m.name).sort());
    expect(modelesGsc).toHaveLength(8);
    for (const m of modelesGsc) {
      const champ = m.fields.find((f) => f.name === "propriete");
      expect(champ?.default, m.name).toBe(PROPRIETE_DU_SITE);
      expect(champ?.isRequired, m.name).toBe(true);
    }
  });
});

describe("filtre de propriété", () => {
  it.each(OPERATIONS_A_FILTRE)(
    "%s : le filtre du site est ajouté, rien d'autre ne change",
    (op) => {
      const args = { where: { chemin: "/fr", OR: [{ clics: 1 }] }, take: 3 };
      expect(bornerAuSite(op, args)).toEqual({
        where: { chemin: "/fr", OR: [{ clics: 1 }], propriete: "" },
        take: 3,
      });
      expect(args.where).not.toHaveProperty("propriete");
    },
  );

  it("sans arguments : le filtre seul", () => {
    expect(bornerAuSite("findMany", undefined)).toEqual({ where: { propriete: "" } });
    expect(bornerAuSite("count", {})).toEqual({ where: { propriete: "" } });
  });

  it("une propriété demandée explicitement est respectée", () => {
    const args = { where: { propriete: "sc-domain:exemple.test" } };
    expect(bornerAuSite("findMany", args)).toBe(args);
  });

  it("écritures neuves inchangées : la base pose la valeur du site", () => {
    const args = { data: [{ chemin: "/fr" }] };
    expect(bornerAuSite("create", args)).toBe(args);
    expect(bornerAuSite("createMany", args)).toBe(args);
  });
});

describe("client partagé", () => {
  it("la requête envoyée au moteur porte le filtre, même interrupteur éteint", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@127.0.0.1:1/absente");
    vi.stubEnv("SEO_GSC_MULTIPROPRIETE_ENABLED", "false");
    vi.resetModules();
    const { prisma } = await import("../prisma");
    const vu: unknown[] = [];
    // Extension posée APRÈS celle du client : elle voit les arguments déjà bornés, sans base.
    const espion = prisma.$extends({
      query: {
        $allModels: {
          async $allOperations({ args }) {
            vu.push(args);
            return [];
          },
        },
      },
    });
    await espion.gscPageJour.findMany({ where: { chemin: "/fr" } });
    await espion.article.findMany({ where: { id: "x" } });
    expect(vu).toEqual([{ where: { chemin: "/fr", propriete: "" } }, { where: { id: "x" } }]);
    vi.unstubAllEnvs();
  });
});

describe("SQL brut", () => {
  it("toute lecture SQL d'une table gsc_* borne la propriété", () => {
    const fautes: string[] = [];
    const racine = path.join(process.cwd(), "src");
    for (const f of readdirSync(racine, { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(f) || /__tests__|\.(spec|test)\./.test(f)) continue;
      const texte = readFileSync(path.join(racine, f), "utf8");
      for (const bloc of texte.match(/`[^`]*`/g) ?? []) {
        const tables = bloc.match(/\b(?:FROM|JOIN|UPDATE|INTO)\s+"?gsc_\w+/g) ?? [];
        const filtres = bloc.match(/\bpropriete = ''/g) ?? [];
        if (filtres.length < tables.length) fautes.push(`${f} : ${tables.join(", ")}`);
      }
    }
    expect(fautes).toEqual([]);
  });
});
