// @vitest-environment node
/**
 * Au-delà de la taille que l'antivirus lit, un fichier n'est jamais dit « sain » : la limite est
 * un réglage (`ANTIVIRUS_TAILLE_SURE_MO`), prudent par défaut.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FauxClamd } from "./faux-clamd";

vi.mock("@/server/securite/alertes-fichiers", () => ({ signalerVerdict: async () => undefined }));

const MO = 1024 * 1024;
const racine = mkdtempSync(join(tmpdir(), "limite-"));
const clamd = new FauxClamd();
let clamav: typeof import("../clamav");
let stockage: typeof import("../cv-storage");

async function* flux(taille: number): AsyncIterable<Uint8Array> {
  for (let reste = taille; reste > 0; reste -= MO / 2) yield Buffer.alloc(Math.min(reste, MO / 2));
}

beforeAll(async () => {
  await clamd.demarrer();
  process.env.CLAMAV_HOST = "127.0.0.1";
  process.env.CLAMAV_PORT = String(clamd.port);
  clamav = await import("../clamav");
  stockage = await import("../cv-storage");
});
afterAll(async () => {
  await clamd.arreter();
  rmSync(racine, { recursive: true, force: true });
});
beforeEach(() => {
  clamd.recus = [];
  vi.stubEnv("ANTIVIRUS_TAILLE_SURE_MO", "1");
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "true");
});

const TROP = { issue: "indisponible", raison: expect.stringMatching(/size limit exceeded/) };

describe("limite de taille connue de l'antivirus", () => {
  it("octets, fichier et flux au-delà de la limite : jamais « sain »", async () => {
    const chemin = join(racine, "gros");
    writeFileSync(chemin, Buffer.alloc(MO + 1));
    expect(await clamav.analyserOctets(Buffer.alloc(MO + 1))).toEqual(TROP);
    expect(await clamav.analyserFichier(chemin)).toEqual(TROP);
    expect(await clamav.analyserFlux(flux(MO + 1))).toEqual(TROP);
    expect(clamd.recus).toHaveLength(0);
  });

  it("à la limite exacte : analysé comme avant", async () => {
    expect(await clamav.analyserOctets(Buffer.alloc(MO))).toEqual({ issue: "sain" });
    expect(await clamav.analyserFlux(flux(MO))).toEqual({ issue: "sain" });
  });

  it("sans réglage ou réglage illisible : la valeur prudente s'applique", () => {
    for (const v of ["", "abc", "0", "-5"]) {
      vi.stubEnv("ANTIVIRUS_TAILLE_SURE_MO", v);
      expect(clamav.limiteAnalyseOctets()).toBe(250 * MO);
    }
    vi.stubEnv("ANTIVIRUS_TAILLE_SURE_MO", "200");
    expect(clamav.limiteAnalyseOctets()).toBe(200 * MO);
  });

  it("à l'ouverture, un fichier trop gros est dit « trop gros », pas « réessayez »", async () => {
    const chemin = join(racine, "cv.pdf");
    writeFileSync(chemin, Buffer.alloc(MO + 1));
    expect(await stockage.lireCvVerifie(chemin, "essai")).toEqual({ etat: "trop_gros" });
    const { refusOuverture } = await import("../refus-ouverture");
    const page = refusOuverture("trop_gros");
    expect(page.status).toBe(409);
    expect(page.headers.get("Retry-After")).toBeNull();
    expect(await page.text()).toContain("trop gros pour l'antivirus");
  });

  it("au dépôt, un fichier trop gros reste « sans verdict »", async () => {
    expect(await stockage.verifierAuDepot(Buffer.alloc(MO + 1), "essai")).toBe("muet");
  });
});
