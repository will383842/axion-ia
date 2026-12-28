// @vitest-environment node
/**
 * Un `<Link>` vers un `route.ts` lance la route TOUT SEUL : Next.js précharge les liens visibles, et `download`
 * n'y change rien. Un export écrivait ainsi une ligne au journal à chaque affichage de la liste, et l'ouverture
 * d'une fiche un faux accès au CV. Un téléchargement s'écrit `<a href download>`.
 *
 * L'adresse du lien est reconstituée (constantes du fichier, gabarits, `adminPath`, fonctions locales), puis
 * comparée aux adresses réelles de `src/app`, comme Next.js : un segment écrit en dur passe avant un segment
 * variable. Ce que le fichier ne dit pas (propriété reçue, fonction importée) reste INCONNU et n'accuse personne.
 * Limite : un composant qui rend lui-même un `<Link>` (`AdminButton href`) n'est pas suivi.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIERS = ["src/app", "src/components", "src/features"];
/** Console : le lien est refusé même avec `prefetch={false}`, le clic lançant la route deux fois. */
const CONSOLE = /^src\/(?:app\/\[locale\]\/\(admin\)|components\/admin|features)\//;
const MODULES_LINK = new Set(["next/link", "@/i18n/navigation"]);

function fichiers(dossier: string, garde: RegExp): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(chemin, garde);
    return garde.test(e.name) && !/\.(spec|test)\.tsx?$/.test(e.name) ? [chemin] : [];
  });
}

// ─── Adresses réelles du site ─────────────────────────────────────────────────

interface Adresse {
  readonly segments: ReadonlyArray<string>;
  readonly route: boolean;
}
/** `src/app/[locale]/(admin)/x/route.ts` → `[locale]`, `x`. Les groupes `(…)` ne sont pas dans l'adresse. */
const adresse = (chemin: string): Adresse => {
  const morceaux = chemin.split("/");
  return {
    route: /^route\.tsx?$/.test(morceaux.pop()!),
    segments: morceaux.filter((s) => !/^\(.*\)$/.test(s)),
  };
};
const ADRESSES: ReadonlyArray<Adresse> = fichiers(
  join(RACINE, "src/app"),
  /^(?:route\.tsx?|page\.tsx)$/,
).map((f) => adresse(relative(join(RACINE, "src/app"), f).split(sep).join("/")));

