// @vitest-environment node
/**
 * Les `data/vitals/YYYY-MM-DD.ndjson` portent `sessionId` et `userAgent` et
 * n'étaient jamais purgés. Ils le sont désormais à 30 jours, par le processus
 * qui les écrit (le worker de rétention ne voit pas le disque de l'app).
 */
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { purgerNdjsonAnciens, RETENTION_NDJSON_JOURS } from "@/lib/observability/vitals-store";

let dossier: string;
beforeEach(async () => {
  dossier = await mkdtemp(path.join(tmpdir(), "vitals-purge-"));
});
afterEach(async () => {
  await rm(dossier, { recursive: true, force: true });
});

describe("purge des ndjson", () => {
  it("rétention de 30 jours", () => {
    expect(RETENTION_NDJSON_JOURS).toBe(30);
  });

  it("supprime les fichiers de plus de 30 jours, garde le reste et les autres fichiers", async () => {
    for (const nom of [
      "2026-10-01.ndjson",
      "2026-11-15.ndjson",
      "2026-11-16.ndjson",
      "2026-12-16.ndjson",
      "notes.txt",
    ]) {
      await writeFile(path.join(dossier, nom), "{}\n");
    }
    const n = await purgerNdjsonAnciens(dossier, new Date("2026-12-16T10:00:00Z"));
    expect(n).toBe(2);
    expect((await readdir(dossier)).sort()).toEqual([
      "2026-11-16.ndjson",
      "2026-12-16.ndjson",
      "notes.txt",
    ]);
  });

  it("dossier absent : 0, sans erreur", async () => {
    expect(await purgerNdjsonAnciens(path.join(dossier, "absent"))).toBe(0);
  });
});
