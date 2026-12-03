// @vitest-environment node
//
// Dossier temporaire de l'import en masse : écrit par l'app (route), lu puis
// supprimé par le worker — deux conteneurs, donc un dossier sur le volume commun.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MARQUEUR_IMPORT_TMP,
  cheminImportTmpAutorise,
  getImportTmpDir,
} from "@/server/image-bank/utils/paths";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getImportTmpDir", () => {
  it("🔴 en production : <racine>/.import-tmp, sur le volume commun", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("IMAGE_BANK_STORAGE_PATH", "");
    expect(getImportTmpDir()).toBe(`/var/data/image-bank/${MARQUEUR_IMPORT_TMP}`);
    expect(MARQUEUR_IMPORT_TMP).toBe(".import-tmp");
  });

  it("en production, suit la racine configurée", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("IMAGE_BANK_STORAGE_PATH", "/srv/banque");
    expect(getImportTmpDir()).toBe("/srv/banque/.import-tmp");
  });

  it("hors production : os.tmpdir()/axion-image-bank", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(getImportTmpDir()).toBe(join(os.tmpdir(), "axion-image-bank"));
    vi.stubEnv("NODE_ENV", "test");
    expect(getImportTmpDir()).toBe(join(os.tmpdir(), "axion-image-bank"));
  });
});

describe("cheminImportTmpAutorise", () => {
  it("accepte un fichier directement dans le dossier", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp/abc-photo.jpg")).toBe(true);
  });

  it("refuse un chemin hors du dossier", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(cheminImportTmpAutorise("/etc/passwd")).toBe(false);
    expect(cheminImportTmpAutorise("/var/data/image-bank/abc/image-lg.webp")).toBe(false);
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp-autre/x.jpg")).toBe(false);
    expect(cheminImportTmpAutorise("")).toBe(false);
  });

  it("refuse le dossier lui-même et un chemin relatif", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp")).toBe(false);
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp/")).toBe(false);
    expect(cheminImportTmpAutorise(".import-tmp/x.jpg")).toBe(false);
  });

  it("🔴 refuse une remontée par `..`, y compris en début de chemin valide", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp/../secret.txt")).toBe(false);
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp/../../etc/passwd")).toBe(
      false,
    );
    expect(cheminImportTmpAutorise("/var/data/image-bank/.import-tmp/a/../b.jpg")).toBe(false);
  });
});

describe("worker d'import : refus et nettoyage", () => {
  const racine = mkdtempSync(join(os.tmpdir(), "ib-worker-"));
  afterEach(() => rmSync(racine, { recursive: true, force: true }));

  it("🔴 refuse un tmpFilePath hors dossier sans le lire ni le supprimer", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const dehors = join(racine, "hors.jpg");
    mkdirSync(racine, { recursive: true });
    writeFileSync(dehors, "x");
    const { traiterImportImageBank } =
      await import("@/server/queue/workers/image-bank-import-worker");
    await expect(
      traiterImportImageBank({
        id: "1",
        attemptsMade: 0,
        opts: { attempts: 1 },
        data: {
          tmpFilePath: dehors,
          originalFilename: "hors.jpg",
          mimetype: "image/jpeg",
          uploadedBy: "u",
          triggerEnrich: false,
        },
      } as never),
    ).rejects.toThrow(/hors du dossier/);
    expect(existsSync(dehors)).toBe(true);
  });

  it("🔴 supprime le fichier après le dernier essai en échec, pas avant", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const dossier = getImportTmpDir();
    mkdirSync(dossier, { recursive: true });
    const fichier = join(dossier, `test-${Date.now()}-corrompu.jpg`);
    writeFileSync(fichier, "pas une image");
    vi.doMock("@/server/image-bank/services/image-import.service", () => ({
      imageImportService: {
        importImage: async () => {
          throw new Error("décodage impossible");
        },
      },
    }));
    const { traiterImportImageBank } =
      await import("@/server/queue/workers/image-bank-import-worker");
    const job = (attemptsMade: number) =>
      ({
        id: "2",
        attemptsMade,
        opts: { attempts: 3 },
        data: {
          tmpFilePath: fichier,
          originalFilename: "corrompu.jpg",
          mimetype: "image/jpeg",
          uploadedBy: "u",
          triggerEnrich: false,
        },
      }) as never;
    await expect(traiterImportImageBank(job(0))).rejects.toThrow("décodage impossible");
    expect(existsSync(fichier)).toBe(true); // il reste des essais
    await expect(traiterImportImageBank(job(2))).rejects.toThrow("décodage impossible");
    expect(existsSync(fichier)).toBe(false); // dernier essai (3e)
    vi.doUnmock("@/server/image-bank/services/image-import.service");
  });
});
