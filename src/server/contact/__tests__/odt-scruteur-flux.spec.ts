/**
 * #4617 — le scruteur d'un ODT, lu en flux : coût borné, aucun leurre ne masque la suite,
 * manifeste lu où qu'il soit, objets sans extension jugés sur leurs premiers octets.
 */
import { deflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fabriquerZip } from "@/lib/contact/__tests__/zip-de-test";
import { MESSAGES_PIECES_JOINTES } from "@/lib/contact/pieces-jointes";
import { MESSAGES_PIECES_EMAIL } from "@/lib/email-manuel/pieces-jointes";
import { ScruteurPieceJointe } from "@/server/contact/octets-pieces-jointes";

/** Ce que le contrôle décompresse réellement : appels et octets rendus. */
const zlib = vi.hoisted(() => ({ appels: 0, octets: 0 }));
vi.mock("node:zlib", async (original) => {
  const reel = await original<typeof import("node:zlib")>();
  const inflateRawSync = (...a: Parameters<typeof reel.inflateRawSync>) => {
    zlib.appels++;
    const r = reel.inflateRawSync(...a) as unknown as Buffer | { buffer: Buffer };
    zlib.octets += "buffer" in r && Buffer.isBuffer(r.buffer) ? r.buffer.length : 0;
    return r;
  };
  return { ...reel, default: { ...reel, inflateRawSync }, inflateRawSync };
});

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

/** Un octet neutre devant : sinon l'entrée porteuse est refusée pour sa seule signature ZIP. */
const enfoui = (b: Buffer) => Buffer.concat([Buffer.from("."), b]);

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

beforeEach(() => Object.assign(zlib, { appels: 0, octets: 0 }));
afterEach(() => vi.restoreAllMocks());

describe("coût borné (pas de gel du serveur)", () => {
  it("des milliers de faux en-têtes à nom de 64 Ko : aucun nom démesuré n'est décodé", () => {
    const o = odt(["Pictures/a.bin", enfoui(repete(leurre(0xffff), 6800))], SAIN);
    const decode = vi.spyOn(TextDecoder.prototype, "decode");
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
    expect(decode.mock.calls.length).toBeLessThan(10);
    expect(Math.max(...decode.mock.calls.map((c) => c[0]?.byteLength ?? 0))).toBeLessThan(2048);
  });

  it("des faux en-têtes chevauchants à nom court : leur nombre est plafonné", () => {
    const o = odt(["Pictures/a.bin", enfoui(repete(leurre(40), 30_000))], SAIN);
    const decode = vi.spyOn(TextDecoder.prototype, "decode");
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
    expect(decode.mock.calls.length).toBeLessThanOrEqual(20_001);
  });
});

/**
 * `n` en-têtes cachés sans extension, compressés, dont le champ « extra » mène
 * tous à la MÊME zone (31 octets d'en-tête et de nom chacun).
 */
function chevauchants(n: number, zone: Buffer): Buffer {
  const entetes = Array.from({ length: n }, (_, k) => {
    const b = Buffer.alloc(31);
    b.writeUInt32LE(0x04034b50, 0);
    b.writeUInt16LE(8, 8);
    b.writeUInt16LE(1, 26);
    b.writeUInt16LE((n - k - 1) * 31, 28);
    b.write("x", 30);
    return b;
  });
  return Buffer.concat([...entetes, zone]);
}

/** Déclare compressées toutes les entrées `nom*` (leurs octets le sont déjà). */
function toutesCompressees(o: Uint8Array, prefixe: string): Uint8Array {
  const b = Buffer.from(o);
  for (let i = b.indexOf("PK\u0001\u0002"); i >= 0; i = b.indexOf("PK\u0001\u0002", i + 4)) {
    if (!b.toString("utf8", i + 46, i + 46 + b.readUInt16LE(i + 28)).startsWith(prefixe)) continue;
    b.writeUInt16LE(8, i + 10);
    b.writeUInt16LE(8, b.readUInt32LE(i + 42) + 8);
  }
  return new Uint8Array(b);
}

