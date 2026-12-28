// @vitest-environment node
/**
 * Dans la console, un `<Link>` vers une route `/api/` lance la route TOUT SEUL : Next.js précharge les liens
 * visibles, et `download` n'y change rien. Un export écrivait ainsi une ligne au journal à chaque affichage
 * de la liste. Un téléchargement s'écrit `<a href download>`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIERS = ["src/app/[locale]/(admin)", "src/components/admin", "src/features"];
const MODULES_LINK = new Set(["next/link", "@/i18n/navigation"]);

function fichiersTsx(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiersTsx(chemin);
    return /\.tsx$/.test(e.name) && !/\.(spec|test)\.tsx$/.test(e.name) ? [chemin] : [];
  });
}

/** Lignes des `<Link>` fautifs : adresse en `/api/` (écrite sur place ou par une constante du fichier), ou `download`. */
export function linksFautifs(source: string): number[] {
  const sf = ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const noms = new Set<string>();
  const constantes = new Map<string, ts.Expression>();
  const relever = (n: ts.Node): void => {
    if (
      ts.isImportDeclaration(n) &&
      ts.isStringLiteral(n.moduleSpecifier) &&
      MODULES_LINK.has(n.moduleSpecifier.text)
    ) {
      if (n.moduleSpecifier.text === "next/link" && n.importClause?.name)
        noms.add(n.importClause.name.text);
      const liaisons = n.importClause?.namedBindings;
      if (liaisons && ts.isNamedImports(liaisons))
        for (const e of liaisons.elements)
          if ((e.propertyName ?? e.name).text === "Link") noms.add(e.name.text);
    }
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer)
      constantes.set(n.name.text, n.initializer);
    ts.forEachChild(n, relever);
  };
  relever(sf);

  const viseApi = (n: ts.Node, vus: ReadonlySet<string> = new Set()): boolean => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n)) return n.text.startsWith("/api/");
    if (ts.isIdentifier(n)) {
      const valeur = constantes.get(n.text);
      return !!valeur && !vus.has(n.text) && viseApi(valeur, new Set([...vus, n.text]));
    }
    return ts.forEachChild(n, (e) => viseApi(e, vus) || undefined) ?? false;
  };

  const lignes: number[] = [];
  const visiter = (n: ts.Node): void => {
    if (
      (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) &&
      noms.has(n.tagName.getText(sf))
    ) {
      const fautif = n.attributes.properties.some((a) => {
        if (!ts.isJsxAttribute(a)) return false;
        const nom = a.name.getText(sf);
        return nom === "download" || (nom === "href" && !!a.initializer && viseApi(a.initializer));
      });
      if (fautif) lignes.push(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1);
    }
    ts.forEachChild(n, visiter);
  };
  visiter(sf);
  return lignes;
}

describe("console : aucun <Link> vers une route /api/", () => {
  it("le détecteur voit l'adresse directe, la constante, l'import renommé et `download`", () => {
    const avec = (jsx: string, imp = 'import Link from "next/link";') =>
      linksFautifs(`${imp}\nconst u = \`/api/x?\${q}\`;\nexport const A = () => ${jsx};`);
    expect(avec('<Link href="/api/x">a</Link>')).toEqual([3]);
    expect(avec("<Link href={`/api/x?${q}`}>a</Link>")).toEqual([3]);
    expect(avec("<Link href={u}>a</Link>")).toEqual([3]);
    expect(avec("<Link href={ok ? u : v} />")).toEqual([3]);
    expect(avec("<Lien href={u} />", 'import { Link as Lien } from "@/i18n/navigation";')).toEqual([
      3,
    ]);
    expect(avec('<Link href="/fr/x" download />')).toEqual([3]);
    expect(avec("<a href={u} download>a</a>")).toEqual([]);
    expect(avec('<Link href="/fr/x">a</Link>')).toEqual([]);
  });

  it("aucun fichier de la console n'en contient", () => {
    const fichiers = DOSSIERS.flatMap((d) => fichiersTsx(join(RACINE, d)));
    expect(fichiers.length).toBeGreaterThan(200);
    const fautes = fichiers.flatMap((f) =>
      linksFautifs(readFileSync(f, "utf8")).map(
        (l) => `${relative(RACINE, f).replace(/\\/g, "/")}:${l}`,
      ),
    );
    expect(fautes, "écrire <a href download>").toEqual([]);
  }, 60_000);
});
