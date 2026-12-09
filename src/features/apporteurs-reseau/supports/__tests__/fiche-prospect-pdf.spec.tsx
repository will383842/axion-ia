// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PALETTES_CARTE } from "../../carte-visite-palettes";
import { ficheJourneeIa } from "../fiches/journee-ia";
import { ficheServices } from "../fiches/services";
import { IDENTITE_FICHE, couleursFiche, modeleFiche, nomAffiche } from "../modele-fiche";
import {
  TAILLE_FICHE,
  nomFichierFiche,
  rendreFichePdf,
  reponseFichePdf,
} from "../fiche-prospect-pdf";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const IDENTITES = {
  court: { prenom: "Léa", nom: "Roux", telephone: "0612345678", email: "lea@exemple.test" },
  long: {
    prenom: "Marie-Charlotte",
    nom: "de Villeneuve-Montmorency",
    telephone: "0612345678",
    email: "marie-charlotte.de-villeneuve-montmorency@cabinet-conseil-exemple.test",
  },
  sansTelephone: { prenom: "Camille", nom: "Durand", telephone: "", email: "camille@exemple.test" },
};
const PALETTES = [
  ["neutre", "m"],
  ["collaboratrice", "f"],
  ["collaborateur", "m"],
] as const;
const textes = () => [ficheJourneeIa("09/12/2026"), ficheServices()];
const nbPages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;

function contenu(b: Buffer): string {
  const brut = b.toString("latin1");
  const flux: string[] = [brut];
  for (const f of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      flux.push(inflateSync(Buffer.from(f[1] ?? "", "latin1")).toString("latin1"));
    } catch {
      /* flux binaire : ignoré */
    }
  }
  return flux.join("\n");
}

describe("la fiche : A4, une page, quelle que soit la personne", () => {
  it("A4 = 595,28 × 841,89 pt", () => {
    expect(TAILLE_FICHE[0]).toBeCloseTo(595.28, 1);
    expect(TAILLE_FICHE[1]).toBeCloseTo(841.89, 1);
  });
  for (const [pal, accord] of PALETTES)
    for (const [nom, id] of Object.entries(IDENTITES))
      it(`${pal} · ${nom} : un PDF d'une page A4`, async () => {
        for (const t of textes()) {
          const b = await rendreFichePdf(
            modeleFiche(t, id, { palette: pal, accord, urlQr: URL_QR }),
          );
          expect(b.subarray(0, 4).toString()).toBe("%PDF");
          expect(nbPages(b)).toBe(1);
          const boite = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
            b.toString("latin1"),
          );
          expect(Number(boite?.[1])).toBeCloseTo(595.28, 1);
          expect(Number(boite?.[2])).toBeCloseTo(841.89, 1);
        }
      });
});

describe("qualité d'impression : tout est vectoriel", () => {
  it("aucune image matricielle ; polices incorporées", async () => {
    const m = modeleFiche(ficheJourneeIa("09/12/2026"), IDENTITES.court, {
      palette: "neutre",
      accord: "m",
      urlQr: URL_QR,
    });
    const tout = contenu(await rendreFichePdf(m));
    expect(tout).not.toMatch(/\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode/);
    expect(tout).toMatch(/\/FontFile[23]?\s/);
    expect(tout).not.toMatch(/\/BaseFont\s*\/(?:Helvetica|Times|Courier)\b/);
  });
  it("le QR est dessiné en rectangles ; il encode urlCarte (jamais d'adresse en dur)", async () => {
    const m = modeleFiche(ficheJourneeIa("09/12/2026"), IDENTITES.court, {
      palette: "neutre",
      accord: "m",
      urlQr: URL_QR,
    });
    expect(m.urlQr).toBe(URL_QR);
    const tout = contenu(await rendreFichePdf(m));
    expect((tout.match(/\nh\nf\n/g) ?? []).length).toBeGreaterThan(60);
  });
  it("QR : silence ≥ 4 modules, module ≥ 0,4 mm, côté ≥ 22 mm", async () => {
    const src = readFileSync(join(__dirname, "../fiche-prospect-pdf.tsx"), "utf8");
    const calme = Number(/const CALME = (\d+);/.exec(src)?.[1]);
    const cote = Number(/const COTE_QR = (\d+(?:\.\d+)?);/.exec(src)?.[1]);
    expect(calme).toBeGreaterThanOrEqual(4);
    expect(cote).toBeGreaterThanOrEqual(22);
    const QRCode = await vi.importActual<typeof import("qrcode")>("qrcode");
    const n = QRCode.create(URL_QR, { errorCorrectionLevel: "M" }).modules.size;
    expect(cote / (n + 2 * calme)).toBeGreaterThanOrEqual(0.4);
  });
});

