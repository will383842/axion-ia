/**
 * Bornes des <title> et meta descriptions LITTÉRAUX passés à `build*Metadata(...)`
 * (audit 2026-12) : title > 65 caractères suffixe « · Axion-IA » compris (tronqué en
 * SERP), description < 120 (trop courte) ou terminée par « … » (déjà tronquée à la source).
 *
 * Cliquet global (comme `meta-description-longueur.spec.ts`) : le nombre d'écarts ne peut
 * que BAISSER. Le détail est affiché par le test « liste les écarts » (`META_LISTE=1`).
 */
import { describe, it, expect } from "vitest";
import ts from "typescript";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const APP = path.resolve(process.cwd(), "src", "app");
const SUFFIXE = " · Axion-IA";
export const TITRE_MAX = 65;
export const DESC_MIN = 120;

interface Ecart {
  readonly file: string;
  readonly line: number;
  readonly kind: "titre-long" | "desc-courte" | "desc-ellipse";
  readonly len: number;
  readonly extrait: string;
}

function fichiers(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir)) {
    const abs = path.join(dir, e);
    if (statSync(abs).isDirectory()) out.push(...fichiers(abs));
    else if (/(?:page\.tsx|layout\.tsx)$/.test(abs)) out.push(abs);
  }
  return out;
}

function litteral(n: ts.Node): string | null {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  return null;
}

/** Valeurs littérales atteignables (branches d'un ternaire `locale === "fr" ? … : …`). */
function valeurs(n: ts.Node, out: { node: ts.Node; text: string }[]): void {
  const t = litteral(n);
  if (t !== null) out.push({ node: n, text: t });
  else if (ts.isConditionalExpression(n)) {
    // Le locale EN est désactivé (301 → FR, cf. AGENTS.md) : on ne mesure que la branche FR.
    const c = n.condition.getText();
    const enSiVrai = /["']en["']|!\s*isFr|isEn/.test(c) && !/["']fr["']\s*\?/.test(c);
    const frSiVrai = !enSiVrai;
    if (frSiVrai) valeurs(n.whenTrue, out);
    else valeurs(n.whenFalse, out);
  } else if (ts.isParenthesizedExpression(n)) valeurs(n.expression, out);
}

function mesurer(abs: string): Ecart[] {
  const sf = ts.createSourceFile(
    abs,
    readFileSync(abs, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const rel = path.relative(process.cwd(), abs).replace(/\\/g, "/");
  const out: Ecart[] = [];
  const visiter = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      /^build\w*Metadata$/.test(node.expression.text)
    ) {
      for (const arg of node.arguments) {
        if (!ts.isObjectLiteralExpression(arg)) continue;
        for (const prop of arg.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const nom = prop.name.getText(sf).replace(/["']/g, "");
          if (nom !== "title" && nom !== "description") continue;
          const vs: { node: ts.Node; text: string }[] = [];
          valeurs(prop.initializer, vs);
          for (const { text } of vs) {
            const line = sf.getLineAndCharacterOfPosition(prop.getStart(sf)).line + 1;
            const extrait = text.slice(0, 70);
            if (nom === "title") {
              const total = text.includes("Axion-IA") ? text.length : text.length + SUFFIXE.length;
              if (total > TITRE_MAX)
                out.push({ file: rel, line, kind: "titre-long", len: total, extrait });
            } else {
              if (text.trimEnd().endsWith("…"))
                out.push({ file: rel, line, kind: "desc-ellipse", len: text.length, extrait });
              else if (text.length < DESC_MIN)
                out.push({ file: rel, line, kind: "desc-courte", len: text.length, extrait });
            }
          }
        }
      }
    }
    ts.forEachChild(node, visiter);
  };
  visiter(sf);
  return out;
}

/**
 * Pages utilitaires (noindex / confirmations / espace personnel) : leur description n'est jamais
 * montrée en SERP, la borne ne s'y applique pas.
 */
const UTILITAIRES =
  /\/(confirmation|desabonnement|preferences-cookies|mes-donnees|vivier-opposition|recherche|carrieres\/\[slug\]\/postuler|carrieres\/candidature-spontanee|accessibilite|centre-aide)\//;

const ECARTS: ReadonlyArray<Ecart> = fichiers(APP)
  .filter((f) => !UTILITAIRES.test(f.replace(/\\/g, "/")))
  .flatMap(mesurer);

/** Plafonds gravés (mesurés le 2026-12-02 après correction des pages cibles). Ne montent jamais. */
const PLAFOND = { "titre-long": 0, "desc-courte": 0, "desc-ellipse": 0 } as const;

describe("Titres et descriptions : bornes", () => {
  it("liste les écarts (META_LISTE=1 pour le détail)", () => {
    if (process.env["META_LISTE"]) {
      for (const e of ECARTS)
        console.warn(`${e.kind}\t${e.len}\t${e.file}:${e.line}\t${e.extrait}`);
    }
    expect(ECARTS.length).toBeGreaterThanOrEqual(0);
  });

  for (const kind of ["titre-long", "desc-courte", "desc-ellipse"] as const) {
    it(`écarts « ${kind} » ≤ plafond ${PLAFOND[kind]}`, () => {
      const liste = ECARTS.filter((e) => e.kind === kind);
      expect(
        liste.map((e) => `${e.file}:${e.line} (${e.len}) « ${e.extrait} »`),
        `Corrige ces métadonnées (titre ≤ ${TITRE_MAX} suffixe compris, description ≥ ${DESC_MIN} sans « … » final).`,
      ).toHaveLength(PLAFOND[kind]);
    });
  }
});
