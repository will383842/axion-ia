/** L'échéance de versement affichée est celle du contrat proposé : 2.11 aujourd'hui, 2.13 une fois allumé. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTRAT_V2_11_MARKDOWN } from "@/features/apporteurs-reseau/contrat-v2-11";
import { CONTRAT_V2_13_MARKDOWN } from "@/features/apporteurs-reseau/contrat-v2-13";

import { AVANTAGES } from "../avantages";
import { ECHEANCES, chiffresPages } from "../chiffres";
import { remplacer } from "../jetons";
import { CONTRATS_COMPATIBLES } from "../vagues/config";

/** La page primes reste fermée jusqu'à l'avenant : elle seule nomme encore une version. */
const PRIMES = "primes-et-challenges-apporteur-d-affaires.json";
const DOSSIER = join(__dirname, "..", "contenus");
const contenus = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".json"))
  .map((f) => [f, readFileSync(join(DOSSIER, f), "utf8")] as const);

const trente = chiffresPages(true, false);
const mensuel = chiffresPages(true, true);

afterEach(() => vi.unstubAllEnvs());

describe("échéance de versement", () => {
  it("suit l'interrupteur du contrat", () => {
    vi.stubEnv("APPORTEURS_CONTRAT_2_13", "");
    expect(chiffresPages(true).echeance).toBe(ECHEANCES.trenteJours);
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
    vi.stubEnv("APPORTEURS_CONTRAT_2_13", "true");
    expect(chiffresPages(true).echeance).toBe(ECHEANCES.mensuelle);
  });

  it("« 30 jours après » est écrit dans le contrat 2.11", () => {
    expect(CONTRAT_V2_11_MARKDOWN).toContain(
      `au plus tard ${ECHEANCES.trenteJours} cet encaissement`,
    );
  });

  it("les pages ne se disent pas compatibles avec la 2.13 tant que son texte garde l'ancienne échéance", () => {
    if (CONTRATS_COMPATIBLES.includes("2.13")) {
      expect(CONTRAT_V2_13_MARKDOWN).toContain(ECHEANCES.mensuelle);
    }
  });

  it("les deux phrases se lisent, sur chaque page et sur la carte", () => {
    const phrases = contenus.flatMap(([, t]) => t.match(/[^".]*\{\{echeance\}\}[^".]*/g) ?? []);
    expect(phrases).toHaveLength(7);
    for (const p of phrases) {
      expect(p).toMatch(/au plus tard \{\{echeance\}\} (cet|ce|le|l')/i);
      expect(remplacer(p, trente)).toMatch(/au plus tard 30 jours après (cet|ce|le|l')/i);
      expect(remplacer(p, mensuel)).toMatch(/au plus tard le 10 du mois qui suit (cet|ce|le|l')/i);
    }
    expect(AVANTAGES.paiement!.texte(mensuel)).toContain(
      "au plus tard le 10 du mois qui suit le paiement",
    );
  });

  /** Les citations (non affichées) reprennent le contrat mot pour mot : elles ne comptent pas. */
  it("aucune page n'écrit cette échéance en dur", () => {
    const dur = /(30|trente) jours (après|suivant)[^".]*(encaissement|paiement|règlement)/i;
    expect(
      contenus.filter(([, t]) => dur.test(t.replace(/"citation": "[^"]*"/g, ""))).map(([f]) => f),
    ).toEqual([]);
  });

  it("aucune page ouvrable ne nomme un numéro de version du contrat", () => {
    expect(
      contenus.filter(([f, t]) => f !== PRIMES && /version 2\.\d+/.test(t)).map(([f]) => f),
    ).toEqual([]);
  });
});
