// @vitest-environment node
// Environnement `node` requis : `buildOrganizationJsonLd` lit des env vars
// SERVEUR (t3-env), dont l'accès lève sous jsdom (« server var on client »).
/**
 * Garde-fou CI « le JSON-LD doit matcher le registre » — vérifié sur pièces le
 * 02/08/2026 (Kbis RCS Grenoble à jour au 30/07/2026, n° de gestion 2026B01964,
 * + avis de situation SIRENE du 02/08/2026, qui concordent).
 *
 * Pourquoi ce test existe : `legalName` et `address` sont les deux champs que
 * Google rapproche des registres publics (SIRENE / INPI) pour décider si
 * l'entité du site EST l'entreprise immatriculée. Un écart d'un caractère
 * (« Axion-IA SAS » au lieu de « AXION IA SAS », complément de domiciliation
 * omis) casse ce rapprochement et coûte le Knowledge Panel — sans jamais faire
 * échouer un build. D'où l'enforcement permanent ici.
 *
 * Trois invariants, correspondant aux trois écarts constatés le 02/08/2026 :
 *   1. la raison sociale est celle du Kbis (sans trait d'union) ;
 *   2. plus AUCUNE duplication littérale de la raison sociale sous `src/` —
 *      elle dérivait de 7 copies divergentes de la SSOT `BRAND` ;
 *   3. l'adresse émise porte le complément de domiciliation, et l'identifiant
 *      légal est étiqueté d'après sa forme réelle (un SIRET n'est pas un RCS).
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { BRAND } from "@/lib/brand";
import { buildOrganizationJsonLd } from "@/lib/seo";

const SRC = path.resolve(process.cwd(), "src");

/**
 * Le fichier SSOT lui-même est le seul endroit qui a le droit de l'écrire.
 *
 * 🔑 2026-08-31 — la SSOT a DÉMÉNAGÉ de `brand.ts` vers `identite-legale-ssot.ts`,
 * et ce chemin a suivi. Motif : le pied de page légal des e-mails a besoin de la
 * raison sociale, mais il est rendu dans le worker BullMQ, sur un trajet qui ne
 * charge pas `@/env` — or `brand.ts` l'importe. Deux règles justes se
 * contredisaient (« dériver plutôt que recopier » contre « garder le rendu
 * d'e-mail pur ») ; on a déplacé le littéral dans un module SANS AUCUN IMPORT
 * plutôt que de sacrifier l'une des deux.
 *
 * `brand.ts` continue d'exposer `BRAND.legalName` — il le dérive désormais.
 * L'invariant surveillé ici est inchangé : UN SEUL endroit écrit le littéral.
 */
const SSOT_FILE = path.join("src", "lib", "identite-legale-ssot.ts");

const SCANNED_EXT = new Set([".ts", ".tsx"]);

/** Les fixtures de test posent des identités arbitraires — c'est leur métier. */
const IS_TEST_FILE = /\.(spec|test)\.tsx?$/;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === "generated") continue;
      walk(full, out);
      continue;
    }
    if (SCANNED_EXT.has(path.extname(entry))) out.push(full);
  }
  return out;
}

