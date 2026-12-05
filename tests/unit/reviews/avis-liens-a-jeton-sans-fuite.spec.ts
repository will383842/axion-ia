// L4 (M19) : les liens d'avis portent un jeton dans le chemin. Aucune mesure d'audience ne doit
// le recevoir, aucun moteur ne doit l'indexer, et le Referer ne doit pas sortir du site.
// `same-origin` et JAMAIS `no-referrer` : ce dernier envoie `Origin: null` sur le POST et Next
// refuse alors l'action serveur.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { urlPorteUnSecret } from "@/lib/analytics/routes-privees";

describe("liens d'avis à jeton — pas de mesure d'audience", () => {
  it.each([
    "/fr/avis/donner/0b6f2d3a-1111-4222-8333-444455556666/1234.abc",
    "/avis/donner/0b6f2d3a-1111-4222-8333-444455556666/1234.abc",
    "/fr/avis/collaborateur/0b6f2d3a-1111-4222-8333-444455556666/1234.abc",
  ])("protège %s", (p) => {
    expect(urlPorteUnSecret(p)).toBe(true);
  });

  it.each(["/fr/avis", "/fr/avis/deposer", "/fr/avis/charte", "/fr/avis/service/audit"])(
    "laisse mesurer %s",
    (p) => {
      expect(urlPorteUnSecret(p)).toBe(false);
    },
  );
});

describe("liens d'avis à jeton — en-têtes", () => {
  const cfg = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");

  for (const chemin of ["donner", "collaborateur"]) {
    it(`/:locale/avis/${chemin}/:path* : same-origin + noindex`, () => {
      const i = cfg.indexOf(`source: "/:locale/avis/${chemin}/:path*"`);
      expect(i).toBeGreaterThan(-1);
      const bloc = cfg.slice(i, i + 500);
      expect(bloc).toContain('{ key: "Referrer-Policy", value: "same-origin" }');
      expect(bloc).toContain('"X-Robots-Tag"');
      expect(bloc).toContain("noindex");
      expect(bloc).not.toContain('value: "no-referrer"');
    });
  }
});