/** Partie d'adresse inconnue. */
const X = "\u0000";
/** Rang d'un segment réel pour un segment du lien : 2 écrit en dur, 1 variable, 0 aucun. */
function rang(reel: string, lien: string): 0 | 1 | 2 {
  if (/^\[.*\]$/.test(reel)) return 1;
  if (!lien.includes(X)) return reel === lien ? 2 : 0;
  // « export${suite} » : la suite inconnue peut être vide. Un segment tout inconnu ne désigne jamais un nom en dur.
  const connus = lien.split(X).filter(Boolean);
  if (connus.length === 0) return 0;
  const motif = lien.split(X).map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${motif.join(".*")}$`).test(reel) ? 2 : 0;
}
function rangs(a: Adresse, lien: string[], debutInconnu: boolean): number[] | null {
  let reels = [...a.segments];
  const reste = reels.findIndex((s) => /^\[{1,2}\.\.\./.test(s));
  if (debutInconnu) {
    if (reste >= 0 || reels.length < lien.length) return null;
    reels = reels.slice(reels.length - lien.length);
  } else if (reste >= 0) {
    const min = reels[reste]!.startsWith("[[") ? reste : reste + 1;
    if (lien.length < min) return null;
    reels = [...reels.slice(0, reste), ...lien.slice(reste).map(() => "[x]")];
  }
  if (reels.length !== lien.length) return null;
  const r = reels.map((s, i) => rang(s, lien[i]!));
  return r.includes(0) ? null : r;
}
/** Le lien mène-t-il à un `route.ts` ? `lien` : adresse avec ses parties inconnues. */
export function viseUneRoute(lien: string, adresses: ReadonlyArray<Adresse> = ADRESSES): boolean {
  const chemin = lien.replace(/^https:\/\/axion-ia\.com(?=\/)/, "").split(/[?#]/)[0]!;
  const debutInconnu = chemin.startsWith(X);
  if (!debutInconnu && !/^\/(?!\/)/.test(chemin)) return false;
  const segments = chemin.split("/").filter(Boolean);
  if (debutInconnu) segments.shift();
  if (segments.length === 0) return false;
  let meilleur: { r: number[]; route: boolean } | null = null;
  for (const a of adresses) {
    const r = rangs(a, segments, debutInconnu);
    // Début inconnu : il faut un nom en dur à la fin, sinon n'importe quelle adresse conviendrait.
    if (!r || (debutInconnu && r.at(-1) !== 2)) continue;
    const ecart = meilleur ? (r.map((v, i) => v - meilleur!.r[i]!).find((d) => d !== 0) ?? 0) : 1;
    // À égalité (début inconnu, deux adresses possibles), la page l'emporte : pas de faux positif.
    if (ecart > 0 || (ecart === 0 && !a.route)) meilleur = { r, route: a.route };
  }
  return meilleur?.route ?? false;
}

// ─── Lecture des liens ────────────────────────────────────────────────────────

const PLAFOND_VARIANTES = 64;
const croiser = (a: string[], b: string[]): string[] =>
  [...new Set(a.flatMap((x) => b.map((y) => x + y)))].slice(0, PLAFOND_VARIANTES);

/** Portée la plus proche qui déclare ce nom : deux fonctions d'un fichier ont souvent chacune leur `href`. */
function declaration(id: ts.Identifier): ts.Node | null {
  let trouvee: ts.Node | null = null;
  const chercher = (n: ts.Node, portee: ts.Node): void => {
    if (trouvee) return;
    if (
      (ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) &&
      ts.isIdentifier(n.name) &&
      n.name.text === id.text
    ) {
      trouvee = n;
      return;
    }
    if (ts.isFunctionDeclaration(n) && n.name?.text === id.text) {
      trouvee = n;
      return;
    }
    if (n !== portee && (ts.isBlock(n) || ts.isFunctionLike(n))) return;
    ts.forEachChild(n, (e) => chercher(e, portee));
  };
  for (let p: ts.Node | undefined = id.parent; p && !trouvee; p = p.parent)
    if (ts.isBlock(p) || ts.isSourceFile(p) || ts.isFunctionLike(p)) chercher(p, p);
  return trouvee;
}

function retours(f: ts.SignatureDeclaration | ts.Expression): ts.Expression[] {
  const corps = (f as ts.FunctionLikeDeclaration).body;
  if (!corps) return [];
  if (!ts.isBlock(corps)) return [corps as ts.Expression];
  const out: ts.Expression[] = [];
  const visiter = (n: ts.Node): void => {
    if (ts.isReturnStatement(n) && n.expression) out.push(n.expression);
    else if (!ts.isFunctionLike(n)) ts.forEachChild(n, visiter);
  };
  visiter(corps);
  return out;
}

/** Toutes les adresses possibles d'une expression, ses parties inconnues marquées. */
function adressesDe(n: ts.Node, vus: ReadonlySet<ts.Node> = new Set()): string[] {
  const suite = (e: ts.Node): string[] => adressesDe(e, vus);
  if (ts.isStringLiteralLike(n)) return [n.text];
  if (ts.isTemplateExpression(n))
    return n.templateSpans.reduce(
      (acc, s) => croiser(croiser(acc, suite(s.expression)), [s.literal.text]),
      [n.head.text],
    );
  if (ts.isJsxExpression(n)) return n.expression ? suite(n.expression) : [X];
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n))
    return suite(n.expression);
  if (ts.isConditionalExpression(n)) return [...suite(n.whenTrue), ...suite(n.whenFalse)];
  if (ts.isBinaryExpression(n)) {
    const op = n.operatorToken.kind;
    if (op === ts.SyntaxKind.PlusToken) return croiser(suite(n.left), suite(n.right));
    if (op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.BarBarToken)
      return [...suite(n.left), ...suite(n.right)];
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return suite(n.right);
  }
  if (ts.isObjectLiteralExpression(n)) {
    const p = n.properties.find((q) => q.name?.getText() === "pathname");
    return p && ts.isPropertyAssignment(p) ? suite(p.initializer) : [X];
  }
  if (ts.isIdentifier(n)) {
    const d = declaration(n);
    if (!d || vus.has(d) || !ts.isVariableDeclaration(d) || !d.initializer) return [X];
    // `let` : une valeur peut être ajoutée plus loin, la fin est inconnue.
    const fin = d.parent.flags & ts.NodeFlags.Const ? "" : X;
    return croiser(adressesDe(d.initializer, new Set([...vus, d])), [fin]);
  }
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
    if (n.expression.text === "adminPath") {
      const sous = n.arguments[1] ? suite(n.arguments[1]) : [""];
      return sous.map((s) => `/fr/${X}/${s.replace(/^\/+/, "")}`);
    }
    const d = declaration(n.expression);
    const f = d && ts.isVariableDeclaration(d) ? d.initializer : d;
    if (f && !vus.has(f) && ts.isFunctionLike(f)) {
      const lus = retours(f).flatMap((e) => adressesDe(e, new Set([...vus, f])));
      if (lus.length > 0) return lus;
    }
  }
  // Fonction importée : inconnue, mais une adresse qu'on lui passe est presque toujours celle qu'elle rend.
  if (ts.isCallExpression(n))
    return [X, ...n.arguments.flatMap(suite).filter((a) => a.startsWith("/"))];
  return [X];
}

/**
 * Lignes des `<Link>` fautifs : adresse servie par un `route.ts` (`/api/` compris), ou attribut `download`.
 * `sansPrechargementAdmis` (pages publiques) : `prefetch={false}` suffit, rien ne part à l'affichage.
 */
export function linksFautifs(
  source: string,
  adresses: ReadonlyArray<Adresse> = ADRESSES,
  sansPrechargementAdmis = false,
): number[] {
  const sf = ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  /** Nom local de `Link` → début d'adresse qu'il ajoute (celui de next-intl ajoute la langue). */
  const noms = new Map<string, string>();
  for (const n of sf.statements) {
    if (!ts.isImportDeclaration(n) || !ts.isStringLiteral(n.moduleSpecifier)) continue;
    const origine = n.moduleSpecifier.text;
    if (!MODULES_LINK.has(origine)) continue;
    const debut = origine === "next/link" ? "" : "/fr";
    if (origine === "next/link" && n.importClause?.name) noms.set(n.importClause.name.text, debut);
    const liaisons = n.importClause?.namedBindings;
    if (liaisons && ts.isNamedImports(liaisons))
      for (const e of liaisons.elements)
        if ((e.propertyName ?? e.name).text === "Link") noms.set(e.name.text, debut);
  }

  const lignes: number[] = [];
  const visiter = (n: ts.Node): void => {
    if (
      (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) &&
      noms.has(n.tagName.getText(sf))
    ) {
      const debut = noms.get(n.tagName.getText(sf))!;
      const sansPrechargement = n.attributes.properties.some(
        (a) => ts.isJsxAttribute(a) && a.getText(sf) === "prefetch={false}",
      );
      const admis = sansPrechargementAdmis && sansPrechargement;
      const fautif = n.attributes.properties.some((a) => {
        if (!ts.isJsxAttribute(a)) return false;
        const nom = a.name.getText(sf);
        if (nom === "download") return true;
        if (nom !== "href" || !a.initializer || admis) return false;
        return adressesDe(a.initializer).some(
          (l) =>
            l.startsWith("/api/") ||
            viseUneRoute(l, adresses) ||
            (debut !== "" && l.startsWith("/") && viseUneRoute(debut + l, adresses)),
        );
      });
      if (fautif) lignes.push(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1);
    }
    ts.forEachChild(n, visiter);
  };
  visiter(sf);
  return lignes;
}

describe("aucun <Link> vers une route qui répond par un fichier", () => {
  const avec = (jsx: string, imp = 'import Link from "next/link";', avant = "") =>
    linksFautifs(
      `${imp}\nconst u = \`/api/x?\${q}\`;\nexport const A = ({ p, id, qs }) => { ${avant} return ${jsx}; };`,
      [
        "[locale]/(admin)/[adminPrefix]/fiches/page.tsx",
        "[locale]/(admin)/[adminPrefix]/fiches/[id]/page.tsx",
        "[locale]/(admin)/[adminPrefix]/fiches/nouveau/page.tsx",
        "[locale]/(admin)/[adminPrefix]/fiches/[id]/cv/route.ts",
        "[locale]/(admin)/[adminPrefix]/fiches/export.csv/route.ts",
        "[locale]/blog/feed.xml/route.ts",
        "[locale]/blog/[slug]/page.tsx",
        "docs/[[...reste]]/route.ts",
      ].map(adresse),
    );

  it("voit une adresse en /api/, la constante, l'import renommé et `download`", () => {
    expect(avec('<Link href="/api/x">a</Link>')).toEqual([3]);
    expect(avec("<Link href={`/api/x?${q}`}>a</Link>")).toEqual([3]);
    expect(avec("<Link href={u}>a</Link>")).toEqual([3]);
    expect(avec("<Link href={ok ? u : v} />")).toEqual([3]);
    expect(avec("<Lien href={u} />", 'import { Link as Lien } from "@/i18n/navigation";')).toEqual([
      3,
    ]);
    expect(avec('<Link href="/fr/x" download />')).toEqual([3]);
    expect(avec("<Link href={importee(`/api/x/${id}`)} />")).toEqual([3]);
    expect(avec("<a href={u} download>a</a>")).toEqual([]);
    expect(avec('<Link href="/fr/x">a</Link>')).toEqual([]);
  });

  it("voit un `route.ts` hors de /api/ : segments variables, base en constante, suite de requête, `adminPath`", () => {
    const base = "const base = `/fr/${p}/fiches`;";
    const imp = 'import Link from "next/link";';
    expect(avec("<Link href={`/fr/${p}/fiches/${id}/cv`} />")).toEqual([3]);
    expect(avec("<Link href={`${base}/export.csv${qs ? `?${qs}` : ''}`} />", imp, base)).toEqual([
      3,
    ]);
    expect(avec("<Link href={`${base}/export.csv${qs}`} />", imp, base)).toEqual([3]);
    expect(avec("<Link href={`${p}/fiches/export.csv`} />")).toEqual([3]);
    expect(avec('<Link href={adminPath("fr", `fiches/${id}/cv`)} />')).toEqual([3]);
    expect(
      avec("<Link href={lien()} />", imp, `${base} const lien = () => base + "/export.csv";`),
    ).toEqual([3]);
    expect(avec('<Link href={{ pathname: "/fr/blog/feed.xml" }} />')).toEqual([3]);
    expect(avec('<Link href="/docs/a/b" />')).toEqual([3]);
    expect(
      avec('<Link href="/blog/feed.xml" />', 'import { Link } from "@/i18n/navigation";'),
    ).toEqual([3]);
  });

  it("n'accuse ni une page, ni une adresse inconnue, ni un lien extérieur, ni le même nom ailleurs", () => {
    const imp = 'import Link from "next/link";';
    for (const href of [
      "`/fr/${p}/fiches/${id}`",
      "`/fr/${p}/fiches/nouveau`",
      "`/fr/${p}/fiches${qs}`",
      "`${p}/${id}`",
      "id",
      "p.href",
      "`/fr/blog/${id}`",
      '"https://ailleurs.example/fr/blog/feed.xml"',
      '"#cv"',
    ])
      expect(avec(`<Link href={${href}} />`), href).toEqual([]);
    expect(
      avec(
        "<Link href={href} />",
        imp,
        'const autre = () => { const href = "/api/x"; return href; }; const href = "/fr/blog/a";',
      ),
    ).toEqual([]);
  });

  it("`prefetch={false}` suffit sur une page publique, pas dans la console", () => {
    const flux =
      'import Link from "next/link";\nconst A = () => <Link href="/fr/blog/feed.xml" prefetch={false} />;';
    expect(linksFautifs(flux, ADRESSES, true)).toEqual([]);
    expect(linksFautifs(flux)).toEqual([2]);
    expect(linksFautifs(flux.replace("{false}", "{true}"), ADRESSES, true)).toEqual([2]);
  });

  it("aucun fichier du site ni de la console n'en contient", () => {
    expect(ADRESSES.filter((a) => a.route).length).toBeGreaterThan(100);
    const lus = DOSSIERS.flatMap((d) => fichiers(join(RACINE, d), /\.tsx$/));
    expect(lus.length).toBeGreaterThan(200);
    const fautes = lus.flatMap((f) => {
      const source = readFileSync(f, "utf8");
      if (![...MODULES_LINK].some((m) => source.includes(`"${m}"`))) return [];
      const nom = relative(RACINE, f).split(sep).join("/");
      return linksFautifs(source, ADRESSES, !CONSOLE.test(nom)).map((l) => `${nom}:${l}`);
    });
    expect(fautes, "écrire <a href download>").toEqual([]);
  }, 60_000);
});