describe("identité Axion-IA.com et palette de la personne", () => {
  it("l'identité est la même pour les trois palettes ; seuls les accents changent", () => {
    const [n, f, h] = (["neutre", "collaboratrice", "collaborateur"] as const).map(couleursFiche);
    expect(n?.contactTitre).toBe(IDENTITE_FICHE.papier);
    expect(n?.liseré).toBeNull();
    for (const c of [f, h]) expect(c?.liseré).toBe(c?.accent);
    expect(f?.accent).not.toBe(h?.accent);
    expect(f?.pastille).toBe(PALETTES_CARTE.collaboratrice.clair);
    expect(h?.pastille).toBe(PALETTES_CARTE.collaborateur.clair);
  });
  it("jetons d'identité : brique, mocha, ivoire, safran, jaune clair, braise", () => {
    expect(IDENTITE_FICHE).toMatchObject({
      brique: "#b23f16",
      mocha: "#2a2520",
      ivoire: "#faf8f3",
      safran: "#ffb000",
      miel: "#ffd27a",
      braise: "#ff5a1f",
    });
  });
  it("les couleurs de décor sont celles de globals.css ; aucun bleu", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8").toLowerCase();
    for (const v of [
      IDENTITE_FICHE.safran,
      IDENTITE_FICHE.miel,
      IDENTITE_FICHE.braise,
      IDENTITE_FICHE.mandarine,
    ])
      expect(css).toContain(v);
    const src = readFileSync(join(__dirname, "../fiche-prospect-pdf.tsx"), "utf8");
    expect(src).not.toMatch(/#1a4dd9|#0f3aae|#e8efff/i);
  });
  it("le gabarit ne recopie aucune couleur de palette de personne", () => {
    const src = readFileSync(join(__dirname, "../fiche-prospect-pdf.tsx"), "utf8").toLowerCase();
    for (const v of ["#8c1d5e", "#1c5b38", "#d97bb0", "#6fbf8c", "#f6dcea", "#d9ecdf"])
      expect(src).not.toContain(v);
  });
});

describe("le modèle ne reçoit que quatre champs de la personne", () => {
  it("nom : « Prénom NOM », deux lignes si très long, jamais tronqué", () => {
    expect(nomAffiche(IDENTITES.court)).toEqual({ lignes: ["Léa ROUX"], taille: 20 });
    const long = nomAffiche(IDENTITES.long);
    expect(long.lignes.length).toBe(2);
    expect(long.lignes.join(" ")).toBe("Marie-Charlotte DE VILLENEUVE-MONTMORENCY");
  });
  it("sans téléphone : aucune ligne de téléphone ; mention accordée", () => {
    const m = modeleFiche(ficheServices(), IDENTITES.sansTelephone, {
      palette: "collaboratrice",
      accord: "f",
      urlQr: URL_QR,
    });
    expect(m.telephone).toBeNull();
    expect(m.mention).toBe("Apporteuse d’affaires indépendante Axion-IA.com");
    expect(JSON.stringify(m)).not.toMatch(/siren|iban|adresse/i);
  });
});

describe("réponse HTTP", () => {
  it("nom de fichier neutre, privé, non indexé", () => {
    expect(nomFichierFiche("journee-ia")).toBe("fiche-axion-ia-com-journee-ia.pdf");
    const r = reponseFichePdf(Buffer.from("%PDF-"), "journee-ia", true);
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="fiche-axion-ia-com-journee-ia.pdf"',
    );
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });
});