describe("identité légale — le JSON-LD doit matcher le registre", () => {
  it("1. `BRAND.legalName` est la dénomination immatriculée, sans trait d'union", () => {
    // Kbis : « Dénomination ou raison sociale : AXION IA ». Le tiret appartient
    // à la marque commerciale (`BRAND.name`), pas à la personne morale.
    expect(BRAND.legalName).toBe("AXION IA SAS");
    expect(BRAND.legalName).not.toContain("-");
    // La marque, elle, garde son tiret — les deux ne doivent pas fusionner.
    expect(BRAND.name).toBe("Axion-IA");
  });

  it("2. aucune raison sociale dupliquée en dur hors de la SSOT", () => {
    // Attrape les deux orthographes : l'ancienne (avec tiret, celle qui a
    // divergé) et la nouvelle — toute copie littérale re-divergera un jour.
    const FORBIDDEN = /legalName:\s*"(Axion-IA SAS|AXION IA SAS)"/;

    const offenders = walk(SRC)
      .filter((file) => !file.endsWith(SSOT_FILE) && !IS_TEST_FILE.test(file))
      .filter((file) => FORBIDDEN.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(process.cwd(), file));

    expect(offenders, "dériver de `BRAND.legalName` au lieu de recopier").toEqual([]);
  });

  it("3a. l'adresse du siège émise dans le JSON-LD est complète, sans complément (décision Will 2026-12-20)", () => {
    // Remplace l'ancien 3a, qui exigeait la rue, le code postal et « Grenoble »
    // au caractère près (rapprochement NAP avec SIRENE). Williams a tranché
    // (audit harmonie n°19) : pays seulement dans les données structurées ;
    // l'adresse complète reste dans les mentions légales, les CGV, le devis et
    // le pied d'e-mail — documents où elle est obligatoire.
    const org = buildOrganizationJsonLd({ locale: "fr" }) as {
      legalName: string;
      address: Record<string, string>;
      foundingLocation: { address: Record<string, string> };
    };

    // La raison sociale, elle, reste exacte : c'est le champ que les registres rapprochent.
    expect(org.legalName).toBe(BRAND.legalName);
    // Décision Will 2026-12-20 : `address` = adresse complète du siège (sans complément) ;
    // le lieu de fondation reste « pays seulement ».
    expect(org.address).toEqual({
      "@type": "PostalAddress",
      streetAddress: "11 Avenue Paul Verlaine",
      postalCode: "38100",
      addressLocality: "Grenoble",
      addressCountry: "FR",
    });
    expect(org.foundingLocation.address).toEqual({
      "@type": "PostalAddress",
      addressCountry: "FR",
    });

    const json = JSON.stringify(buildOrganizationJsonLd({ locale: "fr" }));
    expect(json).not.toMatch(/ELITE BUREAUX|bo[iî]te|\bBP\b/i);
  });

  it("3a-bis. l'adresse du siège ne dépend d'AUCUNE env var", () => {
    // Constaté en prod le 02/08/2026 : `COMPANY_ADDRESS` était absente au SSG
    // (pas un build-arg) mais présente au runtime, avec une valeur SANS le
    // complément de domiciliation. Le même nœud `#organization` déclarait donc
    // deux `streetAddress` différentes selon que la page était figée au build
    // ou rendue à la volée. Une adresse de siège est publique et figée au Kbis :
    // la rendre configurable garantit qu'elle re-divergera.
    const source = readFileSync(path.join(SRC, "lib", "seo.ts"), "utf8");
    const builder = source.slice(
      source.indexOf("function buildSiegePostalAddress"),
      source.indexOf("function describeRegistrationNumber"),
    );

    expect(builder, "le builder d'adresse doit être présent").not.toBe("");
    expect(builder).not.toContain("COMPANY_ADDRESS");
    expect(builder).not.toContain("env.");
  });

  it("3b. l'identifiant légal est étiqueté d'après sa forme, pas supposé", () => {
    // Le champ était étiqueté « immatriculation RCS » en dur alors que l'env
    // var porte un SIRET — le pied de page des emails, lui, disait « SIRET ».
    const label = (registrationNumber: string) =>
      (
        buildOrganizationJsonLd({ locale: "fr", registrationNumber }) as {
          identifier: { propertyID: string; value: string };
        }
      ).identifier.propertyID;

    expect(label("12345678901234")).toBe("SIRET");
    expect(label("123 456 789 01234")).toBe("SIRET");
    expect(label("123456789")).toBe("SIREN");
    expect(label("123 456 789")).toBe("SIREN");
    // Forme libre (« RCS Grenoble 123 456 789 ») → libellé générique.
    expect(label("RCS Grenoble 123 456 789")).toBe("immatriculation RCS");
  });

  it("3c. identifiant absent ⇒ champ omis, jamais de valeur vide", () => {
    const org = buildOrganizationJsonLd({ locale: "fr" }) as Record<string, unknown>;
    expect(org).not.toHaveProperty("identifier");
  });
});
