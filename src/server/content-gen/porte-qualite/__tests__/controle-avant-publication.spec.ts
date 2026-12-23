import { describe, expect, it } from "vitest";
import { evaluerPorte } from "../porte";
import { contenuValide, contexteValide, corpsValide, REPONSE_DIRECTE } from "./fixtures";
import type { ContenuPorte } from "../types";

/**
 * Liste de contrôle avant publication (audit § 6, lignes 1, 2, 5, 7) : titre, méta-description,
 * réponse directe sans balise, résidus Markdown. Portée par B11 (« Complétude de la page »).
 * Premier test = la preuve qu'un article conforme PASSE.
 */
function b11(surcharge: Partial<ContenuPorte>) {
  const v = evaluerPorte(contenuValide(surcharge), contexteValide());
  return v.criteres.find((c) => c.id === "B11")!;
}

/** C46 : une cause LÉGÈRE ne bloque plus ; elle est notée dans les preuves de B11. */
function leger(r: { statut: string; preuves: readonly string[] }, motif: RegExp, libelle = "") {
  expect(r.statut, libelle).not.toBe("echec");
  const notes = r.preuves.filter((p) => p.startsWith("À améliorer (non bloquant) : "));
  expect(
    notes.some((p) => motif.test(p)),
    `${libelle} ${notes.join(" | ")}`,
  ).toBe(true);
}

const META_OK =
  "Les premières étapes concrètes pour un dirigeant de PME qui veut démarrer avec l'IA : choisir une tâche, mesurer le gain, puis étendre.";