describe("budget de décompression cumulé par fichier", () => {
  it("des entrées chevauchantes vers une même zone très compressée : arrêt au budget", () => {
    const zone = presser(Buffer.alloc(4 * 1024 * 1024));
    const o = odt(["Pictures/a.bin", enfoui(chevauchants(2000, zone))], SAIN);
    expect(juger(o, 64 * 1024)).toMatchObject({ ok: false, motif: "contenu" });
    expect(zlib.octets).toBeLessThan(34 * 1024 * 1024);
    expect(zlib.appels).toBeLessThan(2000);
  });

  it("des milliers de petites entrées compressées : le nombre d'appels est borné", () => {
    const petit = presser("abcdefghijklmnop");
    const entrees = Array.from({ length: 10_100 }, (_, k): Entree => [`P/${k}.bin`, petit]);
    const o = toutesCompressees(odt(SAIN, ...entrees), "P/");
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
    expect(zlib.appels).toBeLessThanOrEqual(10_000);
  });

  it("un document de 500 entrées compressées reste accepté", () => {
    const petit = presser("<x/>".repeat(100));
    const entrees = Array.from({ length: 500 }, (_, k): Entree => [`P/${k}.xml`, petit]);
    expect(juger(toutesCompressees(odt(SAIN, ...entrees), "P/"))).toMatchObject({ ok: true });
  });

  it("un en-tête local au nom vide est refusé", () => {
    const o = odt(["Pictures/a.bin", cachee(["", "x"])], SAIN);
    expect(juger(o)).toMatchObject({ ok: false, motif: "contenu" });
  });
});

describe("plafond d'en-têtes locaux, sans chevauchement ni nom anormal", () => {
  const entete = cachee(["a.txt", ""]);
  it.each([
    [19_000, true],
    [20_000, false],
  ])("%i en-têtes cachés avec extension : accepté = %s", (n, ok) => {
    const o = odt(["Pictures/a.bin", enfoui(repete(entete, n))], SAIN);
    expect(juger(o, 64 * 1024)).toMatchObject({ ok });
  });
});

describe("chaque entrée du répertoire central a son en-tête local", () => {
  const REFUS = { ok: false, motif: "contenu" };
  const IMAGE: Entree = ["Pictures/a.png", "PNG-donnees"];
  /** Retouche l'entrée `nom` d'un ODT dont le manifeste et l'image sont loin de la fin. */
  function retouche(nom: string, f: (b: Buffer, p: ReturnType<typeof positions>) => void) {
    const b = Buffer.from(odt(IMAGE, SAIN, GROS));
    f(b, positions(b, nom));
    return juger(b, 64 * 1024);
  }

  it("témoin : accepté sans retouche", () => {
    expect(retouche("Pictures/a.png", () => {})).toMatchObject({ ok: true });
  });

  it.each(["Pictures/a.png", "META-INF/manifest.xml", "content.xml"])(
    "position sans en-tête local (%s)",
    (nom) => {
      expect(retouche(nom, (b, p) => b.writeUInt32LE(p.locale + 1, p.centrale + 42))).toMatchObject(
        REFUS,
      );
    },
  );

  it.each(["Pictures/a.png", "content.xml"])("nom local différent (%s)", (nom) => {
    expect(retouche(nom, (b, p) => b.write("Z", p.locale + 30))).toMatchObject(REFUS);
  });

  it.each(["Pictures/a.png", "content.xml"])("méthode locale différente (%s)", (nom) => {
    expect(retouche(nom, (b, p) => b.writeUInt16LE(8, p.locale + 8))).toMatchObject(REFUS);
  });

  it("entrées qui se chevauchent", () => {
    expect(retouche("content.xml", (b, p) => b.writeUInt32LE(200, p.centrale + 20))).toMatchObject(
      REFUS,
    );
  });

  it("données qui débordent sur le répertoire central", () => {
    const b = Buffer.from(odt(SAIN, IMAGE));
    b.writeUInt32LE(500, positions(b, "Pictures/a.png").centrale + 20);
    expect(juger(b)).toMatchObject(REFUS);
  });
});

