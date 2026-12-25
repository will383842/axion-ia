/**
 * CI rapide, PR 1 (2026-11-27) — le coupe-circuit ne peut que rendre un contexte
 * non vert PLUS TÔT ; il ne peut jamais en rendre un vert.
 *
 * Gate A rouge sur une PR prête ⇒ `gh run cancel` : couverture et Gate B
 * s'arrêtent, mais leurs verdicts (`always()`) tournent et rougissent.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const yaml = readFileSync(path.join(process.cwd(), ".github", "workflows", "ci.yml"), "utf8");

function job(id: string): string {
  const debut = yaml.search(new RegExp(`^ {2}${id}:\\s*$`, "m"));
  expect(debut, `job « ${id} » introuvable dans ci.yml`).toBeGreaterThanOrEqual(0);
  const reste = yaml.slice(debut + 1);
  const fin = reste.search(/^ {2}[a-z0-9-]+:\s*$/m);
  return fin === -1 ? reste : reste.slice(0, fin);
}

const COUPE = job("coupe-circuit");
// Porte 0 (2026-12-13) : un coupe-circuit de plus, pour le job de contrôle rapide de la forme.
const COUPES_0 = ["coupe-circuit-0-forme"];
const PORTES_0 = { "coupe-circuit-0-forme": "gate-0" };
const EXIGES = [
  "Gate A · per-commit",
  "Gate A · couverture",
  "Gate B · per-PR",
  "Gate D · Prisma migrate deploy (DB fresh)",
];

describe("coupe-circuit", () => {
  it("dépend de gate-a et ne s'exécute que sur un échec", () => {
    expect(COUPE).toMatch(/^ {4}needs: gate-a\s*$/m);
    expect(COUPE).toMatch(/^ {4}if: >-\s*\n\s+failure\(\)/m);
  });

  it("ne couvre ni schedule ni le brouillon, mais couvre merge_group", () => {
    expect(COUPE).not.toContain("schedule");
    expect(COUPE).toContain("github.event.pull_request.draft == false");
    expect(COUPE).toContain("github.event_name == 'merge_group'");
  });

  it("n'exécute aucune autre commande que `gh run cancel`", () => {
    const commandes = [...COUPE.matchAll(/^\s+run:\s*(.+)$/gm)].map((m) => m[1]);
    expect(commandes).toHaveLength(1);
    expect(commandes[0]).toMatch(/^gh run cancel /);
    expect(COUPE).not.toMatch(/uses:/);
  });

  it("`actions: write` n'apparaît que sur les coupe-circuits et sur le job `brouillon-differe`", () => {
    expect(COUPE).toMatch(/permissions:\s*\n\s+actions: write/);
    for (const id of COUPES_0) {
      expect(job(id), id).toMatch(/permissions:\s*\n\s+actions: write/);
    }
    // Liste blanche (CI-LOT1, 2026-12-20) : `brouillon-differe` annule le run d'une PR en brouillon.
    expect(job("brouillon-differe")).toMatch(/permissions:\s*\n\s+actions: write/);
    expect([...yaml.matchAll(/actions:\s*write/g)]).toHaveLength(1 + COUPES_0.length + 1);
  });

  it("son nom n'est pas un des contextes exigés", () => {
    for (const bloc of [COUPE, ...COUPES_0.map(job), job("gate-0")]) {
      const nom = /^ {4}name: (.+)$/m.exec(bloc)?.[1]?.trim();
      expect(nom).toBeTruthy();
      expect(EXIGES).not.toContain(nom);
    }
  });

  it("porte 0 : chaque coupe-circuit n'agit que sur un vrai rouge de forme (sortie `rouge`), PR prête, sans autre commande", () => {
    for (const id of COUPES_0) {
      const bloc = job(id);
      const porte = PORTES_0[id as keyof typeof PORTES_0];
      expect(bloc, id).toMatch(new RegExp(`^ {4}needs: ${porte}\\s*$`, "m"));
      expect(bloc, id).toMatch(
        /^ {4}if: >-\s*\n\s+failure\(\) && needs\.gate-0\.outputs\.rouge == 'true' && github\.event_name == 'pull_request'/m,
      );
      expect(bloc, id).toContain("github.event.pull_request.draft == false");
      expect(/^ {4}if: >-\s*\n(.+\n)/m.exec(bloc)?.[1] ?? "", id).not.toContain("schedule");
      expect(bloc, id).not.toMatch(/uses:/);
      const commandes = [...bloc.matchAll(/^\s+run:\s*(.+)$/gm)].map((m) => m[1]);
      expect(commandes, id).toHaveLength(1);
      expect(commandes[0], id).toMatch(/^gh run cancel /);
    }
  });

  it("porte 0 : aucun job lourd n'attend gate-0 (une PR verte ne perd aucune minute)", () => {
    for (const lourd of [
      "gate-a",
      "gate-a-couverture-morceau",
      "gate-a-couverture",
      "gate-b-build",
      "gate-b",
      "gate-b-verdict",
      "gate-d-migration",
    ]) {
      expect(job(lourd), lourd).not.toMatch(/gate-0/);
    }
    expect(yaml).not.toMatch(/needs:\s*\n(\s+- .+\n)*\s+- coupe-circuit-0/);
  });

  it("porte 0 : ne tourne que sur une PR prête (jamais sur push, schedule, brouillon)", () => {
    for (const id of ["gate-0"]) {
      expect(job(id), id).toMatch(
        /^ {4}if: >-\s*\n\s+github\.event_name == 'pull_request' && github\.event\.pull_request\.draft == false/m,
      );
      expect(job(id), id).not.toMatch(/needs:/);
    }
  });

  it("aucun autre job ne le cite dans `needs`", () => {
    const refs = [...yaml.matchAll(/^\s+needs:.*$/gm)].filter((m) =>
      m[0].includes("coupe-circuit"),
    );
    expect(refs).toHaveLength(0);
    expect(yaml).not.toMatch(/needs:\s*\n(\s+- .+\n)*\s+- coupe-circuit/);
  });

  it("les deux verdicts gardent `!cancelled()` (dans `${{ }}`) et rougissent sur tout résultat ≠ success", () => {
    for (const id of ["gate-a-couverture", "gate-b-verdict"]) {
      const bloc = job(id);
      expect(bloc, id).toMatch(/if: (>-\s*\n\s+)?\$\{\{ !cancelled\(\) && /);
      expect(bloc, id).toMatch(/!= "success"/);
    }
  });

  it("les gardes disque et apt de ci.yml restent en place", () => {
    // Seuil de 40 Go : au-dessus, le nettoyage est sauté mais le marqueur est posé.
    expect(yaml).toMatch(/\[ "\$libre" -ge 40 \]/);
    expect(yaml).toContain("touch /tmp/liberation-disque.fini; exit 0");
    // Poppler / zbar : la ligne finale vérifie que les binaires sont bien installés.
    expect(yaml).toContain("command -v pdftoppm && command -v zbarimg");
    expect(yaml).toMatch(/^\s+command -v pdftotext$/m);
  });
});

describe("porte 0 : la sortie `rouge` ne voit que Prettier et ESLint", () => {
  it("gate-0 expose `rouge` depuis les étapes prettier et eslint, et rien d'autre", () => {
    const g = job("gate-0");
    expect(g).toMatch(
      /^ {6}rouge: \$\{\{ steps\.prettier\.outcome == 'failure' \|\| steps\.eslint\.outcome == 'failure' \}\}\s*$/m,
    );
    expect(g).toMatch(/^ {8}id: prettier\s*$/m);
    expect(g).toMatch(/^ {8}id: eslint\s*$/m);
    expect(g).not.toContain("continue-on-error");
  });
});
