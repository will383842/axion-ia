import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("/content-gen/campaigns", () => {
  it("a une page (renvoi vers la liste) au lieu d'un 404", () => {
    const base = join(
      process.cwd(),
      "src/app/[locale]/(admin)/[adminPrefix]/content-gen/campaigns/page.tsx",
    );
    expect(existsSync(base)).toBe(true);
  });
});
