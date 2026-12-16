/**
 * La section « Blog » de llms.txt / llms-full.txt lit la base. Une route en ISR est PRÉRENDUE
 * au build, où `DATABASE_URL` vaut `stub.invalid` (ADR 0026) : `articlesBlogPourLlms()` y rend []
 * et le fichier est cuit SANS blog dans l'image (même défaut que `sitemap-blog.xml`, corrigé par
 * `force-dynamic`). Les deux routes doivent donc être rendues à la demande.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROUTES = ["src/app/llms.txt/route.ts", "src/app/llms-full.txt/route.ts"];

describe("llms : la section Blog n'est jamais figée au build", () => {
  for (const f of ROUTES) {
    it(`${f} est rendue à la demande (force-dynamic)`, () => {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      expect(src).toMatch(/^export const dynamic = "force-dynamic";/m);
    });
  }
});
