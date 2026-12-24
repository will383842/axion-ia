/** Tests : chiffre attribué à une source mais absent de l'extrait lu (AUD-L5b-1). */

import { describe, expect, it } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { chiffreDansExtraitActif, controlerChiffresDansExtrait } from "../chiffres-dans-extrait";

const [A, B] = ALL_EXTERNAL_LINKS as unknown as [
  (typeof ALL_EXTERNAL_LINKS)[number],
  (typeof ALL_EXTERNAL_LINKS)[number],
];
const lien = (s: { url: string }): string => `<a href="${s.url}">source</a>`;
const lire =
  (extraits: Record<string, string>) =>
  (id: string): string | null =>
    extraits[id] ?? null;
const controler = (html: string, extraits: Record<string, string>) =>
  controlerChiffresDansExtrait(html, lire(extraits));
const RIEN = { absents: [], nonVerifiables: [] };

describe("chiffreDansExtraitActif", () => {
  it("exige les deux réglages", () => {
    const deux = { CONTENU_CHIFFRE_DANS_EXTRAIT: "true", CONTENU_SOURCES_AVEC_EXTRAIT: "true" };
    expect(chiffreDansExtraitActif(deux)).toBe(true);
    expect(chiffreDansExtraitActif({ CONTENU_CHIFFRE_DANS_EXTRAIT: "true" })).toBe(false);
    expect(chiffreDansExtraitActif({ CONTENU_SOURCES_AVEC_EXTRAIT: "true" })).toBe(false);
    expect(chiffreDansExtraitActif({})).toBe(false);
  });
});

describe("controlerChiffresDansExtrait", () => {
  it("chiffre présent dans l'extrait : rien à signaler", () => {
    const html = `<p>Selon ${lien(A)}, 42 % des PME sont concernées.</p>`;
    expect(controler(html, { [A.id]: "Au total, 42% des PME sont concernées." })).toEqual(RIEN);
  });

  it("chiffre absent : signalé avec la phrase et la source", () => {
    const html = `<p>Début. Selon ${lien(A)}, 42 % des PME sont concernées.</p>`;
    const r = controler(html, { [A.id]: "Au total, 17 % des PME sont concernées." });
    expect(r.absents).toEqual([
      {
        phrase: "Selon source , 42 % des PME sont concernées.",
        nombre: "42%",
        sourceIds: [A.id],
      },
    ]);
    expect(r.nonVerifiables).toEqual([]);
  });

  it("source sans extrait lu : non vérifiable, pas absent", () => {
    const r = controler(`<p>Selon ${lien(A)}, 42 % des PME.</p>`, {});
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(1);
  });

  it("deux sources dont une porte le chiffre : rien à signaler", () => {
    const html = `<p>Selon ${lien(A)} et ${lien(B)}, 42 % des PME.</p>`;
    expect(controler(html, { [A.id]: "Rien ici.", [B.id]: "Soit 42 % des PME." })).toEqual(RIEN);
    expect(controler(html, { [B.id]: "Soit 42 % des PME." })).toEqual(RIEN);
  });

  it("deux sources dont une non lue : non vérifiable", () => {
    const html = `<p>Selon ${lien(A)} et ${lien(B)}, 42 % des PME.</p>`;
    const r = controler(html, { [A.id]: "Rien ici." });
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(1);
  });

  it("les années sont ignorées", () => {
    const html = `<p>En 2024, ${lien(A)} a publié son étude.</p>`;
    expect(controler(html, { [A.id]: "Une étude." })).toEqual(RIEN);
  });

  it("bloc d'hypothèses ignoré", () => {
    const html = `<h3>Hypothèses de calcul</h3><ul><li>42 % du temps gagné, voir ${lien(A)}.</li></ul>`;
    expect(controler(html, { [A.id]: "Rien ici." })).toEqual(RIEN);
  });

  it("phrase sans lien du catalogue : hors champ", () => {
    const html = `<p>Voici 42 % des cas. Voir ${lien(A)}.</p>`;
    expect(controler(html, { [A.id]: "Rien ici." })).toEqual(RIEN);
  });

  it("« million » et « millions » sont la même unité", () => {
    const html = `<p>Selon ${lien(A)}, 1 million d'emplois et 3 millions de postes.</p>`;
    const extrait = "Soit 1 millions d'emplois et 3 million de postes.";
    expect(controler(html, { [A.id]: extrait })).toEqual(RIEN);
  });

  it("nombre écrit en lettres : non vérifiable", () => {
    const r = controler(`<p>Selon ${lien(A)}, la moitié des PME.</p>`, { [A.id]: "Rien ici." });
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(1);
  });

  it("même valeur avec une autre unité : non vérifiable", () => {
    const html = `<p>Selon ${lien(A)}, 42 % des PME et 3 millions d'euros.</p>`;
    const r = controler(html, { [A.id]: "About 42 percent of SMEs, soit 3 000 000 au total." });
    expect(r.absents).toEqual([]);
    expect(r.nonVerifiables).toHaveLength(2);
  });

  it("écriture anglaise des décimales et des milliers reconnue", () => {
    const html = `<p>Selon ${lien(A)}, 4,5 % des 12 000 PME.</p>`;
    expect(controler(html, { [A.id]: "About 4.5% of 12,000 SMEs." })).toEqual(RIEN);
  });
});
