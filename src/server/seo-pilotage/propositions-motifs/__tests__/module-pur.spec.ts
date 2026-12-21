/** K10 : le module des consignes n'écrit rien et ne parle à aucun service externe (test d'imports). */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const DOSSIER = path.resolve(__dirname, "..");
const sources = () =>
  readdirSync(DOSSIER)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => [f, readFileSync(path.join(DOSSIER, f), "utf8")] as const);

describe("propositions-motifs : aucune écriture externe", () => {
  it("n'importe ni gsc-client, ni indexing, ni fetch", () => {
    for (const [f, s] of sources()) {
      expect(s, f).not.toMatch(/from\s+["'][^"']*(gsc-client|indexing)[^"']*["']/);
      expect(s, f).not.toMatch(/\bfetch\s*\(/);
      expect(s, f).not.toMatch(/\bfetchImpl\b/);
    }
  });
  it("n'écrit que dans SeoOpportunite (jamais SiteRoute, redirections, articles)", () => {
    for (const [f, s] of sources()) {
      for (const m of s.matchAll(/prisma\.(\w+)\.(create|update|upsert|delete)\w*\(/g)) {
        expect(m[1], f).toBe("seoOpportunite");
      }
    }
  });
});
