// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jsQR from "jsqr";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// `fiches-jointes` tire `MessagePourWill`, donc la chaîne session / base / file : sans objet ici.
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));

import { rendreAfficheJourneeIaPdf } from "../affiche-journee-ia-pdf";
import { modeleAfficheClient } from "../affiche-journee-ia";
import { rendreFichePdf } from "../fiche-prospect-pdf";
import { textesDeLaFiche } from "../fiches";
import { modeleFiche, modeleFicheClient } from "../modele-fiche";
import {
  FICHES_JOIGNABLES,
  LIMITE_PJ_QUESTIONNAIRE_OCTETS,
  rendreFicheClient,
} from "@/features/questionnaire-preaudit/fiches-jointes";

/**
 * Les fiches jointes à l'e-mail du questionnaire sont en VERSION CLIENT : aucune trace d'apporteur dans le
 * texte imprimé, aucun QR dessiné, et le mode apporteur reste ce qu'il était.
 */
const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;
const ID = {
  prenom: "Camille",
  nom: "Durand",
  telephone: "0612345678",
  email: "camille.durand@exemple.test",
};
const TRACES: [string, RegExp][] = [
  ["prénom fictif", /Camille/],
  ["nom fictif", /DURAND|Durand/],
  ["téléphone fictif", /06\s?12\s?34\s?56\s?78/],
  ["e-mail fictif", /exemple\.test/],
  ["« Scannez »", /Scannez/i],
  ["« propre statut »", /propre statut/i],
  ["« ma page »", /ma page/i],
  ["« appelez »", /appelez/i],
  ["« Votre contact »", /votre contact/i],
];