describe("liste de contrôle avant publication (B11)", () => {
  it("un article conforme passe : titre, méta, réponse directe, corps", () => {
    expect(META_OK.length).toBeGreaterThanOrEqual(120);
    expect(META_OK.length).toBeLessThanOrEqual(160);
    const r = b11({});
    expect(r.statut).toBe("ok");
    expect(r.raison).toBeNull();
  });

  it("H1 hors bornes larges ou metaTitle hors 38-45 ou à marque : noté, non bloquant (C46)", () => {
    leger(b11({ titre: "IA" }), /titre/i);
    leger(b11({ titre: "x".repeat(151) }), /titre/i);
    const mt = (metaTitle: string) => b11({ champsSupplementaires: { metaTitle } });
    leger(mt("Trop court"), /metaTitle/);
    leger(mt("x".repeat(50)), /metaTitle/);
    leger(mt("Démarrer avec Axion-IA.com en PME vite"), /marque/i);
  });

  it("H1 de 45 et 70 caractères, metaTitle de 38 et 45 : accepté", () => {
    expect(b11({ titre: "a".repeat(45) }).statut).toBe("ok");
    expect(b11({ titre: "a".repeat(70) }).statut).toBe("ok");
    expect(b11({ titre: "a".repeat(60) }).statut).toBe("ok");
    expect(b11({ champsSupplementaires: { metaTitle: "a".repeat(38) } }).statut).toBe("ok");
    expect(b11({ champsSupplementaires: { metaTitle: "a".repeat(45) } }).statut).toBe("ok");
  });

  it("H1 de 44 ou de 71 caractères : noté, non bloquant (C46)", () => {
    for (const n of [44, 71]) {
      leger(b11({ titre: "a".repeat(n) }), /\(H1\)/, String(n));
    }
  });

  it("H1 absent : bloquant", () => {
    const r = b11({ titre: "   " });
    expect(r.statut).toBe("echec");
    expect(r.raison).toMatch(/\(H1\) est absent/);
  });

  it("metaTitle de 37 ou de 46 caractères : noté ; vide ou absent : bloquant (C46)", () => {
    for (const n of [37, 46]) {
      leger(b11({ champsSupplementaires: { metaTitle: "a".repeat(n) } }), /metaTitle\) fait/);
    }
    for (const champsSupplementaires of [{}, { metaTitle: "   " }]) {
      const r = b11({ champsSupplementaires });
      expect(r.statut).toBe("echec");
      expect(r.raison).toMatch(/metaTitle à rédiger/);
    }
  });

  it("metaTitle terminé par un mot-outil ou des points de suspension : motif en français, noté", () => {
    leger(
      b11({ champsSupplementaires: { metaTitle: "Automatiser vos devis clients grâce pour" } }),
      /se termine sur « pour » : à reformuler/,
    );
    leger(
      b11({ champsSupplementaires: { metaTitle: "Automatiser vos devis clients et gagner…" } }),
      /points de suspension/,
    );
  });

  it("un type de la phase 8 (pain_point_solution) avec un metaTitle de 47 caractères est noté", () => {
    const r = b11({
      contentType: "pain_point_solution",
      champsSupplementaires: { metaTitle: "a".repeat(47) },
    });
    leger(r, /metaTitle\) fait 47/);
  });

  it("méta-description absente ou vide : refus ; trop courte ou trop longue : notée (C46)", () => {
    for (const metaDescription of [null, "", "   "]) {
      const r = b11({ metaDescription });
      expect(r.statut, String(metaDescription)).toBe("echec");
      expect(r.raison).toMatch(/méta-description est absente/i);
    }
    for (const metaDescription of ["Trop courte pour un snippet.", "m".repeat(161)]) {
      leger(b11({ metaDescription }), /méta-description fait/i, metaDescription);
    }
  });

  it("méta-description coupée en cours de phrase : notée, non bloquante (C46)", () => {
    const coupee = `${META_OK.slice(0, 120)} et puis on s'arrête au milieu d`;
    leger(b11({ metaDescription: coupee }), /coup/i);
    leger(b11({ metaDescription: `${META_OK.slice(0, 130)} et puis` }), /coup/i);
  });

  it("méta-description de 120 et de 160 caractères finie par un point : acceptée", () => {
    const fin = (n: number) =>
      `${"mot "
        .repeat(60)
        .slice(0, n - 1)
        .trimEnd()
        .padEnd(n - 1, "x")}.`;
    expect(b11({ metaDescription: fin(120) }).statut).toBe("ok");
    expect(b11({ metaDescription: fin(160) }).statut).toBe("ok");
  });

  it("réponse directe avec balise ou Markdown : refus", () => {
    expect(b11({ directAnswer: `<p>${REPONSE_DIRECTE}</p>` }).raison).toMatch(/réponse directe/i);
    expect(b11({ directAnswer: `**${REPONSE_DIRECTE}**` }).raison).toMatch(/réponse directe/i);
  });

  it("résidus Markdown dans le corps : refus ; texte et code ordinaires : acceptés", () => {
    expect(b11({ corpsHtml: `${corpsValide()}<p>## Un titre oublié</p>` }).raison).toMatch(
      /markdown/i,
    );
    expect(b11({ corpsHtml: `${corpsValide()}<p>Un mot **important** ici.</p>` }).raison).toMatch(
      /markdown/i,
    );
    expect(
      b11({
        corpsHtml: `${corpsValide()}<p>Calcul : 5 * 3 et a ** b ne sont pas du gras ; # n'est pas un titre.</p>`,
      }).statut,
    ).toBe("ok");
    expect(
      b11({ corpsHtml: `${corpsValide()}<pre><code>## commentaire **gras**</code></pre>` }).statut,
    ).toBe("ok");
  });

  it("un type non article est jugé sur ses titres, mais pas sur sa méta-description", () => {
    const r = b11({
      contentType: "faq_standalone",
      titre: "a".repeat(60),
      metaDescription: null,
    });
    expect(r.statut).toBe("ok");
    expect(r.raison ?? "").not.toMatch(/méta-description/i);
    leger(b11({ contentType: "faq_standalone", titre: "FAQ" }), /\(H1\)/);
  });

  it("un type hors des 21 (page ville) n'est soumis à aucun contrôle de titre ni de méta", () => {
    const r = b11({ contentType: "landing_ville", titre: "FAQ", metaDescription: null });
    expect(r.raison ?? "").not.toMatch(/titre|méta-description/i);
  });

  it("la mise à jour d'un article déjà publié n'est pas jugée sur son titre ni sa méta ancienne", () => {
    const r = b11({ miseAJour: true, titre: "IA en PME", metaDescription: null });
    expect(r.statut).toBe("ok");
  });
});
