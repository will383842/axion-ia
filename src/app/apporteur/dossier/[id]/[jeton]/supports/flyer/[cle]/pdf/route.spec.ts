// @vitest-environment node
// La route des flyers 2027 : la garde, le réglage des flyers à prix (éteint), et un vrai PDF au nom de la personne.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jsQR from "jsqr";
import sharp from "sharp";
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const etat = vi.hoisted(() => ({ dossier: {} as Record<string, unknown> | null, lus: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => {
    etat.lus++;
    return etat.dossier;
  },
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async () => "abcdefghjk",
  urlCarte: (c: string) => `https://exemple.test/c/${c}`,
}));

import {
  CHAMPS,
  DEPLIANT,
  FLYERS_2027,
  flyersVisibles,
  telephoneFlyer,
} from "@/features/apporteurs-reseau/supports/flyers-2027/modele";

import { GET } from "./route";

const appel = (cle: string, requete = "") =>
  GET(new Request(`https://exemple.test/x${requete}`), {
    params: Promise.resolve({ id: ID, jeton: "jeton", cle }),
  });

beforeEach(() => {
  etat.lus = 0;
  etat.dossier = {
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Camille",
    nom: "Exemple <b>",
    telephone: "+33 6 00 00 00 00",
  };
  vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

const poppler = spawnSync("pdftoppm", ["-v"]).error === undefined;

/** Le QR de la face `page`, relu comme un téléphone le ferait, sur la page rendue à 150 points par pouce. */
async function qrRelu(pdf: Uint8Array, page: number): Promise<string | undefined> {
  const dir = mkdtempSync(join(tmpdir(), "flyer-"));
  try {
    writeFileSync(join(dir, "f.pdf"), pdf);
    execFileSync("pdftoppm", [
      "-png",
      "-r",
      "150",
      "-f",
      `${page}`,
      "-l",
      `${page}`,
      "-singlefile",
      join(dir, "f.pdf"),
      join(dir, "p"),
    ]);
    const { data, info } = await sharp(readFileSync(join(dir, "p.png")))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("flyers 2027", () => {
  it("rend le recto et le verso au nom de la personne, sans rien interpréter du nom", async () => {
    const r = await appel("formations");
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    const pdf = await getDocumentProxy(new Uint8Array(await r.arrayBuffer()));
    expect(pdf.numPages).toBe(2);
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("Camille Exemple <b>");
    expect(text).toContain("06 00 00 00 00");
  });

  it("garde cachés les flyers à prix tant que le réglage est éteint", async () => {
    expect(flyersVisibles(false).map((f) => f.cle)).toEqual([
      "formations",
      "automatisations",
      "ce-que-l-ia-apporte",
      "audit",
      "dirigeants",
      "loi-ia",
      "prochaine-etape",
    ]);
    for (const cle of ["journee-ia", "global", "inconnu"]) {
      expect((await appel(cle)).status).toBe(404);
    }
    expect(etat.lus).toBe(0);
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    expect((await appel("journee-ia", "?sortie=imprimeur")).status).toBe(200);
  });

  it("n'existe pas dans l'espace actuel", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "false");
    expect((await appel("formations")).status).toBe(404);
    expect(etat.lus).toBe(0);
  });

  it.each([
    ["non signé", { statut: "contrat_envoye" }],
    ["restreint", { restreint: true }],
    ["sans téléphone", { telephone: null }],
  ])("refuse un dossier %s", async (_nom, changement) => {
    etat.dossier = { ...etat.dossier, ...changement };
    expect((await appel("formations")).status).toBe(404);
  });

  it("le dépliant n'existe que kit ET flyers à prix allumés", async () => {
    for (const [prix, kit] of [
      ["false", "false"],
      ["true", "false"],
      ["false", "true"],
    ] as const) {
      vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", prix);
      vi.stubEnv("APPORTEUR_KIT_IMPRIMER_ENABLED", kit);
      expect((await appel("depliant")).status).toBe(404);
    }
    expect(etat.lus).toBe(0);
  });

  it.each([
    ["?sortie=imprimeur", 213, 300],
    ["", 210, 297],
  ])("flyer A4 %s : %d × %d mm, le nom reste entier", async (q, l, h) => {
    const r = await appel("automatisations", q);
    const pdf = await getDocumentProxy(new Uint8Array(await r.arrayBuffer()));
    expect(pdf.numPages).toBe(2);
    for (const n of [1, 2]) {
      const [, , x, y] = (await pdf.getPage(n)).view;
      expect((x! * 25.4) / 72).toBeCloseTo(l, 1);
      expect((y! * 25.4) / 72).toBeCloseTo(h, 1);
    }
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("Camille Exemple <b>");
  });

  it.each([
    ["imprimeur", "?sortie=imprimeur", 303, 216],
    ["bureau", "", 297, 210],
  ])(
    "rend le dépliant %s : deux faces aux cotes exactes, au nom de la personne",
    async (_s, q, l, h) => {
      vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
      vi.stubEnv("APPORTEUR_KIT_IMPRIMER_ENABLED", "true");
      const r = await appel("depliant", q);
      expect(r.status).toBe(200);
      expect(r.headers.get("Content-Disposition")).toContain("axion-ia-depliant");
      const pdf = await getDocumentProxy(new Uint8Array(await r.arrayBuffer()));
      expect(pdf.numPages).toBe(2);
      for (const n of [1, 2]) {
        const [, , x, y] = (await pdf.getPage(n)).view;
        expect((x! * 25.4) / 72).toBeCloseTo(l, 1);
        expect((y! * 25.4) / 72).toBeCloseTo(h, 1);
      }
      const { text } = await extractText(pdf, { mergePages: false });
      // Les champs sont sur la face extérieure (page 1) seulement.
      expect(text[0]).toContain("Camille Exemple <b>");
      expect(text[0]).toContain("06 00 00 00 00");
      expect(text[1]).not.toContain("Camille");
    },
  );

  it.skipIf(!poppler).each([
    ["depliant", 1],
    ["formations", 2],
    ["automatisations", 2],
  ])(
    "%s : le QR se relit, même avec un très long nom",
    async (cle, page) => {
      vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
      vi.stubEnv("APPORTEUR_KIT_IMPRIMER_ENABLED", "true");
      etat.dossier = {
        ...etat.dossier,
        prenom: "Marie-Alexandrine",
        nom: "de la Rochefoucauld-Exemple",
      };
      const r = await appel(cle, "?sortie=imprimeur");
      const octets = new Uint8Array(await r.arrayBuffer());
      expect(await qrRelu(octets, page)).toBe("https://exemple.test/c/abcdefghjk");
    },
    60_000,
  );

  it("a tous ses fichiers, et aucun flyer à prix sous public/", () => {
    for (const f of FLYERS_2027) {
      const publicDe = (face: string) =>
        join("public/images/apporteurs/flyers-2027", `${f.cle}-${face}.webp`);
      for (const face of ["recto", "verso"]) {
        expect(existsSync(`private/flyers-2027/${f.cle}-${face}.jpg`)).toBe(true);
        expect(existsSync(publicDe(face))).toBe(!f.montrePrix);
        if (f.montrePrix) {
          expect(existsSync(`private/flyers-2027/${f.cle}-${face}.webp`)).toBe(true);
        }
      }
    }
    for (const face of DEPLIANT.gabarit.faces) {
      expect(existsSync(`private/flyers-2027/depliant-${face}.jpg`)).toBe(true);
      expect(existsSync(`public/images/apporteurs/flyers-2027/depliant-${face}.webp`)).toBe(false);
    }
    expect(existsSync("private/flyers-2027/depliant-couverture.webp")).toBe(true);
    expect(CHAMPS.qr.cote).toBeGreaterThanOrEqual(20);
    expect(telephoneFlyer("0600000000")).toBe("06 00 00 00 00");
  });
});
