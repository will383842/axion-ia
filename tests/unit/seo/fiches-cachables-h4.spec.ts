/**
 * H4 (plan exploration robots) — fin du `no-store` injustifié sur les fiches.
 *
 * Une route à segment dynamique sans `generateStaticParams` est servie `no-store`
 * malgré `revalidate`. Le tableau vide la range en ISR sans rien prérendre au build
 * (donc sans appel base : contrat `stub.invalid`, ADR 0026).
 *
 * Mutation qui rougit : retirer `generateStaticParams` d'une fiche, ou lui faire
 * lire la base / `headers()` / `searchParams`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FICHES = [
  "src/app/[locale]/connaissances/[slug]/page.tsx",
  "src/app/[locale]/galerie/[slug]/page.tsx",
];

function lire(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("H4 — fiches cachables", () => {
  for (const f of FICHES) {
    describe(f, () => {
      const src = lire(f);
      it("déclare un revalidate numérique", () => {
        expect(src).toMatch(/export const revalidate = \d+;/);
      });
      it("déclare generateStaticParams qui rend un tableau vide (ISR à la demande)", () => {
        expect(src).toMatch(
          /export function generateStaticParams\(\): Array<\{ slug: string \}> \{\s*return \[\];\s*\}/,
        );
      });
      it("ne force aucun rendu dynamique", () => {
        expect(src).not.toMatch(/dynamic\s*=\s*["']force-dynamic["']/);
        expect(src).not.toMatch(/from "next\/headers"/);
        expect(src).not.toMatch(/searchParams/);
      });
    });
  }
});
