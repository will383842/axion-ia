import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Le dépôt est en ESM ("type": "module") : require.main et __dirname n'existent pas.
const GRAINES = ["prisma/seeds/cities/seed-cities.ts", "prisma/seeds/image-bank/seed-countries.ts"];

describe("graines Prisma en ESM", () => {
  for (const f of GRAINES) {
    it(`${f} n'utilise ni require.main ni __dirname`, () => {
      const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(src).not.toMatch(/require\.main/);
      expect(src).not.toMatch(/__dirname/);
      expect(src).toMatch(/import\.meta\.url/);
    });
  }
});
