// @vitest-environment node
/** Un document ajouté en console est enregistré, puis passé à l'antivirus. */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

const controle = vi.hoisted(() => ({ recu: vi.fn(async () => "ok") }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/careers/cv-storage", () => ({ verifierAuDepot: controle.recu }));

import { storeConsoleDoc } from "./storage";

const dossier = mkdtempSync(join(tmpdir(), "docs-console-"));
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true, force: true });
});

describe("storeConsoleDoc", () => {
  it("passe le fichier au contrôle puis l'enregistre", async () => {
    vi.stubEnv("CONSOLE_DOCS_PATH", dossier);
    const octets = Buffer.from("%PDF-1.7 essai");
    const r = await storeConsoleDoc(octets, "essai.pdf");
    expect(readFileSync(r.storagePath)).toEqual(octets);
    expect(controle.recu.mock.calls).toEqual([[octets, "document ajouté en console"]]);
  });
});
