import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `pnpm content-gen:seed-cities` mourait avec « require is not defined in ES module scope » :
 * `require.main === module` n'existe pas en ESM. Aucune graine ne doit s'y fier.
 */
function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? fichiers(p) : p.endsWith(".ts") ? [p] : [];
  });
}

describe("graines Prisma (prisma/seeds)", () => {
  it("n'utilisent pas require.main (module ESM)", () => {
    const fautifs = fichiers(join(process.cwd(), "prisma/seeds")).filter((f) =>
      /require\.main\s*===\s*module/.test(readFileSync(f, "utf8")),
    );
    expect(fautifs).toEqual([]);
  });
});

describe("graine des villes (ESM)", () => {
  it("ne lit pas __dirname", () => {
    const src = readFileSync(join(process.cwd(), "prisma/seeds/cities/seed-cities.ts"), "utf8");
    expect(src).not.toMatch(/\b__dirname\b/);
  });
});
