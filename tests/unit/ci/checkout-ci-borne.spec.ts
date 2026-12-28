/**
 * `actions/checkout` peut rester figé sans rien écrire (run 52174495632 : `Gate B · build`, 20 min,
 * jusqu'au délai du job). Même remède que dans `deploy-coolify.yml` : première tentative bornée avec
 * `continue-on-error`, reprise dans le même job, puis contrôle du commit récupéré.
 */
import { describe, expect, it } from "vitest";

import { lireBrut } from "./_lire-workflow";
import { jobsDe } from "./_workflow-jobs";

const JOBS = jobsDe(lireBrut("ci.yml"));

const job = (nom: string) =>
  (JOBS.get(nom) ?? "")
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");
const etapes = (nom: string) =>
  job(nom)
    .split(/\n(?= {6}- )/)
    .slice(1)
    .map((e) => e.trimEnd());
const champ = (etape: string, cle: string) =>
  new RegExp(`^(?: {6}- | {8})${cle}: (.*)$`, "m").exec(etape)?.[1];
const options = (etape: string) => /\n {8}with:((?:\n {10}.*)*)/.exec(etape)?.[1]?.trim() ?? "";
const delaiDuJob = (nom: string) => Number(/^ {4}timeout-minutes: (\d+)/m.exec(job(nom))?.[1]);

/** Somme des bornes d'étapes, pour la tranche la plus chargée (étapes propres à une tranche). */
const pireSomme = (nom: string) =>
  Math.max(
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((tranche) =>
      etapes(nom).reduce((total, e) => {
        const seule = /matrix\.tranche == (\d+)/.exec(champ(e, "if") ?? "")?.[1];
        if (seule && Number(seule) !== tranche) return total;
        // La reprise ne coûte que si la première tentative a échoué : les deux comptent au pire.
        return total + Number(champ(e, "timeout-minutes") ?? 0);
      }, 0),
    ),
  );

describe.each([
  // `gate-a` : historique complet exigé (gitleaks compare `commit^..HEAD`).
  { nom: "gate-a", paires: 1, complet: true },
  { nom: "gate-b-build", paires: 1, complet: false },
  { nom: "gate-b", paires: 1, complet: false },
  { nom: "gate-d-migration", paires: 1, complet: false },
])("récupération du code bornée, job $nom", ({ nom, paires, complet }) => {
  const liste = etapes(nom);
  const rangs = liste.flatMap((e, i) => (e.includes("actions/checkout@") ? [i] : []));

  it("chaque récupération a sa reprise, juste après", () => {
    expect(rangs).toHaveLength(paires * 2);
    for (let p = 0; p < paires; p++) expect(rangs[2 * p + 1]).toBe(rangs[2 * p]! + 1);
  });

  it("pas de `continue-on-error` au niveau du job", () => {
    expect(job(nom)).not.toMatch(/^ {4}continue-on-error:/m);
  });

  it.each(Array.from({ length: paires }, (_, p) => p))(
    "paire %i : bornes, condition, mêmes options, contrôle du commit",
    (p) => {
      const essai = liste[rangs[2 * p]!]!;
      const reprise = liste[rangs[2 * p + 1]!]!;
      const controle = liste[rangs[2 * p + 1]! + 1]!;
      expect(/fetch-depth: 0\b/.test(essai)).toBe(complet);
      const id = champ(essai, "id");
      const condition = champ(essai, "if");

      expect(id).toBeTruthy();
      expect(liste.filter((e) => champ(e, "id") === id)).toHaveLength(1);
      expect(champ(essai, "timeout-minutes")).toBe(complet ? "4" : "3");
      expect(champ(essai, "continue-on-error")).toBe("true");

      const apresEchec = `steps.${id}.outcome != 'success'`;
      expect(champ(reprise, "if")).toBe(condition ? `${condition} && ${apresEchec}` : apresEchec);
      expect(champ(reprise, "timeout-minutes")).toBe(complet ? "6" : "5");
      expect(reprise).not.toContain("continue-on-error");

      expect(champ(reprise, "uses")).toBe(champ(essai, "uses"));
      expect(options(reprise)).toBe(options(essai));
      // Sans `ref:`, la récupération rend `GITHUB_SHA` (commit de réunion sur une PR).
      expect(champ(reprise, "with")).toBe(champ(essai, "with"));
      // Y compris `with: { ref: main }` écrit sur une ligne.
      for (const e of [essai, reprise]) expect(e).not.toMatch(/\bref["']?\s*:/);

      // La ligne ENTIÈRE, sortie en erreur comprise : sans `exit 1`, le contrôle ne contrôle rien.
      expect(controle.split("\n").slice(1)).toEqual([
        "        run: |",
        `          test "$(git rev-parse HEAD)" = "\${GITHUB_SHA}" || { echo "::error::Le code récupéré n'est pas le commit du run."; exit 1; }`,
      ]);
      expect(champ(controle, "if")).toBe(condition);
      expect(controle).not.toContain("continue-on-error");
    },
  );

  it("la somme des bornes tient dans le délai du job", () => {
    expect(pireSomme(nom)).toBeLessThanOrEqual(delaiDuJob(nom));
  });
});

describe("job gate-b : place pour la mise en place, sans borne propre", () => {
  it("la somme des bornes laisse au moins 5 min dans le délai du job", () => {
    expect(pireSomme("gate-b") + 5).toBeLessThanOrEqual(delaiDuJob("gate-b"));
  });
});

// Hors de ce remède : des gardes existantes y interdisent `continue-on-error`
// (`la-suite-vitest-tourne-une-fois.spec.ts`, `tests-cibles-en-parts.spec.ts`).
describe("jobs de la suite Vitest, pas encore bornés", () => {
  it.todo("gate-a-couverture-morceau");
  it.todo("gate-a-couverture");
  it.todo("tests-cibles");
});
