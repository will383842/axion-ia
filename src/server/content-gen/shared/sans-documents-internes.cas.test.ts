import { describe, expect, it } from "vitest";
import { sansDocumentsInternes } from "./sans-documents-internes";

const M = "(source : Axion-IA — Livrables audit type)";
const G: string | null = null; // null = inchangé
const p = (x: string) => `Un point ${x}.`;
const R = "Un point.";
const ret = [
  M,
  "(source interne : Livrables audit type)",
  "(Axion-IA — Livrables audit type)",
  "(source : Axion-IA, Méthodologie implémentations 2026)",
  "(source : Axion-IA — Programme dirigeants IA v1.3)",
  "(Axion-IA, Module v1.1)",
  "(Source interne : Axion-IA — Catalogue formations 2026)",
  "(Axion-IA — Catalogue offres 2026)",
  "(source : Axion-IA — Note de cadrage 2025)",
  "(Axion-IA, Charte éditoriale v2.1)",
  "(Axion-IA — Plan interne 2026)",
  "(Axion-IA, Guide maison v2)",
  "(source : Axion-IA \u2010 Livrables audit type)",
  "(source : Axion\u2011IA \u2011 Livrables audit type)",
  "(source : Axion\u2010IA – Livrables audit type)",
  "(source\u00a0:\u00a0Axion-IA\u202f—\u00a0Livrables\u00a0audit\u00a0type)",
  "(source&nbsp;:&nbsp;Axion-IA&nbsp;&mdash;&nbsp;Livrables audit type)",
  "(source : Axion&#8209;IA &#8209; Livrables audit type)",
  "(source : Axion-IA — Livrables audit type 2026)",
  "(Axion-IA — Livrables audit type, 2026)",
  "(source : Axion-IA — Livrables audit type v2)",
  "(source : Axion-IA — Catalogue formations)",
  "(source : Axion-IA — Méthodologie d&#39;audit IA)",
  "(source : Axion-IA — Méthodologie d’audit IA 2026)",
  "(source : Axion-IA — Zones d'intervention)",
  "(source : Axion-IA — La Journée IA)",
  "(source : Axion-IA — Programme Un-à-un)",
  "(sources : Axion-IA — Catalogue formations 2026 ; Axion-IA — Livrables audit type)",
  "(source : Axion-IA.com — Livrables audit type 2026)",
  "(source : <em>Axion-IA — Livrables audit type 2026</em>)",
  "(source : *Axion-IA — Livrables audit type 2026*)",
  "(source : Axion-IA — Référent handicap désigné (RNQ indicateur 26))",
  "(source : Axion-IA,\nLivrables audit type 2026)",
  "(source : Axion-IA — Catalogue e\u0301tendu 2026)",
  "(source : Axion IA — Livrables audit type)",
];
const gar = [
  "(source : INSEE)",
  "(source : Insee, Enquête TIC 2025)",
  "(Livrables audit type)",
  "(source : Axion-IA)",
  "(source interne)",
  "(Axion-IA, notre équipe)",
  "(Axion-IA, Bilan)",
  "(Axion-IA, fondée en 2023)",
  "(Axion-IA — Fondée en 2023)",
  "(Axion-IA, Paris, depuis 2024)",
  "(Axion-IA, Étude menée auprès de 40 PME en 2025)",
  "(Axion-IA — 12 clients accompagnés en 2025)",
  "(Axion-IA, depuis 2024)",
  "(Axion-IA — une équipe en 2024)",
  "(Axion-IA, Un nom beaucoup trop long pour être un intitulé de document interne 2026)",
  "(Axion-IA — La Journée IA)",
  "(Axion-IA, Programme Un-à-un)",
  "(Axion-IA, programme lancé en 2025)",
  "(Axion-IA, Programme lancé en 2025)",
  "(Axion-IA, Offre lancée début 2026)",
  "(source : Livrables audit type)",
  "(la méthode Axion-IA)",
  "(source : Axion-IA — Livrables audit type 2026, INSEE)",
  "(source : Axion-IA — Livrables audit type et INSEE)",
  "(source : Axion-IA — Livrables audit type et l'INSEE)",
  "(source : Axion-IA — Livrables audit type et la CNIL)",
  "(sources : Axion-IA — Livrables audit type / INSEE)",
  "(sources : Axion-IA — Livrables audit type &amp; INSEE)",
  "(sources : Axion-IA — Livrables audit type + INSEE)",
  "(source : Axion-IA — Livrables audit type (données INSEE 2025))",
  "(source : Axion-IA — Bilan d'après INSEE 2025)",
  "(source : <em>Axion-IA — Livrables audit type</em> ; INSEE)",
  "(source : INSEE ; CNIL)",
  '(source : <a href="/x">Axion-IA — Livrables audit type</a>)',
  "(source : Axion-IA — https://axion-ia.com/tarifs)",
  "(Axion-IA — Conférence du 12 mars 2026)",
];
const c: Array<[string, string | null]> = [
  ...ret.map((x): [string, string | null] => [p(x), R]),
  ...gar.map((x): [string, string | null] => [p(x), G]),
  [`A ${M} , B.`, "A, B."],
  [`A ${M} B`, "A B"],
  [`A  ${M}.`, "A."],
  [`${M} Suite`, "Suite"],
  [`Fin ${M} : suite`, "Fin : suite"],
  [`Fin\u00a0${M}\u00a0: suite`, "Fin\u00a0: suite"],
  ["Avant (voir (Axion-IA, Bilan 2026)) après", "Avant (voir) après"],
  [`Texte ${M}\n\nSuite`, "Texte\n\nSuite"],
  [`- a ${M}\n- b`, "- a\n- b"],
  [`a\n${M} b`, "a\nb"],
  [`| a ${M} | b |`, "| a | b |"],
  [`<p><strong>Mot</strong> ${M} suite</p>`, "<p><strong>Mot</strong> suite</p>"],
  [`<p><a href="/x">lien</a> ${M} suite</p>`, '<p><a href="/x">lien</a> suite</p>'],
  [`<p>Mot ${M} <em>suite</em></p>`, "<p>Mot <em>suite</em></p>"],
  [`<p><em>Mot ${M}</em> suite</p>`, "<p><em>Mot</em> suite</p>"],
  [`<p>Mot <em>${M} suite</em></p>`, "<p>Mot <em>suite</em></p>"],
  [`<p>Mot <em>${M}</em>.</p>`, "<p>Mot.</p>"],
  [`<p>Mot <em>${M}</em> suite</p>`, "<p>Mot suite</p>"],
  [`<p><strong>Mot</strong>${M}suite</p>`, "<p><strong>Mot</strong> suite</p>"],
  [`<p>Un (source : Axion-IA — Guide des tarifs, 2026) b</p>`, "<p>Un b</p>"],
  [`<p>Mot&nbsp;${M} suite</p>`, "<p>Mot suite</p>"],
  [`<p>Fin. ${M}. Suite</p>`, "<p>Fin. Suite</p>"],
  [`<p>La charge baisse <em>${M}.</em> Le reste.</p>`, "<p>La charge baisse. Le reste.</p>"],
  [`<p>La charge baisse <em>${M}.</em></p>`, "<p>La charge baisse.</p>"],
  [`<p>La charge baisse <em>${M}</em>. Suite</p>`, "<p>La charge baisse. Suite</p>"],
  [`<p>Fin. <em>${M}.</em> Suite</p>`, "<p>Fin. Suite</p>"],
  [`<p><em>${M}.</em> Suite</p>`, "<p>Suite</p>"],
  [`Baisse de 12 %\n${M}. Suite`, "Baisse de 12 %. Suite"],
  [`Titre\n\n${M}. Suite`, "Titre\n\nSuite"],
  [`<p>Mot<br>${M}. Suite</p>`, "<p>Mot<br>Suite</p>"],
  ["<em>Mot (source : </em>Axion-IA — Livrables audit type<strong>) suite</strong>", G],
  [`<p>A.</p><p>${M}.</p><p>B.</p>`, "<p>A.</p><p>B.</p>"],
  [`<ul><li>a</li><li>${M}</li></ul>`, "<ul><li>a</li></ul>"],
  [`<p>Mot<br>${M} suite</p>`, "<p>Mot<br>suite</p>"],
  [`<p>a ${M} ${M}.</p>`, "<p>a.</p>"],
  [`<p>a ${M} puis ${M} b</p>`, "<p>a puis b</p>"],
  [`<td>12 % ${M}</td>`, "<td>12 %</td>"],
  [`Voir [doc](https://x.fr/a) ${M} ici`, "Voir [doc](https://x.fr/a) ici"],
  [`Voir [rapport ${M}](https://x.fr/a) ici.`, G],
  [`**Gras** ${M}, suite`, "**Gras**, suite"],
  ["Hausse (sources : INSEE ; Axion-IA — Livrables audit type 2026).", "Hausse (sources : INSEE)."],
  ["Hausse (sources : Axion-IA — Livrables audit type 2026 ; INSEE).", "Hausse (sources : INSEE)."],
  ["Hausse (source&nbsp;: INSEE&nbsp;; Axion-IA — Bilan 2026).", "Hausse (source&nbsp;: INSEE)."],
  [`<p><a href="/x" title="${M}">Voir ${M}</a> <img alt="${M}"></p>`, G],
  ["Source : Axion-IA — Livrables audit type 2026.", G],
  ["a < b (Axion-IA, Bilan 2026) et c", "a < b et c"],
  ["1) oui (Axion-IA, Bilan 2026)", "1) oui"],
  ["ouverte ( et " + M + " fin", "ouverte ( et fin"],
  [`« Mot ${M} »`, "« Mot »"],
  [`<p>Un mot ${M}…</p>`, "<p>Un mot…</p>"],
  [`Note ${M} .NET`, "Note .NET"],
  ["", ""],
];

describe("sansDocumentsInternes : table de cas (G = inchangé)", () => {
  it.each(c)("%j", (entree, attendu) => {
    const sortie = sansDocumentsInternes(entree);
    expect(sortie).toBe(attendu ?? entree);
    expect(sansDocumentsInternes(sortie)).toBe(sortie);
  });

  it.each([" ", "(", "<a ", "[", "[a](", "<em>", "&nbsp;"])(
    "reste rapide sur une longue suite de « %s »",
    (motif) => {
      const bloc = motif.repeat(Math.ceil(100_000 / motif.length));
      const debut = performance.now();
      sansDocumentsInternes(`Axion-IA ${bloc}${M}${bloc}`);
      // Linéaire mesuré : ~0,3 s pour 200 000 caractères hors couverture. Le seuil laisse de la
      // marge au runner partagé instrumenté (2,6 s relevé en CI) et attrape une dérive quadratique.
      expect(performance.now() - debut).toBeLessThan(10_000);
    },
  );
});