function dansUnDossier<T>(f: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "fiche-cli-"));
  try {
    return f(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function texte(pdf: Buffer): string {
  return dansUnDossier((dir) => {
    const f = join(dir, "f.pdf");
    writeFileSync(f, pdf);
    return spawnSync("pdftotext", [f, "-"], { encoding: "utf8" }).stdout;
  });
}

/** Décode un éventuel QR sur chaque page (rastérisée à 150 ppp, format PPM lu à la main). */
function qrDecodes(pdf: Buffer): string[] {
  return dansUnDossier((dir) => {
    const f = join(dir, "f.pdf");
    writeFileSync(f, pdf);
    const r = spawnSync("pdftoppm", ["-r", "150", f, join(dir, "p")]);
    expect(r.status).toBe(0);
    const trouves: string[] = [];
    for (const nom of spawnSync("ls", [dir], { encoding: "utf8" }).stdout.split("\n")) {
      if (!nom.endsWith(".ppm")) continue;
      const buf = readFileSync(join(dir, nom));
      // En-tête P6 « largeur hauteur 255 » puis les octets RVB.
      const tete = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(buf.subarray(0, 40).toString("latin1"))!;
      const w = Number(tete[1]);
      const h = Number(tete[2]);
      const rvb = buf.subarray(buf.length - w * h * 3);
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        rgba[i * 4] = rvb[i * 3]!;
        rgba[i * 4 + 1] = rvb[i * 3 + 1]!;
        rgba[i * 4 + 2] = rvb[i * 3 + 2]!;
        rgba[i * 4 + 3] = 255;
      }
      const code = jsQR(rgba, w, h);
      if (code) trouves.push(code.data);
    }
    return trouves;
  });
}

// La fiche « Transformer votre structure » a son propre test (`fiche-transformer-structure.spec.tsx`) : en version client elle porte le QR du site.
const FICHES_A_TESTER = FICHES_JOIGNABLES.filter(
  (f) => f.cle !== "journee-ia" && f.cle !== "transformer-structure",
);

describe.skipIf(!poppler)("fiches client jointes : aucune trace d'apporteur", () => {
  it("la liste jointe contient l'affiche et les fiches client, jamais la prochaine étape", () => {
    const cles = FICHES_JOIGNABLES.map((f) => f.cle);
    expect(cles).toContain("journee-ia");
    expect(cles).toContain("transformer-structure");
    expect(cles).not.toContain("prochaine-etape");
    expect(cles).not.toContain("aide-memoire");
    expect(cles).not.toContain("paiement");
  });

  for (const f of FICHES_A_TESTER) {
    it(`${f.cle} : texte sans apporteur et sans QR`, async () => {
      const pdf = await rendreFicheClient(f.cle);
      const t = texte(pdf);
      expect(t.length).toBeGreaterThan(200);
      for (const [nom, re] of TRACES) expect(t, nom).not.toMatch(re);
      expect(t).not.toContain("exercent sous leur propre statut");
      expect(qrDecodes(pdf)).toEqual([]);
    });
  }

  it("l'affiche Journée IA (recto-verso) : texte sans apporteur et sans QR", async () => {
    const pdf = await rendreFicheClient("journee-ia");
    const t = texte(pdf);
    for (const [nom, re] of TRACES) expect(t, nom).not.toMatch(re);
    expect(qrDecodes(pdf)).toEqual([]);
  });

  it("la fiche Transformer votre structure : version client (sans apporteur), avec le QR du site", async () => {
    const pdf = await rendreFicheClient("transformer-structure");
    const t = texte(pdf);
    for (const [nom, re] of TRACES.filter(([n]) => n !== "« Scannez »"))
      expect(t, nom).not.toMatch(re);
    expect(t).toContain("Transformer votre structure");
    expect(qrDecodes(pdf)).toHaveLength(1);
  });

  it("la somme des tailles reste sous la limite des pièces jointes", async () => {
    let total = 0;
    for (const f of FICHES_JOIGNABLES) total += (await rendreFicheClient(f.cle)).byteLength;
    expect(total).toBeLessThan(LIMITE_PJ_QUESTIONNAIRE_OCTETS);
  });
});

describe.skipIf(!poppler)("non-régression : le mode apporteur est inchangé", () => {
  it("services au nom de l'apporteur : nom, téléphone, e-mail, mention et phrase de statut", async () => {
    const m = modeleFiche(textesDeLaFiche("services")!, ID, {
      palette: "neutre",
      accord: "f",
      urlQr: "https://axion-ia.com/c/ABCDEF",
    });
    expect(m.sansApporteur).toBe(false);
    const pdf = await rendreFichePdf(m, "bureau");
    // Témoin positif : le décodeur lit bien le QR quand il existe (sinon « aucun QR » ne prouverait rien).
    expect(qrDecodes(pdf)).toEqual(["https://axion-ia.com/c/ABCDEF"]);
    const t = texte(pdf);
    expect(t).toContain("Camille");
    expect(t).toMatch(/DURAND/);
    expect(t).toContain("exemple.test");
    expect(t).toContain("Collaboratrice Axion-IA.com");
    expect(t).toContain("propre statut professionnel");
  });

  it("le modèle client ne porte aucune coordonnée et ne dessine aucun QR", () => {
    const m = modeleFicheClient(textesDeLaFiche("services")!);
    expect(m.sansApporteur).toBe(true);
    expect(m.telephone).toBeNull();
    expect(m.mention).toBe("");
    expect(m.libelleQr).toBe("");
    expect(modeleAfficheClient().urlQr).toBe("");
  });

  it("l'affiche au nom de l'apporteur garde son nom et son appel", async () => {
    const { modeleAffiche } = await import("../affiche-journee-ia");
    const pdf = await rendreAfficheJourneeIaPdf(
      modeleAffiche({
        prenom: "Camille",
        nom: "Durand",
        telephone: "0612345678",
        photo: null,
        urlQr: "https://axion-ia.com/c/ABCDEF",
        pageEnLigne: true,
        palette: null,
      }),
      "bureau",
    );
    const t = texte(pdf);
    expect(t).toMatch(/appelez Camille/);
    expect(t).toMatch(/DURAND/);
  });
});
