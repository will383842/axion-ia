/** Gabarit Guide (M-G2) — fonctions pures : étapes, encadrés, check-list, récapitulatif, durée. */
import { describe, expect, it } from "vitest";
import {
  dureeDansTexte,
  extraireTempsEstime,
  marquerAvant,
  marquerEncadres,
  marquerEtapes,
  marquerRecap,
} from "@/lib/blog/guide";

const LIBELLE = (numero: number, total: number) => `Étape ${numero} sur ${total}`;

describe("dureeDansTexte", () => {
  it("relève une durée lisible : ≈, minutes, heure", () => {
    expect(dureeDansTexte("Étape 1 : Enregistrer (≈ 5 min)")).toBe("≈ 5 min");
    expect(dureeDansTexte("environ 10 minutes")).toBe("environ 10 minutes");
    expect(dureeDansTexte("1 h 30")).toBe("1 h 30");
  });
  it("rend null sans durée", () => {
    expect(dureeDansTexte("Étape 2 : Transcrire")).toBeNull();
    expect(dureeDansTexte("")).toBeNull();
  });
});

describe("marquerEtapes", () => {
  const CORPS =
    '<h2 id="avant">Avant de commencer</h2><ul><li>Prérequis</li></ul>' +
    '<h2 id="etape-1">Étape 1 : Enregistrer (≈ 5 min)</h2><p>P1</p>' +
    '<h2 id="etape-2">Étape 2 : Transcrire</h2><p>P2</p>';

  it("enveloppe chaque étape, numérote, garde l'ancre et le texte du h2", () => {
    const r = marquerEtapes(CORPS, { libelleEtape: LIBELLE });
    expect(r.total).toBe(2);
    expect(r.etapes).toEqual([
      { anchor: "etape-1", titre: "Enregistrer (≈ 5 min)", duree: "≈ 5 min" },
      { anchor: "etape-2", titre: "Transcrire", duree: null },
    ]);
    expect(r.html).toContain('class="etape" style="--n: 1; --total: 2" aria-labelledby="etape-1"');
    expect(r.html).toContain('<span class="etape__num" aria-hidden="true">1</span>');
    expect(r.html).toContain("Étape 1 sur 2");
    expect(r.html).toContain('<span class="etape__duree">≈ 5 min</span>');
    expect(r.html).toContain('<h2 id="etape-1">Étape 1 : Enregistrer (≈ 5 min)</h2>');
    expect(r.html).toContain('class="etape etape--derniere" style="--n: 2; --total: 2"');
    expect(r.html).toContain("<p>P1</p>");
  });

  it("laisse intactes les sections qui ne sont pas des étapes", () => {
    const r = marquerEtapes(CORPS, { libelleEtape: LIBELLE });
    expect(r.html).toContain('<h2 id="avant">Avant de commencer</h2><ul><li>Prérequis</li></ul>');
  });

  it("accepte l'ancre « step-n » comme marqueur d'étape", () => {
    const r = marquerEtapes(
      '<h2 id="step-1">Comment faire ?</h2><p>A</p><h2 id="step-2">Puis après ?</h2><p>B</p>',
      { libelleEtape: LIBELLE },
    );
    expect(r.total).toBe(2);
    expect(r.etapes.map((e) => e.titre)).toEqual(["Comment faire ?", "Puis après ?"]);
  });

  it("rend le HTML inchangé avec 0 ou 1 étape", () => {
    expect(marquerEtapes("<h2 id='a'>Un</h2><p>Corps</p>", { libelleEtape: LIBELLE })).toEqual({
      html: "<h2 id='a'>Un</h2><p>Corps</p>",
      etapes: [],
      total: 0,
    });
    const une = '<h2 id="e">Étape 1 : Seule</h2><p>X</p><h2 id="f">Fin</h2><p>Y</p>';
    expect(marquerEtapes(une, { libelleEtape: LIBELLE })).toEqual({
      html: une,
      etapes: [],
      total: 0,
    });
  });

  it("pose un id si le h2 d'étape n'en a pas", () => {
    const r = marquerEtapes("<h2>Étape 1 : Un</h2><p>A</p><h2>Étape 2 : Deux</h2><p>B</p>", {
      libelleEtape: LIBELLE,
    });
    expect(r.total).toBe(2);
    expect(r.html).toContain('aria-labelledby="etape-1-un"');
    expect(r.html).toContain('<h2 id="etape-1-un">Étape 1 : Un</h2>');
  });
});

