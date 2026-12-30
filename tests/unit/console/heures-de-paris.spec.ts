/**
 * Toute date AFFICHÉE par la console porte son fuseau.
 *
 * Le serveur tourne en UTC : sans `timeZone`, une même alerte se lisait « créée à 14:49 »
 * sur une ligne et « fermée à 15:49 » sur une autre. Cette garde lit les sources de la
 * console et refuse tout formatage de date sans fuseau.
 *
 * Utiliser de préférence `@/lib/format-date-fr`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "../../..");

/** Dossiers et fichiers dont les textes s'affichent sur un écran de la console. */
const CIBLES = [
  "src/app/[locale]/(admin)",
  "src/components/admin",
  "src/features",
  "src/server/backups",
  "src/server/qualiopi/alertes",
  "src/server/qualiopi/parcours/etat-echeance.ts",
  "src/server/qualiopi/vente/checklist.ts",
  "src/server/qualiopi/appreciations/rattachements.ts",
  "src/server/qualiopi/remuneration/pilotage-formateurs.ts",
  "src/server/qualiopi/trainers/double-emploi.ts",
  "src/server/qualiopi/trainers/message-apres-delai.ts",
  "src/server/actions/admin-recherche.ts",
  "src/server/actions/qualiopi/documents.ts",
  "src/server/actions/qualiopi/facturation-hub.ts",
  "src/server/actions/qualiopi/financements.ts",
  "src/server/actions/qualiopi/trainer-remuneration.ts",
  // À ajouter : "src/server/email/health.ts" (une date), une fois sa réécriture en cours fusionnée.
];
/** Sous `src/features`, seuls les modules de la console sont lus. */
const FEATURES_CONSOLE = /^src\/features\/(admin-|dossier-client\/fiche\/)/;

function fichiers(chemin: string): string[] {
  if (!statSync(chemin).isDirectory()) return [chemin];
  return readdirSync(chemin).flatMap((n) => fichiers(join(chemin, n)));
}

const CLES_DE_DATE = /\b(dateStyle|timeStyle|weekday|day|month|year|hour|minute|second)\s*:/;
const NOM_DE_DATE = /(date|At|Le|Iso)$|^(d|jour|echeance)$|^new Date\(/;

/** Les affichages de date sans fuseau d'une source : « ligne : extrait ». */
export function sansFuseau(nom: string, source: string): string[] {
  const sf = ts.createSourceFile(nom, source, ts.ScriptTarget.Latest, true);
  const fautes: string[] = [];
  const noter = (n: ts.Node): void => {
    const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
    fautes.push(`${line + 1} : ${n.getText(sf).replace(/\s+/g, " ").slice(0, 90)}`);
  };
  const porteUnFuseau = (o: ts.Expression | undefined): boolean =>
    o !== undefined && /timeZone|\.\.\.PARIS\b/.test(o.getText(sf));
  const visiter = (n: ts.Node): void => {
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const appele = n.expression.getText(sf);
      const args = n.arguments ?? ([] as unknown as ts.NodeArray<ts.Expression>);
      const options = args[1];
      if (appele === "Intl.DateTimeFormat") {
        if (!porteUnFuseau(options)) noter(n);
      } else if (ts.isPropertyAccessExpression(n.expression)) {
        const methode = n.expression.name.text;
        const objet = n.expression.expression.getText(sf);
        const estUneDate =
          methode === "toLocaleDateString" ||
          methode === "toLocaleTimeString" ||
          (methode === "toLocaleString" &&
            (NOM_DE_DATE.test(objet) || CLES_DE_DATE.test(options?.getText(sf) ?? "")));
        if (estUneDate && !porteUnFuseau(options)) noter(n);
        // « 2026-12-30 14:49 » bricolé depuis la forme ISO : c'est l'heure UTC.
        if (methode === "replace" && /toISOString\(\)\.slice\(0, ?1[69]\)$/.test(objet)) noter(n);
      }
    }
    ts.forEachChild(n, visiter);
  };
  visiter(sf);
  return fautes;
}

describe("heures de la console : toujours à Paris", () => {
  it("la détection voit les formes fautives et laisse passer les justes", () => {
    const fautives = [
      `d.toLocaleDateString("fr-FR");`,
      `new Date(x).toLocaleString("fr-FR");`,
      `d.toLocaleString("fr-FR", { dateStyle: "short" });`,
      `new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });`,
      `e.createdAt.toISOString().slice(0, 16).replace("T", " ");`,
    ];
    for (const s of fautives) expect(sansFuseau("f.ts", s), s).toHaveLength(1);
    const justes = [
      `d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });`,
      `new Intl.DateTimeFormat("fr-FR", { ...PARIS, day: "numeric" });`,
      `total.toLocaleString("fr-FR");`,
    ];
    for (const s of justes) expect(sansFuseau("f.ts", s), s).toEqual([]);
  });

  it("aucune date affichée sans fuseau dans la console", () => {
    const lus = CIBLES.flatMap((c) => fichiers(join(RACINE, c)))
      .map((f) => relative(RACINE, f).replaceAll("\\", "/"))
      .filter((f) => /\.tsx?$/.test(f) && !/(__tests__|\.spec\.|\.test\.)/.test(f))
      .filter((f) => !f.startsWith("src/features/") || FEATURES_CONSOLE.test(f));
    expect(lus.length).toBeGreaterThan(500);
    const fautes = lus.flatMap((f) =>
      sansFuseau(f, readFileSync(join(RACINE, f), "utf8")).map((l) => `${f}:${l}`),
    );
    expect(fautes).toEqual([]);
  });
});
