import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const qr = vi.hoisted(() => ({ urls: [] as string[] }));
vi.mock("qrcode", async () => {
  const reel = await vi.importActual<typeof import("qrcode")>("qrcode");
  const create = (url: string, opts?: unknown) => {
    qr.urls.push(url);
    return (reel.create as (u: string, o?: unknown) => unknown)(url, opts);
  };
  return { default: { ...reel, create }, create };
});

import { modeleCarte } from "../carte-visite";
import {
  DocumentImprimeur,
  DocumentPlanche,
  TAILLE_IMPRIMEUR,
  TAILLE_PLANCHE,
  rendreCartePdf,
  reponseCartePdf,
} from "../carte-visite-pdf";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const m = (o: object = {}) =>
  modeleCarte(
    { prenom: "Lea", nom: "Marchand", telephone: "0612345678", email: "lea@exemple.test" },
    { palette: "collaboratrice", accord: "f", pageEnLigne: true, urlQr: URL_QR, ...o },
  );
const pages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;

describe("rendreCartePdf", () => {
  it.each(["imprimeur", "planche"] as const)("%s : un PDF de deux pages", async (format) => {
    const b = await rendreCartePdf(m(), format);
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    expect(pages(b)).toBe(2);
  });
  it("le QR reçoit l'URL exacte", async () => {
    qr.urls.length = 0;
    await rendreCartePdf(m(), "imprimeur");
    expect(qr.urls.length).toBeGreaterThan(0);
    expect(new Set(qr.urls)).toEqual(new Set([URL_QR]));
  });
  it("imprimeur 91 × 61 mm ; planche A4", () => {
    expect(TAILLE_IMPRIMEUR[0]).toBeCloseTo(257.95, 1);
    expect(TAILLE_IMPRIMEUR[1]).toBeCloseTo(172.91, 1);
    expect(TAILLE_PLANCHE[0]).toBeCloseTo(595.28, 1);
    expect(TAILLE_PLANCHE[1]).toBeCloseTo(841.89, 1);
  });
  it("noms longs et e-mail long : le rendu réussit", async () => {
    const long = modeleCarte(
      {
        prenom: "Marie-Gabrielle",
        nom: "Della Chiesa-Montmorency",
        telephone: null,
        email: `${"x".repeat(30)}@exemple-entreprise.test`,
      },
      { palette: "neutre", accord: "m", pageEnLigne: false, urlQr: URL_QR },
    );
    expect(pages(await rendreCartePdf(long, "planche"))).toBe(2);
  });
});

describe("métadonnées neutres", () => {
  it("props du <Document> : titre, auteur, créateur ; ni sujet ni mots-clés ni donnée de la personne", () => {
    for (const el of [DocumentImprimeur({ modele: m() }), DocumentPlanche({ modele: m() })]) {
      const p = el.props as Record<string, unknown>;
      expect(p.title).toBe("Carte de visite Axion-IA.com");
      expect(p.author).toBe("Axion-IA.com");
      expect(p.creator).toBe("Axion-IA.com");
      expect(p.subject).toBeUndefined();
      expect(p.keywords).toBeUndefined();
      expect(JSON.stringify({ ...p, children: undefined })).not.toMatch(
        /Lea|Marchand|exemple\.test/,
      );
    }
  });
  it("noms de fichier neutres", () => {
    const r = reponseCartePdf(Buffer.from("%PDF"), "planche", true);
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="carte-visite-axion-ia-com-planche-a4.pdf"',
    );
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("le module PDF ne lit ni la base ni le dossier", () => {
  it("aucun import de donnees, prisma ni DossierVue", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/carte-visite-pdf.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/from\s+["'][^"']*(?:\/donnees|carte-visite-donnees|prisma)["']/);
    expect(src).not.toMatch(/DossierVue/);
  });
});
