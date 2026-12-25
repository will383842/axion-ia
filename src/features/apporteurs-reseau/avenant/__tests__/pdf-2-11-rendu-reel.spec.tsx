// @vitest-environment node
/**
 * Rendu RÉEL (react-pdf, sans R2 ni mock du moteur) des trois PDF de l'avenant n° 2 :
 * l'avenant avec son certificat, le contrat 2.11 et la preuve, avec les quatre cases cochées ou non.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { empreinte } from "../../contrat-pdf";
import { CONTRAT_V2_11_MARKDOWN } from "../../contrat-v2-11";
import { detailDesCases, type PreuveAvenant } from "../acceptation-regles";
import {
  rendreAvenantPdf,
  rendreContratAvenantPdf,
  rendrePreuveAvenantPdf,
} from "../acceptation-pdf";
import {
  CASES_AVENANT_2_11,
  TEXTE_AVENANT_2_11,
  TEXTE_CONTRAT_2_11_SHA256,
  remplirTexteAvenant2_11,
} from "../texte-avenant-2-11";

const CLES_OBLIGATOIRES = CASES_AVENANT_2_11.filter((c) => c.obligatoire).map((c) => c.cle);
const TOUTES = CASES_AVENANT_2_11.map((c) => c.cle);

const rempli = remplirTexteAvenant2_11({
  apporteurPartie: "Martin Dupont",
  apporteurStatut: "entrepreneur individuel",
  apporteurSiren: "123456782",
  apporteurEtablissement: "",
  apporteurRepresentant: "",
  versionSignee: "2.9",
  dateContresignature: "1er décembre 2026",
  contratSigneSha256: "a".repeat(64),
  apporteurSignataire: "Martin Dupont",
  dateAcceptation: "5 janvier 2027",
  contrat2_11Sha256: TEXTE_CONTRAT_2_11_SHA256,
});

const preuve = (cochees: readonly string[]): PreuveAvenant => ({
  cases: [...cochees],
  casesDetail: detailDesCases(CASES_AVENANT_2_11, cochees),
  ipHash: "ip-hachee-essai",
  navigateur: "Chrome sur Android",
  accepteAt: "2027-01-05T10:00:00.000Z",
  texteAvenantSha256: empreinte(TEXTE_AVENANT_2_11),
  texteRempli: rempli,
  texteRempliSha256: empreinte(rempli),
  texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
  versionDepart: "2.9",
  versionCible: "2.11",
});

const pages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;

/** Texte lisible du PDF (pdftotext). `null` si l'outil est absent : seul le contrôle de structure reste. */
function lire(b: Buffer): string | null {
  const dossier = mkdtempSync(join(tmpdir(), "pdf-avenant-2-"));
  try {
    const f = join(dossier, "a.pdf");
    writeFileSync(f, b);
    return execFileSync("pdftotext", ["-layout", f, "-"]).toString().replace(/\s+/g, " ");
  } catch {
    return null;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const aplatir = (t: string) => t.replace(/\s+/g, " ");

describe("avenant n° 2 : rendu réel des trois PDF", () => {
  it("l'avenant : texte rempli au nom de l'apporteur, puis certificat avec les quatre cases", async () => {
    const b = await rendreAvenantPdf({
      texteAvenant: rempli,
      versionDepart: "2.9",
      versionCible: "2.11",
      preuve: preuve(CLES_OBLIGATOIRES),
    });
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    expect(pages(b)).toBeGreaterThanOrEqual(2);
    const t = lire(b);
    if (t === null) return;
    expect(t).toContain("Avenant n° 2");
    // Le titre `# …` est un titre : jamais un dièse imprimé.
    expect(t).not.toContain("# Avenant");
    expect(t).not.toMatch(/(^|\s)# /);
    expect(t).toContain("Martin Dupont");
    expect(t).toContain("Certificat de preuve d'acceptation");
    expect(t).toContain("de la version 2.9 vers la version 2.11");
    expect(t).toContain("Cases de l'article 5");
    expect(t).not.toContain("Cases cochées de l'article 7");
    for (const c of CASES_AVENANT_2_11) expect(t).toContain(aplatir(c.libelle).slice(0, 40));
  });

  it("la preuve : une case facultative non cochée est dite « non cochée, facultative »", async () => {
    const b = await rendrePreuveAvenantPdf({
      versionDepart: "2.9",
      versionCible: "2.11",
      preuve: preuve(CLES_OBLIGATOIRES),
    });
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    expect(pages(b)).toBe(1);
    const t = lire(b);
    if (t === null) return;
    expect((t.match(/\[cochée\]/g) ?? []).length).toBe(3);
    expect((t.match(/\[non cochée, facultative\]/g) ?? []).length).toBe(1);
    expect(t).toContain(aplatir(TEXTE_CONTRAT_2_11_SHA256));
  });

  it("la preuve : les quatre cases cochées se lisent toutes « cochée »", async () => {
    const b = await rendrePreuveAvenantPdf({
      versionDepart: "2.8",
      versionCible: "2.11",
      preuve: preuve(TOUTES),
    });
    const t = lire(b);
    if (t === null) return;
    expect((t.match(/\[cochée\]/g) ?? []).length).toBe(3);
    expect((t.match(/\[cochée, facultative\]/g) ?? []).length).toBe(1);
    expect(t).not.toContain("non cochée");
  });

  it("le contrat 2.11 : rendu complet, pied de page à l'empreinte du texte", async () => {
    const b = await rendreContratAvenantPdf({ texte: CONTRAT_V2_11_MARKDOWN, version: "2.11" });
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    expect(pages(b)).toBeGreaterThan(3);
    const t = lire(b);
    if (t === null) return;
    expect(t).toContain("version 2.11");
    expect(t).toContain(empreinte(CONTRAT_V2_11_MARKDOWN).slice(0, 16));
  });

  it("le contrat 2.11 rempli : lisible, sans champ, pied avec les deux empreintes nommées", async () => {
    const texte = CONTRAT_V2_11_MARKDOWN.replace(/\{\{[A-Z_0-9]+\}\}/g, "Valeur remplie");
    const b = await rendreContratAvenantPdf({
      texte,
      version: "2.11",
      empreinteModele: TEXTE_CONTRAT_2_11_SHA256,
    });
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    const t = lire(b);
    if (t === null) return;
    expect(t).not.toContain("{{");
    expect(t).toContain("empreinte du modèle : " + TEXTE_CONTRAT_2_11_SHA256.slice(0, 16));
    expect(t).toContain("empreinte du contrat rempli : " + empreinte(texte).slice(0, 16));
  });

  it("la preuve d'un contrat rempli nomme son empreinte, à côté de celle du modèle", async () => {
    const b = await rendrePreuveAvenantPdf({
      versionDepart: "2.9",
      versionCible: "2.11",
      preuve: {
        ...preuve(CLES_OBLIGATOIRES),
        contratRempli: "x",
        contratRempliSha256: "e".repeat(64),
      },
    });
    const t = lire(b);
    if (t === null) return;
    expect(t).toContain("rempli au nom de l'Apporteur");
    expect(t).toContain("e".repeat(64));
    expect(t).toContain(aplatir(TEXTE_CONTRAT_2_11_SHA256));
  });

  it("un avenant n° 1 (sans détail de cases) garde le certificat de l'article 7", async () => {
    const { casesDetail: _sans, ...p } = preuve(["a"]);
    const b = await rendrePreuveAvenantPdf({
      versionDepart: "2.6",
      versionCible: "2.8",
      preuve: p,
    });
    const t = lire(b);
    if (t === null) return;
    expect(t).toContain("Cases cochées de l'article 7");
    expect(t).not.toContain("Cases de l'article 5");
  });
});