describe("marquerEncadres", () => {
  it("callout-warning → attention, callout-info → à savoir, libellé conservé", () => {
    const h = marquerEncadres(
      '<aside class="callout callout-warning"><p class="callout-label">Attention</p><p>X</p></aside>' +
        '<aside class="callout callout-info"><p class="callout-label">À savoir</p><p>Y</p></aside>',
    );
    expect(h).toContain(
      '<section class="encadre encadre--attention" aria-labelledby="guide-encadre-1"><p id="guide-encadre-1" class="encadre__titre">Attention</p><p>X</p></section>',
    );
    expect(h).toContain(
      '<section class="encadre encadre--bon" aria-labelledby="guide-encadre-2"><p id="guide-encadre-2" class="encadre__titre">À savoir</p><p>Y</p></section>',
    );
  });

  it("ne touche pas un <aside> qui n'est pas un callout", () => {
    const h = marquerEncadres('<aside class="note">Y</aside>');
    expect(h).toBe('<aside class="note">Y</aside>');
  });
});

describe("marquerAvant", () => {
  const PARAMS = { titre: "Avant de commencer", intro: "Vérifiez ces points." };

  it("transforme la première liste de la section en check-list .avant/.cases", () => {
    const h = marquerAvant(
      '<h2 id="avant">Avant de commencer</h2><p>Intro.</p><ul><li><strong>A</strong> texte</li></ul><h2 id="s">Suite</h2>',
      PARAMS,
    );
    expect(h).toContain('<h2 id="avant">Avant de commencer</h2><p>Intro.</p><div class="avant">');
    expect(h).toContain('<ul class="cases"><li><span><strong>A</strong> texte</span></li></ul>');
    expect(h).toContain('<h2 id="s">Suite</h2>');
  });

  it("reconnaît « De quoi avez-vous besoin avant de commencer ? »", () => {
    const h = marquerAvant(
      '<h2 id="de-quoi">De quoi avez-vous besoin avant de commencer ?</h2><ul><li>Un compte</li></ul>',
      PARAMS,
    );
    expect(h).toContain('<div class="avant">');
    expect(h).toContain('<ul class="cases"><li><span>Un compte</span></li></ul>');
  });

  it("rend le HTML inchangé sans section de prérequis", () => {
    const html = '<h2 id="a">Un</h2><ul><li>x</li></ul>';
    expect(marquerAvant(html, PARAMS)).toBe(html);
  });
});

describe("marquerRecap", () => {
  const PARAMS = { titreDebut: "Vous avez terminé", titreEm: "si…" };

  it("transforme la section « Vous avez terminé si… » en résumé coché", () => {
    const h = marquerRecap(
      '<h2 id="vous-avez-termine-si">Vous avez terminé si…</h2><ul><li>P1</li><li>P2</li></ul>',
      PARAMS,
    );
    expect(h).toContain(
      '<section class="resume" aria-labelledby="vous-avez-termine-si" data-aeo="key-point">',
    );
    expect(h).toContain(
      '<h2 class="resume__titre" id="vous-avez-termine-si">Vous avez terminé <em>si…</em></h2>',
    );
    expect(h).toContain(
      '<ul class="checklist"><li><span>P1</span></li><li><span>P2</span></li></ul>',
    );
  });

  it("rend le HTML inchangé sans récapitulatif", () => {
    const html = '<h2 id="a">Un</h2><ul><li>x</li></ul>';
    expect(marquerRecap(html, PARAMS)).toBe(html);
  });
});

describe("extraireTempsEstime", () => {
  it("relève un temps total explicitement annoncé", () => {
    expect(extraireTempsEstime("<p>Temps total : 1 heure la première fois.</p>")).toBe("1 heure");
    expect(extraireTempsEstime("<p>Durée totale : ≈ 1 h</p>")).toBe("≈ 1 h");
    expect(extraireTempsEstime("<p>Au total, comptez 90 minutes.</p>")).toBe("90 minutes");
    expect(
      extraireTempsEstime(
        '<h2 id="d">Combien de temps prévoir ?</h2><p>Temps total : environ 2 heures.</p>',
      ),
    ).toBe("environ 2 heures");
  });

  it("rend null sans annonce explicite de temps total", () => {
    expect(extraireTempsEstime("<p>Environ 1 heure la première fois.</p>")).toBeNull();
    expect(extraireTempsEstime("<p>Les équipes perdent environ 2 heures par jour.</p>")).toBeNull();
    expect(extraireTempsEstime("<p>Il faut 5 min.</p>")).toBeNull();
    expect(
      extraireTempsEstime('<h2 id="etape-1">Étape 1 : Faire</h2><p>Temps total : 2 heures.</p>'),
    ).toBeNull();
    expect(extraireTempsEstime("")).toBeNull();
  });
});
