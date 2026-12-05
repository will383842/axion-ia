// BullMQ refuse un jobId qui contient « : » sauf s'il a exactement 3 segments. Les tests des alertes
// remplacent `alerteInterne` par un faux : sans ce garde-fou, un jobId refusé ne se verrait jamais.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(__dirname, "..");

function accepteParBullMQ(id: string): boolean {
  return !id.includes(":") || id.split(":").length === 3;
}

/** Les `jobId: \`…\`` écrits en clair dans les sources, avec chaque `${…}` remplacé par une valeur type. */
function jobIdsDesSources(): Array<{ fichier: string; id: string }> {
  const trouves: Array<{ fichier: string; id: string }> = [];
  for (const f of readdirSync(DOSSIER).filter((n) => n.endsWith(".ts") || n.endsWith(".tsx"))) {
    const src = readFileSync(join(DOSSIER, f), "utf8");
    for (const m of src.matchAll(/jobId:\s*`([^`]*)`/g)) {
      const id = m[1]!.replace(/\$\{([^}]*)\}/g, (_t, e: string) =>
        /ISOString/.test(e) ? "2026-12-01T10:00:00.000Z" : "x",
      );
      trouves.push({ fichier: f, id });
    }
  }
  return trouves;
}

describe("jobId des alertes du réseau d'apporteurs", () => {
  it("la règle elle-même : 2 segments refusés, 3 acceptés, aucun « : » accepté", () => {
    expect(accepteParBullMQ("a:b")).toBe(false);
    expect(accepteParBullMQ("a:b:c")).toBe(true);
    expect(accepteParBullMQ("a-b")).toBe(true);
    expect(accepteParBullMQ("a:2026-12-01T10:00:00.000Z")).toBe(false);
  });

  it("aucun jobId écrit dans le dossier n'est refusé par BullMQ", () => {
    const tous = jobIdsDesSources();
    expect(tous.length).toBeGreaterThan(10);
    expect(tous.filter((j) => !accepteParBullMQ(j.id))).toEqual([]);
  });
});
