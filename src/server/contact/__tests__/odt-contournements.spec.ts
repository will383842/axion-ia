/**
 * F7-S2 — contournements d'un ODT à macros, d'une archive illisible ou piégée.
 * Ce contrôle sert au formulaire public comme aux e-mails écrits à la main.
 */
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import { fabriquerZip } from "@/lib/contact/__tests__/zip-de-test";
import {
  ScruteurPieceJointe,
  TAILLE_MAX_DECOMPRESSEE_ODT,
  analyserOctetsPieceJointe,
} from "@/server/contact/octets-pieces-jointes";

type Entree = readonly [string, string | Uint8Array];
const MIMETYPE: Entree = ["mimetype", "application/vnd.oasis.opendocument.text"];
const CONTENU: Entree = ["content.xml", "<office:document-content/>"];
const manifeste = (corps: string): Entree => [
  "META-INF/manifest.xml",
  `<manifest:manifest>${corps}</manifest:manifest>`,
];
const SAIN = manifeste('<manifest:file-entry manifest:full-path="content.xml"/>');

const odt = (...entrees: Entree[]) => fabriquerZip([MIMETYPE, CONTENU, ...entrees]);
const juger = (o: Uint8Array) => analyserOctetsPieceJointe("note.odt", o);

/** Position de la première entrée du répertoire central dont le nom est `nom`. */
function centrale(o: Uint8Array, nom: string): number {
  const b = Buffer.from(o);
  for (let i = b.indexOf("PK\u0001\u0002"); i >= 0; i = b.indexOf("PK\u0001\u0002", i + 4)) {
    if (b.toString("utf8", i + 46, i + 46 + b.readUInt16LE(i + 28)) === nom) return i;
  }
  throw new Error(`entrée absente : ${nom}`);
}

function retoucher(o: Uint8Array, f: (b: Buffer) => void): Uint8Array {
  const b = Buffer.from(o);
  f(b);
  return new Uint8Array(b);
}

describe("ODT — témoins acceptés", () => {
  it("un document ordinaire avec manifeste, images et configuration", () => {
    const o = odt(
      ["Pictures/basic-chart.png", "PNG"],
      ["Configurations2/accelerator/current.xml", ""],
      ["Object 1/content.xml", "<x/>"],
      SAIN,
    );
    expect(juger(o)).toMatchObject({ ok: true, format: "odt" });
  });
});

describe("ODT — macros déguisées", () => {
  it.each([
    "BASIC/Standard/Module1.xml",
    "Object 1/sCrIpTs/python/x.py",
    "a/b/c/Basic/Module1.xml",
    "./Basic//x.xml",
    "Divers/Module1.xba",
    "Divers/script.xlb",
  ])("refuse « %s »", (nom) => {
    expect(juger(odt([nom, "x"], SAIN))).toMatchObject({ ok: false, motif: "macros" });
  });

  it("un manifeste qui tait la macro ne la cache pas", () => {
    expect(juger(odt(["Basic/Standard/M.xml", "Sub"], SAIN))).toMatchObject({ motif: "macros" });
  });

  it("un manifeste qui annonce des macros est refusé", () => {
    const o = odt(manifeste('<manifest:file-entry manifest:full-path="Basic/Standard/"/>'));
    expect(juger(o)).toMatchObject({ ok: false, motif: "macros" });
  });

  it("refuse un chemin à barre oblique inversée", () => {
    expect(juger(odt(["Object 1\\Basic\\M.xml", "x"]))).toMatchObject({ motif: "contenu" });
  });

  it("refuse une entrée cachée, absente du répertoire central", () => {
    const cache = fabriquerZip([["Basic/Standard/M.xml", "Sub Main"]]);
    const prefixe = cache.subarray(0, Buffer.from(cache).indexOf("PK\u0001\u0002"));
    // L'en-tête local caché est rangé DANS le contenu d'une entrée anodine.
    const o = odt(["Pictures/a.bin", Buffer.from(prefixe).toString("latin1")], SAIN);
    expect(juger(o)).toMatchObject({ ok: false, motif: "macros" });
    // Même verdict quand le fichier arrive par tout petits morceaux.
    const s = new ScruteurPieceJointe("odt");
    for (let i = 0; i < o.length; i += 7) s.pousser(o.subarray(i, i + 7));
    expect(s.verdict("note.odt")).toMatchObject({ ok: false, motif: "macros" });
  });

  it("un document sain reste accepté par tout petits morceaux", () => {
    const o = odt(SAIN);
    const s = new ScruteurPieceJointe("odt");
    for (let i = 0; i < o.length; i += 7) s.pousser(o.subarray(i, i + 7));
    expect(s.verdict("note.odt")).toMatchObject({ ok: true });
  });
});

describe("ODT — contenu illisible : refusé", () => {
  it.each(["Object 1/interne.odt", "x/macros.ZIP", "lib/a.jar", "x.docm", "Object/a.xls."])(
    "archive ou document embarqué « %s »",
    (nom) => {
      expect(juger(odt([nom, "PK"], SAIN))).toMatchObject({ ok: false, motif: "contenu" });
    },
  );

  it("entrée chiffrée (drapeau ZIP)", () => {
    const o = retoucher(odt(SAIN), (b) => b.writeUInt16LE(1, centrale(b, "content.xml") + 8));
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("mot de passe ODF : seul le manifeste le dit", () => {
    const o = odt(manifeste("<manifest:encryption-data/>"));
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("paquet chiffré d'un seul bloc", () => {
    expect(juger(odt(["encrypted-package", "x"]))).toMatchObject({ motif: "contenu" });
  });

  /** La fabrique ne compresse pas : on déclare la méthode dans les DEUX en-têtes. */
  const declarer = (o: Uint8Array, methode: number) =>
    retoucher(o, (b) => {
      const c = centrale(b, "META-INF/manifest.xml");
      b.writeUInt16LE(methode, c + 10);
      b.writeUInt16LE(methode, b.readUInt32LE(c + 42) + 8);
    });

  it("manifeste compressé : lu, et un chiffrement annoncé est vu", () => {
    const avec = (corps: string) =>
      declarer(
        fabriquerZip([MIMETYPE, ["META-INF/manifest.xml", deflateRawSync(corps.repeat(20))]]),
        8,
      );
    // Témoin : le même montage, sans chiffrement, est accepté.
    expect(juger(avec("<manifest:file-entry/>"))).toMatchObject({ ok: true });
    expect(juger(avec("<manifest:encryption-data/>"))).toMatchObject({
      ok: false,
      motif: "contenu",
    });
  });

  it("manifeste indéchiffrable", () => {
    expect(juger(declarer(odt(SAIN), 99))).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("taille décompressée annoncée démesurée", () => {
    const o = retoucher(odt(SAIN), (b) =>
      b.writeUInt32LE(TAILLE_MAX_DECOMPRESSEE_ODT + 1, centrale(b, "content.xml") + 24),
    );
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("octets ajoutés après la fin de l'archive", () => {
    const o = new Uint8Array(Buffer.concat([odt(SAIN), Buffer.from("suite")]));
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("répertoire qui annonce moins d'entrées qu'il n'en a", () => {
    const o = retoucher(odt(SAIN), (b) => b.writeUInt16LE(1, b.length - 12));
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
  });
});
