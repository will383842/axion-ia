/**
 * #4617 — le scruteur d'un ODT, lu en flux : coût borné, aucun leurre ne masque la suite,
 * manifeste lu où qu'il soit, objets sans extension jugés sur leurs premiers octets.
 */
import { deflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fabriquerZip } from "@/lib/contact/__tests__/zip-de-test";
import { MESSAGES_PIECES_JOINTES } from "@/lib/contact/pieces-jointes";
import { MESSAGES_PIECES_EMAIL } from "@/lib/email-manuel/pieces-jointes";
import { ScruteurPieceJointe } from "@/server/contact/octets-pieces-jointes";

type Entree = readonly [string, string | Uint8Array];
const MIMETYPE: Entree = ["mimetype", "application/vnd.oasis.opendocument.text"];
const CONTENU: Entree = ["content.xml", "<office:document-content/>"];
const manifeste = (corps: string): Entree => [
  "META-INF/manifest.xml",
  `<manifest:manifest>${corps}</manifest:manifest>`,
];
const SAIN = manifeste('<manifest:file-entry manifest:full-path="content.xml"/>');
const odt = (...entrees: Entree[]) => fabriquerZip([MIMETYPE, CONTENU, ...entrees]);

/** D'un bloc, puis par morceaux de 16 et 64 Ko. */
const DECOUPES = [Infinity, 16 * 1024, 64 * 1024];

function juger(o: Uint8Array, pas = Infinity) {
  const s = new ScruteurPieceJointe("odt");
  for (let i = 0; i < o.length; i += pas) s.pousser(o.subarray(i, Math.min(o.length, i + pas)));
  return s.verdict("note.odt");
}

/** Un en-tête local seul (30 octets), qui annonce un nom de `longueur` octets. */
function leurre(longueur: number): Buffer {
  const b = Buffer.alloc(30, 0x41);
  b.writeUInt32LE(0x04034b50, 0);
  b.writeUInt16LE(longueur, 26);
  b.writeUInt16LE(0, 28);
  return b;
}
const repete = (b: Buffer, fois: number) => Buffer.concat(Array<Buffer>(fois).fill(b));

/** Une entrée cachée (en-tête local et données), absente du répertoire central. */
function cachee(entree: Entree): Buffer {
  const z = Buffer.from(fabriquerZip([entree]));
  return z.subarray(0, z.indexOf("PK\u0001\u0002"));
}

/** Position (locale, centrale) de l'entrée `nom`. */
function positions(b: Buffer, nom: string): { locale: number; centrale: number } {
  for (let i = b.indexOf("PK\u0001\u0002"); i >= 0; i = b.indexOf("PK\u0001\u0002", i + 4)) {
    if (b.toString("utf8", i + 46, i + 46 + b.readUInt16LE(i + 28)) === nom) {
      return { locale: b.readUInt32LE(i + 42), centrale: i };
    }
  }
  throw new Error(`entrée absente : ${nom}`);
}

/** Déclare l'entrée `nom` compressée (ses octets doivent déjà l'être). */
function declarerCompressee(o: Uint8Array, nom: string): Uint8Array {
  const b = Buffer.from(o);
  const p = positions(b, nom);
  b.writeUInt16LE(8, p.locale + 8);
  b.writeUInt16LE(8, p.centrale + 10);
  return new Uint8Array(b);
}

const presser = (clair: string | Buffer) => deflateRawSync(clair);
const GROS: Entree = ["Pictures/gros.bin", "a".repeat(7 * 1024 * 1024)];

afterEach(() => vi.restoreAllMocks());

describe("coût borné (pas de gel du serveur)", () => {
  it("des milliers de faux en-têtes à nom de 64 Ko : aucun nom démesuré n'est décodé", () => {
    const o = odt(["Pictures/a.bin", repete(leurre(0xffff), 6800)], SAIN);
    const decode = vi.spyOn(TextDecoder.prototype, "decode");
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
    expect(decode.mock.calls.length).toBeLessThan(10);
    expect(Math.max(...decode.mock.calls.map((c) => c[0]?.byteLength ?? 0))).toBeLessThan(2048);
  });

  it("des faux en-têtes chevauchants à nom court : leur nombre est plafonné", () => {
    const o = odt(["Pictures/a.bin", repete(leurre(40), 30_000)], SAIN);
    const decode = vi.spyOn(TextDecoder.prototype, "decode");
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
    expect(decode.mock.calls.length).toBeLessThanOrEqual(20_001);
  });
});

