import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PEP_VERT } from "./formation";

describe("charte v3 « formation » : la couleur sans miroir TypeScript", () => {
  it("le vert est celui du jeton --color-pep-vert", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain(`--color-pep-vert: ${PEP_VERT};`);
  });
});