describe("un leurre ne masque pas la suite", () => {
  const DECOUPES_FINES = [7, ...DECOUPES];
  const BASIC: Entree = ["Basic/Standard/M.xml", "Sub Main"];

  it.each(DECOUPES_FINES)("nom annoncé au-delà des octets reçus (pas %s)", (pas) => {
    const o = odt(SAIN, ["Pictures/a.bin", enfoui(Buffer.concat([leurre(0xffff), cachee(BASIC)]))]);
    expect(juger(o, pas)).toMatchObject({ ok: false });
  });

  it.each(DECOUPES_FINES)(
    "nom court qui dépasse la fin : la suite est examinée (pas %s)",
    (pas) => {
      const o = odt(SAIN, ["Pictures/a.bin", enfoui(Buffer.concat([leurre(1000), cachee(BASIC)]))]);
      expect(juger(o, pas)).toMatchObject({ ok: false, motif: "macros" });
    },
  );

  it.each(DECOUPES_FINES)("en-tête resté en attente à la fin : refusé (pas %s)", (pas) => {
    const o = odt(SAIN, ["Pictures/a.bin", enfoui(leurre(1000))]);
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
    const o = odt(["Pictures/a.bin", enfoui(cachee(SAIN))], SAIN, GROS);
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

  it.each(["x.bin", "Pictures/image.png", "a/objet.xml"])("objet OLE sous « %s »", (nom) => {
    expect(juger(odt([nom, objetOle], SAIN))).toMatchObject({ ok: false, motif: "contenu" });
    const c = declarerCompressee(odt([nom, presser(objetOle)], SAIN), nom);
    expect(juger(c)).toMatchObject({ ok: false, motif: "contenu" });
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

describe("signatures embarquées : ZIP et programmes, avec ou sans extension", () => {
  const REFUS = { ok: false, motif: "contenu" };
  const bourre = Buffer.alloc(2048, 7);
  const signatures: ReadonlyArray<readonly [string, Buffer]> = [
    ["ZIP", Buffer.from("PK\u0003\u0004")],
    ["MZ", Buffer.from("MZ")],
    ["ELF", Buffer.from([0x7f, 0x45, 0x4c, 0x46])],
    ["Mach-O", Buffer.from([0xcf, 0xfa, 0xed, 0xfe])],
    ["binaire universel", Buffer.from([0xca, 0xfe, 0xba, 0xbe])],
    ["script", Buffer.from("#!")],
  ];

  it.each(signatures)("%s : stocké, compressé, ou plus court que 8 octets", (type, sig) => {
    // ZIP : une vraie archive, sinon le refus viendrait du nom lu après la signature.
    const contenus =
      type === "ZIP"
        ? [Buffer.from(fabriquerZip([["a.txt", "bonjour"]]))]
        : [Buffer.concat([sig, bourre]), sig];
    if (type === "ZIP") {
      const court = declarerCompressee(odt(["Object 1", presser(sig)], SAIN), "Object 1");
      expect(juger(court)).toMatchObject(REFUS);
    }
    for (const contenu of contenus) {
      for (const nom of ["Object 1", "Pictures/image.png"]) {
        expect(juger(odt([nom, contenu], SAIN, GROS), 16 * 1024)).toMatchObject(REFUS);
        const c = declarerCompressee(odt([nom, presser(contenu)], SAIN), nom);
        expect(juger(c)).toMatchObject(REFUS);
      }
    }
  });

  it.each(DECOUPES)("un vrai ZIP stocké sans extension est refusé (pas %s)", (pas) => {
    const zip = fabriquerZip([["a.txt", "bonjour"]]);
    expect(juger(odt(["Object 1", zip], SAIN, GROS), pas)).toMatchObject(REFUS);
  });

  it("taille nulle annoncée au répertoire central : ne blanchit pas une archive", () => {
    const b = Buffer.from(odt(["Object 1", fabriquerZip([["a.txt", "x"]])], SAIN));
    b.writeUInt32LE(0, positions(b, "Object 1").centrale + 20);
    expect(juger(b)).toMatchObject(REFUS);
  });

  it.each(DECOUPES)("entrées vides suivies d'une autre entrée : acceptées (pas %s)", (pas) => {
    const o = odt(
      ["Configurations2/toolbar/", ""],
      ["Configurations2/menubar/", ""],
      ["Configurations2/accelerator/current.xml", ""],
      SAIN,
    );
    expect(juger(o, pas)).toMatchObject({ ok: true });
  });

  it("un manifeste qui commence comme un programme est refusé", () => {
    const o = odt(["META-INF/manifest.xml", "#!/bin/sh"]);
    expect(juger(o)).toMatchObject(REFUS);
  });

  const PROGRAMME = Buffer.concat([Buffer.from("MZ"), bourre]);

  it.each([
    ["stocké", PROGRAMME, 0],
    ["compressé", presser(PROGRAMME), 8],
  ])("manifeste absent du répertoire central, %s : refusé", (_, donnees, methode) => {
    const entete = Buffer.from(cachee(["META-INF/manifest.xml", donnees]));
    entete.writeUInt16LE(methode, 8);
    expect(juger(odt(["Pictures/a.bin", enfoui(entete)]))).toMatchObject(REFUS);
  });

  it("manifeste annoncé vide au répertoire central : ses octets sont jugés", () => {
    const b = Buffer.from(odt(["META-INF/manifest.xml", PROGRAMME]));
    b.writeUInt32LE(0, positions(b, "META-INF/manifest.xml").centrale + 20);
    expect(juger(b)).toMatchObject(REFUS);
  });
});

// Structures REPRODUITES (noms, méthodes, premiers octets), non produites par ces logiciels.
describe("ODT ordinaires de LibreOffice, Word et Google Docs : acceptés", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
  const XML = '<?xml version="1.0" encoding="UTF-8"?><office:x/>';
  const commun: Entree[] = [["styles.xml", XML], ["meta.xml", XML], ["settings.xml", XML], SAIN];

  it.each<[string, Entree[]]>([
    [
      "LibreOffice",
      [
        ["Configurations2/popupmenu/", ""],
        ["Configurations2/images/Bitmaps/", ""],
        ["manifest.rdf", XML],
        ["Thumbnails/thumbnail.png", PNG],
        ["Pictures/1.png", PNG],
        ["Pictures/2.svg", "<svg/>"],
        ["Object 1/content.xml", XML],
        ["ObjectReplacements/Object 1", Buffer.from("VCLMTF\u0001\u0000")],
        ["layout-cache", Buffer.from([0, 4, 0, 0, 0])],
      ],
    ],
    [
      "Word",
      [
        ["media/image1.jpeg", JPG],
        ["media/image2.emf", Buffer.from([1, 0, 0, 0, 108, 0, 0, 0])],
      ],
    ],
    [
      "Google Docs",
      [
        ["Pictures/100000000000.jpg", JPG],
        ["Pictures/100000000001.png", PNG],
      ],
    ],
  ])("%s, stocké et compressé", (_, entrees) => {
    expect(juger(odt(...entrees, ...commun))).toMatchObject({ ok: true });
    const pressees = entrees.map(([n, c]): Entree => [
      n,
      n.endsWith("/") ? c : presser(Buffer.from(c)),
    ]);
    let o: Uint8Array = odt(...pressees, ...commun);
    for (const [n] of pressees) if (!n.endsWith("/")) o = declarerCompressee(o, n);
    expect(juger(o)).toMatchObject({ ok: true });
  });
});

describe("message « macros » : propose aussi .odt", () => {
  it("formulaire et e-mails écrits à la main", () => {
    expect(MESSAGES_PIECES_JOINTES.macros("a")).toContain(".odt");
    expect(MESSAGES_PIECES_EMAIL.macros("a")).toContain(".odt");
  });
});
