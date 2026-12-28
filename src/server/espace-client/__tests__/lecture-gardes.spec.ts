// @vitest-environment node
/**
 * Espace client (ADR 0086, lot L7), gardes lues dans le code :
 *   1. une seule porte vers les clauses des pièces, donc une seule règle « annulée, remplacée, spécimen » ;
 *   2. la lecture ne fait que lire, et ne lit ni taux individuel, ni titre de projet, ni montant ;
 *   3. la clé de stockage ne sort pas de `pieces/servir.ts`, qui trace AVANT de signer ;
 *   4. les octets d'un document de projet non plus : relus et comparés dans la transaction, puis tracés, puis
 *      rendus ; ni son nom de fichier ni son titre n'est lu (L9).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = path.join(process.cwd(), "src");
const ESPACE = "server/espace-client";

/** Le code sans ses commentaires. */
const code = (f: string): string =>
  readFileSync(path.join(SRC, f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

const sous = (dossier: string): string[] =>
  readdirSync(path.join(SRC, dossier), { recursive: true, encoding: "utf8" })
    .map((f) => path.posix.join(dossier, f.split(path.sep).join("/")))
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.(?:spec|test)\./.test(f));

const citent = (motif: RegExp, ou: readonly string[]) => ou.filter((f) => motif.test(code(f)));

const espace = [...sous(ESPACE), ...sous("app/[locale]/espace-client")];
const lecture = sous(`${ESPACE}/lecture`);
const SERVIR = `${ESPACE}/pieces/servir.ts`;

describe("une seule porte vers les pièces", () => {
  it("les clauses ne sont prises que par `lecture/pieces.ts`, en un seul appel", () => {
    expect(citent(/\bclausesPiecesPour\b/, sous("server").concat(sous("app")))).toEqual([
      `${ESPACE}/lecture/pieces.ts`,
      "server/qualiopi/espace-client/pieces-visibles.ts",
    ]);
    expect(code(`${ESPACE}/lecture/pieces.ts`).match(/\bclausesPiecesPour\(/g)).toHaveLength(1);
  });

  it("tout document lu porte la règle d'état", () => {
    const c = code(`${ESPACE}/lecture/pieces.ts`);
    const lectures = [...c.matchAll(/documentGenere\.find\w+\(\{\s*where: ([^\n]+)/g)].map(
      (m) => m[1],
    );
    expect(lectures).toHaveLength(3);
    for (const l of lectures) expect(l).toMatch(/DOCUMENT_SERVABLE|\bdocuments\b/);
    expect(c.match(/DOCUMENT_SERVABLE/g)).toHaveLength(3);
  });
});

describe("la lecture ne fait que lire", () => {
  it("aucune écriture", () => {
    expect(lecture.length).toBeGreaterThanOrEqual(8);
    const ecriture =
      /\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\(|\$(?:execute|query)Raw/;
    expect(citent(ecriture, lecture)).toEqual([]);
    expect(ecriture.test("prisma.devis.updateMany({})")).toBe(true);
  });

  it("ni taux individuel, ni titre, ni montant, ni donnée de santé ou d'évaluation", () => {
    const interdit =
      /\b(?:tauxPresencePct|titre|titreSession|montant\w*|\w*[hH]andicap\w*|attestationResultat|sortieMotif|probabilitePct): true/;
    expect(citent(interdit, espace)).toEqual([]);
    expect(interdit.test("select: { tauxPresencePct: true }")).toBe(true);
  });
});

describe("la clé de stockage", () => {
  it("ne se construit et ne se signe que dans `pieces/servir.ts`", () => {
    expect(citent(/r2-storage|documentPdfKey|getSignedUrlR2/, espace)).toEqual([SERVIR]);
    expect(citent(/\bpdfUrl\b|fichierPdfUrl/, espace)).toEqual([]);
  });

  it("n'entre dans aucun message, ni dans ce que la route reçoit", () => {
    const c = code(SERVIR);
    for (const [, argument] of c.matchAll(/\bechec\(([^)]*)\)/g)) {
      expect(argument).not.toMatch(/\bcle\b|exemplaireSigneKey|\.message/);
    }
    expect(c).not.toMatch(/\.message\b/);
    expect(c.match(/console\./g)).toHaveLength(1);
    expect(c).toContain('return { etat: "servie", url };');
  });

  it("la trace précède la signature, et rien ne l'avale", () => {
    const c = code(SERVIR);
    const rangs = [
      "checkRateLimit(`",
      "trouverPiece(perimetre, membre.role, genre, id)",
      "existsInR2(cle",
      // Tout est relu dans la transaction de la trace.
      "$transaction(",
      "sessionToujoursOuverte(tx",
      "accesOuvert(actuel, tx",
      "trouverPiece(dansCePerimetre, membre.role, genre, id, tx)",
      "tracerAcces(tx",
      "getSignedUrlR2(cle",
    ].map((a) => c.indexOf(a));
    expect(rangs.every((r) => r > 0)).toBe(true);
    expect([...rangs].sort((x, y) => x - y)).toEqual(rangs);
    expect(c.match(/getSignedUrlR2\(/g)).toHaveLength(1);
  });
});

describe("les documents de projet", () => {
  it("leur nom de fichier et leur lien ne sont lus nulle part, leurs octets dans `servir.ts` seulement", () => {
    expect(citent(/\bfichierNom\b|\blienUrl\b|\btelechargerDocument\b/, espace)).toEqual([]);
    expect(citent(/\bdocumentProjetContenu\b|\bcontenu: /, espace)).toEqual([SERVIR]);
    expect(citent(/\bfichierSha256\b/, espace)).toEqual([`${ESPACE}/lecture/pieces.ts`]);
  });

  it("une seule clause : la liste et la pièce la prennent toutes deux de `clausesServables`", () => {
    const c = code(`${ESPACE}/lecture/pieces.ts`);
    const lectures = [...c.matchAll(/documentProjet\.find\w+\(\{\s*where: ([^\n]+)/g)];
    expect(lectures.map((m) => m[1])).toEqual([
      "{ AND: [documentsProjet, { id }] },",
      "clauses.documentsProjet,",
    ]);
  });

  it("débit, périmètre, transaction, accès relu, clause relue, octets, empreinte, trace, réponse", () => {
    const c = code(SERVIR);
    const rangs = [
      "checkRateLimit(`",
      "trouverPiece(perimetre, membre.role, genre, id)",
      "$transaction(",
      "sessionToujoursOuverte(tx",
      "accesOuvert(actuel, tx",
      "trouverPiece(dansCePerimetre, membre.role, genre, id, tx)",
      "tx.documentProjetContenu.findUnique(",
      "octets?.length !== encore.taille",
      "empreinte(octets) !== encore.sha256",
      "tracerAcces(tx",
      "return servie;",
    ].map((a) => c.indexOf(a));
    expect(rangs.every((r) => r > 0)).toBe(true);
    expect([...rangs].sort((x, y) => x - y)).toEqual(rangs);
    expect(c.match(/documentProjetContenu/g)).toHaveLength(1);
  });
});
