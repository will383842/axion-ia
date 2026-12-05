// L13 — l'export RGPD ne doit pas planter sur son propre journal.
//
// `activity_logs.target_id` est une colonne UUID ; le `jti` du jeton (`randomJti`, 12 octets en
// hexadécimal) n'en est pas un. Essai local : POST /api/gdpr-export → 500, « Error creating UUID,
// invalid length: expected length 32 for simple format, found 24 ». Le test exige que le `jti`
// ne soit plus écrit dans `targetId`, et qu'il reste tracé dans `changes`.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "src/app/api/gdpr-export/route.ts"), "utf8");
const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8");

describe("export RGPD — journal de l'export", () => {
  it("la colonne targetId du journal est un UUID (raison d'être de ce test)", () => {
    const modele = schema.slice(schema.indexOf("model ActivityLog {"));
    expect(modele.slice(0, modele.indexOf("\n}"))).toMatch(/targetId\s+String\?[^\n]*@db\.Uuid/);
  });

  it("n'écrit pas le jti dans targetId, le garde dans changes", () => {
    const bloc = source.slice(
      source.indexOf('action: "gdpr.export.delivered"'),
      source.indexOf("ipAddress: ipVisiteurOuNull(req.headers)"),
    );
    expect(bloc).not.toMatch(/targetId:\s*v\.jti/);
    expect(bloc).toMatch(/jti:\s*v\.jti/);
  });
});
