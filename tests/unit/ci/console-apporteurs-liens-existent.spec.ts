/**
 * GARDE-FOU — chaque lien de la console des apporteurs mène à une page qui existe (lot 10).
 *
 * Avant la refonte, sept pages n'étaient atteintes par aucun lien et un parcours entier (« Changer
 * le compte bancaire ») renvoyait vers une page que la fiche ne liait pas. Ici on lit les SOURCES :
 * tout texte littéral qui construit une adresse sous `…/apporteurs/…` doit correspondre à un
 * `page.tsx` ou un `route.ts` du répertoire des routes.
 *
 * Sont lus, dans `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/**` et
 * `src/components/admin/apporteurs/**` (hors tests) :
 *   - les textes qui contiennent `…/apporteurs/…` après un préfixe (`/fr/${adminPrefix}`, `${base}`) ;
 *   - les textes qui commencent par `${base}`, quand le fichier définit `const base = `…/apporteurs…``.
 *
 * Règles de correspondance :
 *   - un segment écrit en toutes lettres doit être un répertoire de ce nom (« commisions » est
 *     refusé : il ne tombe PAS silencieusement sur la fiche `[id]`) ;
 *   - un segment qui contient `${…}` doit tomber sur un répertoire dynamique `[…]` ;
 *   - la chaîne de requête (`?…`) et l'ancre (`#…`) sont ignorées.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const ROUTES = "src/app/[locale]/(admin)/[adminPrefix]/apporteurs";
const DOSSIERS = [ROUTES, "src/components/admin/apporteurs"];

interface Noeud {
  enfants: Map<string, Noeud>;
  dynamique: Noeud | null;
  terminal: boolean;
}
const noeud = (): Noeud => ({ enfants: new Map(), dynamique: null, terminal: false });

/** L'arbre des routes (`page.tsx` et `route.ts`) sous `…/apporteurs`. */
export function arbreDesRoutes(racine: string): Noeud {
  const arbre = noeud();
  const parcourir = (dossier: string, n: Noeud): void => {
    for (const nom of readdirSync(dossier)) {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) {
        if (nom === "__tests__") continue;
        // `[[...x]]` (segment fourre-tout OPTIONNEL) : la page répond aussi sur le parent.
        if (/^\[\[\.\.\..+\]\]$/.test(nom)) {
          const sous = readdirSync(chemin);
          if (sous.includes("page.tsx") || sous.includes("route.ts")) n.terminal = true;
          continue;
        }
        const dyn = /^\[(.+)\]$/.exec(nom);
        const fils = dyn ? (n.dynamique ??= noeud()) : (n.enfants.get(nom) ?? noeud());
        if (!dyn) n.enfants.set(nom, fils);
        parcourir(chemin, fils);
      } else if (nom === "page.tsx" || nom === "route.ts") n.terminal = true;
    }
  };
  parcourir(racine, arbre);
  return arbre;
}

/** Vrai si `chemin` (sous `apporteurs`, sans requête ni ancre) correspond à une route. */
export function routeExiste(arbre: Noeud, chemin: string): boolean {
  const segments = chemin.split("/").filter(Boolean);
  let n: Noeud | null = arbre;
  for (const s of segments) {
    if (!n) return false;
    n = s.includes("${") ? n.dynamique : (n.enfants.get(s) ?? null);
  }
  return n !== null && n.terminal;
}

interface Lien {
  fichier: string;
  ligne: number;
  texte: string;
  chemin: string;
}

/** Les textes littéraux d'une ligne (entre ', " ou `). */
const LITTERAUX = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;

