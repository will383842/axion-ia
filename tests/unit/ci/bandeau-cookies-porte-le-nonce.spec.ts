import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  join(process.cwd(), "src/components/analytics/CookieConsent.tsx"),
  "utf8",
);

describe("bandeau cookies : le script en ligne porte le nonce de la requête", () => {
  it("lit le nonce dans l'instance vendorisée de HeadManagerContext", () => {
    expect(source).toContain(
      'from "next/dist/client/../shared/lib/head-manager-context.shared-runtime"',
    );
    expect(source).toMatch(/useContext\(HeadManagerContext\)\?\.nonce/);
  });

  it("pose le nonce sur le <script> du bandeau", () => {
    expect(source).toMatch(/nonce=\{nonce\}/);
  });
});
