// V2-23 : signature de l'envoi « réseau apporteur ». Secret et identifiant factices.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  CHEMIN_RESEAU_DECLARATION,
  cleIdempotence,
  entetesReseau,
  signatureReseau,
} from "../reseau-signature";

const ID = "11111111-2222-4333-8444-555555555555";
const SECRET = "secret-factice-de-test";
const CORPS = `{"reference_externe":"site:apporteur:${ID}","type":"societe","statut":"actif","contrat_signe_le":"2026-03-02","contrat_fin_le":null,"emis_le":"2026-12-23T12:00:00.000Z"}`;
// Calculés avec openssl, hors du code testé :
//   printf '%s' "$CORPS" | openssl dgst -sha256            (32 premiers caractères)
//   printf '%s' "<ts>.POST <chemin>.<clé>.$CORPS" | openssl dgst -sha256 -hmac "$SECRET"
const CLE = `site-ra:${ID}:c79d7efd9f3b684f4a69ee69b47bb6ca`;
const SIGNATURE = "82e170949a3eb522734f388d93097a494b0e08f758b9ef097dd465d4d37e56a1";

describe("signature réseau", () => {
  it("clé d'idempotence : site-ra:<uuid>:<32 hex du SHA-256 du corps>", () => {
    expect(cleIdempotence(ID, CORPS)).toBe(CLE);
    expect(cleIdempotence(ID, `${CORPS} `)).not.toBe(CLE);
    // Contrainte du CRM, avec un identifiant de fiche (UUID).
    expect(cleIdempotence(ID, CORPS)).toMatch(/^[A-Za-z0-9_:-]+$/);
    expect(cleIdempotence(ID, CORPS).length).toBeLessThan(128);
  });

  it("vecteur figé", () => {
    expect(signatureReseau(SECRET, "1798027200", CLE, CORPS)).toBe(SIGNATURE);
  });

  it("les quatre en-têtes, ts en secondes", () => {
    expect(
      entetesReseau({
        secret: SECRET,
        kid: "kid-factice",
        cle: CLE,
        corps: CORPS,
        maintenant: new Date("2026-12-23T12:00:00.999Z"),
      }),
    ).toStrictEqual({
      "X-Partners-Timestamp": "1798027200",
      "X-Partners-Kid": "kid-factice",
      "X-Partners-Signature": SIGNATURE,
      "Idempotency-Key": CLE,
    });
  });

  it("refuse un horodatage qui n'est pas fait de chiffres (découpe ambiguë)", () => {
    expect(() => signatureReseau(SECRET, "1.2", CLE, CORPS)).toThrow();
    expect(() => signatureReseau(SECRET, "", CLE, CORPS)).toThrow();
  });

  it("liste fermée : route inconnue ou clé d'une autre route refusées", () => {
    const cle = "site-rd:abc:def";
    expect(() => signatureReseau(SECRET, "1", cle, CORPS)).toThrow();
    expect(() => signatureReseau(SECRET, "1", CLE, CORPS, CHEMIN_RESEAU_DECLARATION)).toThrow();
    expect(() => signatureReseau(SECRET, "1", CLE, CORPS, "/autre" as never)).toThrow();
    expect(signatureReseau(SECRET, "1", cle, CORPS, CHEMIN_RESEAU_DECLARATION)).toHaveLength(64);
  });

  it("refuse un secret vide, sans le citer", () => {
    expect(() => signatureReseau("", "1", CLE, CORPS)).toThrow(/secret/);
  });
});

// Garde V2-23 : les deux modules n'ont encore AUCUN appelant. La fiche V2-24, qui
// les branchera, remplacera ce test par sa propre garde.
describe("un seul appelant (V2-23, ouvert par V2-24)", () => {
  const RACINE = process.cwd();
  const IMPORT =
    /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`][^"'`]*(?:instantane-apporteur|reseau-signature)(?:\.[jt]s)?["'`]/;

  function sources(d: string, out: string[] = []): string[] {
    for (const nom of readdirSync(d)) {
      const p = path.join(d, nom);
      if (nom === "node_modules" || nom === "__tests__") continue;
      if (statSync(p).isDirectory()) sources(p, out);
      else if (/\.[cm]?[jt]sx?$/.test(nom) && !/\.(spec|test)\./.test(nom)) out.push(p);
    }
    return out;
  }

  it("le motif reconnaît un import", () => {
    expect(IMPORT.test(`import { a } from "@/server/crm-sync/instantane-apporteur";`)).toBe(true);
    expect(IMPORT.test(`await import("./reseau-signature")`)).toBe(true);
  });

  it("seuls les cinq émetteurs, hors tests, importent ces deux modules", () => {
    const tous = ["src", "scripts", "prisma"].flatMap((d) => sources(path.join(RACINE, d)));
    expect(tous.length).toBeGreaterThan(500);
    expect(tous.some((f) => f.endsWith("reseau-signature.ts"))).toBe(true);
    expect(tous.filter((f) => IMPORT.test(readFileSync(f, "utf8")))).toEqual([
      path.join(RACINE, "src/server/crm-sync/reseau-apporteur.ts"),
      path.join(RACINE, "src/server/crm-sync/reseau-complement.ts"),
      path.join(RACINE, "src/server/crm-sync/reseau-declaration.ts"),
      path.join(RACINE, "src/server/crm-sync/reseau-dementi.ts"),
      path.join(RACINE, "src/server/crm-sync/reseau-indicateurs.ts"),
      path.join(RACINE, "src/server/crm-sync/reseau-transmission.ts"),
    ]);
  });
});