/** Les liens d'un fichier : leur chemin sous `apporteurs`. */
export function liensDe(fichier: string, source: string): Lien[] {
  const sortie: Lien[] = [];
  // `const base = `/fr/${adminPrefix}/apporteurs/…`` : ce que vaut `${base}` dans ce fichier.
  const defBase = /const base\s*=\s*`([^`]*\/apporteurs(?:\/[^`]*)?)`/.exec(source);
  const baseAvecRequete = defBase ? /[?]/.test(defBase[1] as string) : false;
  const baseSousApporteurs = defBase
    ? ((/\/apporteurs(\/[^`?#]*)?/.exec(defBase[1] as string)?.[1] ?? "") as string)
    : null;
  source.split("\n").forEach((l, i) => {
    const t = l.trimStart();
    if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
    for (const m of l.matchAll(LITTERAUX)) {
      const texte = m[2] as string;
      if (/^(@\/|\.\.?\/|node:)/.test(texte)) continue; // import
      let chemin: string | null = null;
      if (texte.startsWith("${base}") && baseSousApporteurs !== null) {
        // Si `base` porte déjà sa chaîne de requête (`…/export?du=…`), ce qui suit (`&format=csv`)
        // n'est que de la requête : le chemin reste celui de `base`.
        chemin = baseAvecRequete
          ? baseSousApporteurs
          : baseSousApporteurs + texte.slice("${base}".length);
      } else {
        const a = /^(?:\/fr\/\$\{adminPrefix\}|\$\{base\})\/apporteurs(\/[^?#]*)?(?:[?#].*)?$/.exec(
          texte,
        );
        if (a) chemin = a[1] ?? "";
      }
      if (chemin === null) continue;
      chemin = chemin.split(/[?#]/)[0] as string;
      sortie.push({ fichier, ligne: i + 1, texte, chemin });
    }
  });
  return sortie;
}

function sources(dossier: string): string[] {
  const sortie: string[] = [];
  const parcourir = (d: string): void => {
    for (const nom of readdirSync(d)) {
      if (nom === "__tests__") continue;
      const chemin = join(d, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) sortie.push(chemin);
    }
  };
  parcourir(join(RACINE, dossier));
  return sortie;
}

describe("console apporteurs : les liens mènent à une page qui existe", () => {
  const arbre = arbreDesRoutes(join(RACINE, ROUTES));

  it("l'arbre des routes est lu (un répertoire déplacé ne doit pas rendre le test vide)", () => {
    expect(existsSync(join(RACINE, ROUTES))).toBe(true);
    for (const c of ["", "entreprises", "commissions", "commissions/journal", "registre"])
      expect(routeExiste(arbre, c), `route attendue : /apporteurs/${c}`).toBe(true);
    expect(routeExiste(arbre, "${id}/contrat"), "la route du contrat").toBe(true);
  });

  it("témoin positif : un lien vers une page inexistante est refusé", () => {
    expect(routeExiste(arbre, "commisions")).toBe(false); // faute de frappe
    expect(routeExiste(arbre, "n-importe-quoi/${id}")).toBe(false);
    expect(routeExiste(arbre, "entreprises/${id}/inconnue")).toBe(false);
    // Un segment en clair ne tombe pas sur la fiche dynamique `[id]`.
    expect(routeExiste(arbre, "abc123")).toBe(false);
    expect(routeExiste(arbre, "commissions/")).toBe(true); // barre finale tolérée
  });

  it("l'extracteur lit les deux formes de lien et ignore les imports", () => {
    const src = [
      "const base = `/fr/${adminPrefix}/apporteurs`;",
      'import X from "@/components/admin/apporteurs/fiche/X";',
      "<Link href={`${base}/commissions?x=1`} />",
      "<a href={`/fr/${adminPrefix}/apporteurs/${id}/contrat?quel=signe`} />",
      "<a href={`${base}/${d.id}`} /> // `${base}/ignore`",
    ].join("\n");
    const liens = liensDe("x.tsx", src).map((l) => l.chemin);
    expect(liens).toContain("/commissions");
    expect(liens).toContain("/${id}/contrat");
    expect(liens).toContain("/${d.id}");
  });

  it("au moins quarante liens sont lus (le garde-fou ne tourne pas à vide)", () => {
    const n = DOSSIERS.flatMap(sources).flatMap((f) => liensDe(f, readFileSync(f, "utf8"))).length;
    expect(n).toBeGreaterThan(40);
  });

  it("chaque lien littéral sous /apporteurs mène à un page.tsx ou un route.ts", () => {
    const mauvais: string[] = [];
    for (const f of DOSSIERS.flatMap(sources))
      for (const l of liensDe(relative(RACINE, f), readFileSync(f, "utf8")))
        if (!routeExiste(arbre, l.chemin)) mauvais.push(`${l.fichier}:${l.ligne}  ${l.texte}`);
    expect(mauvais, `liens sans page :\n${mauvais.join("\n")}`).toEqual([]);
  });
});