describe("un leurre ne masque pas la suite", () => {
  const BASIC: Entree = ["Basic/Standard/M.xml", "Sub Main"];

  it.each(DECOUPES)("nom annoncé au-delà des octets reçus (pas %s)", (pas) => {
    const o = odt(SAIN, ["Pictures/a.bin", Buffer.concat([leurre(0xffff), cachee(BASIC)])]);
    expect(juger(o, pas)).toMatchObject({ ok: false });
  });

  it.each(DECOUPES)("nom court qui dépasse la fin : la suite est examinée (pas %s)", (pas) => {
    const o = odt(SAIN, ["Pictures/a.bin", Buffer.concat([leurre(1000), cachee(BASIC)])]);
    expect(juger(o, pas)).toMatchObject({ ok: false, motif: "macros" });
  });

  it.each(DECOUPES)("en-tête resté en attente à la fin : refusé (pas %s)", (pas) => {
    const o = odt(SAIN, ["Pictures/a.bin", leurre(1000)]);
    expect(juger(o, pas)).toMatchObject({ ok: false, motif: "contenu" });
  });
});

describe("manifeste lu pendant le flux", () => {
  it.each(DECOUPES)("plus de 6 Mo après le manifeste : accepté (pas %s)", (pas) => {
    expect(juger(odt(SAIN, GROS), pas)).toMatchObject({ ok: true });
  });

  it("chiffrement annoncé, manifeste compressé loin de la fin", () => {
    const o = declarerCompressee(
      odt(["META-INF/manifest.xml", presser("<manifest:encryption-data/>")], GROS),
      "META-INF/manifest.xml",
    );
    expect(juger(o, 64 * 1024)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("tailles absentes de l'en-tête local (descripteur de données, comme LibreOffice)", () => {
    const b = Buffer.from(odt(SAIN, GROS));
    const p = positions(b, "META-INF/manifest.xml");
    b.writeUInt16LE(8, p.locale + 6);
    b.fill(0, p.locale + 14, p.locale + 26);
    expect(juger(b, 64 * 1024)).toMatchObject({ ok: true });
  });

  it("un second en-tête de manifeste est refusé", () => {
    const o = odt(["Pictures/a.bin", cachee(SAIN)], SAIN, GROS);
    expect(juger(o, 64 * 1024)).toMatchObject({ ok: false, motif: "contenu" });
  });
});

describe("programmes et objets embarqués", () => {
  it.each(["msi", "scr", "com", "wsf", "vbe", "oxt", "sxw", "xlam", "ppam"])("refuse .%s", (e) => {
    expect(juger(odt([`x/piege.${e}`, "x"], SAIN))).toMatchObject({ ok: false, motif: "contenu" });
  });

  const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  const objetOle = Buffer.concat([OLE, Buffer.alloc(4096, 7)]);

  it.each(DECOUPES)("« Object 1 » ancien fichier Office, stocké (pas %s)", (pas) => {
    const o = odt(["Object 1", objetOle], SAIN, GROS);
    expect(juger(o, pas)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it.each(DECOUPES)("« Object 1 » ancien fichier Office, compressé (pas %s)", (pas) => {
    const o = declarerCompressee(odt(["Object 1", presser(objetOle)], SAIN, GROS), "Object 1");
    expect(juger(o, pas)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("méthode différente entre en-tête local et répertoire central : refusé", () => {
    const b = Buffer.from(odt(["Object 1", presser(objetOle)], SAIN));
    b.writeUInt16LE(8, positions(b, "Object 1").centrale + 10);
    expect(juger(b)).toMatchObject({ ok: false, motif: "contenu" });
  });

  it("formules, graphiques natifs et aperçus restent acceptés", () => {
    const o = declarerCompressee(
      odt(
        ["Object 1/content.xml", "<math/>"],
        ["Object 1/styles.xml", "<x/>"],
        ["ObjectReplacements/Object 1", "VCLMTF".repeat(200)],
        ["Object 2", presser("")],
        SAIN,
        GROS,
      ),
      "Object 2",
    );
    expect(juger(o, 16 * 1024)).toMatchObject({ ok: true });
  });
});

describe("message « macros » : propose aussi .odt", () => {
  it("formulaire et e-mails écrits à la main", () => {
    expect(MESSAGES_PIECES_JOINTES.macros("a")).toContain(".odt");
    expect(MESSAGES_PIECES_EMAIL.macros("a")).toContain(".odt");
  });
});
