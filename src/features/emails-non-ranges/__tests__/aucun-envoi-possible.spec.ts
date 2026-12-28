// 🔴 Aucun message ne peut partir à cause de ce lot : le graphe d'imports du relevé (statiques, dynamiques,
// `require`) n'atteint ni envoi, ni notification, ni file, ni CRM. La liste des fichiers atteints est FERMÉE :
// un import de plus fait rougir ce test, à relire avant de l'ajouter ici.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = "src/features/emails-non-ranges";

function resoudre(depuis: string, nom: string): string | null {
  const base = nom.startsWith("@/")
    ? join(RACINE, "src", nom.slice(2))
    : nom.startsWith(".")
      ? join(dirname(depuis), nom)
      : null;
  if (!base) return null;
  const essais = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
    join(base, "index.js"),
  ];
  const trouve = essais.find((c) => existsSync(c) && statSync(c).isFile());
  if (!trouve) throw new Error(`import non résolu : ${nom} depuis ${relative(RACINE, depuis)}`);
  return trouve;
}

function graphe(entrees: readonly string[]): {
  fichiers: string[];
  paquets: string[];
  importsCalcules: string[];
} {
  const fichiers = new Set<string>();
  const paquets = new Set<string>();
  const importsCalcules: string[] = [];
  const pile = entrees.map((e) => join(RACINE, e));
  while (pile.length > 0) {
    const f = pile.pop()!;
    const rel = relative(RACINE, f).split("\\").join("/");
    if (fichiers.has(rel)) continue;
    fichiers.add(rel);
    if (rel.startsWith("prisma/generated/")) continue; // client de base généré
    const texte = readFileSync(f, "utf8");
    if (/\b(?:import|require)\s*\(\s*(?!["'])[^)]/.test(texte)) importsCalcules.push(rel);
    for (const { fileName } of ts.preProcessFile(texte, true, true).importedFiles) {
      const cible = resoudre(f, fileName);
      if (cible) pile.push(cible);
      else paquets.add(fileName);
    }
  }
  return { fichiers: [...fichiers].sort(), paquets: [...paquets].sort(), importsCalcules };
}

const modules = readdirSync(join(RACINE, DOSSIER))
  .filter((n) => n.endsWith(".ts"))
  .map((n) => `${DOSSIER}/${n}`)
  .sort();

describe("graphe d'imports du relevé", () => {
  const g = graphe(modules);

  it("n'atteint que ces fichiers, hors du dossier du lot", () => {
    expect(g.fichiers.filter((f) => !f.startsWith(`${DOSSIER}/`))).toEqual([
      "prisma/generated/client/index.js",
      "src/features/admin-emails/zoho-envoyes/personnes-connues.ts",
      "src/features/apporteurs-reseau/nom-erreur-neutre.ts",
      "src/lib/commercial-application/reponse-entrante.ts",
      "src/lib/email/apercu-lecteur.ts",
      "src/lib/email/masquer-secrets.ts",
      "src/lib/pii-crypto.ts",
      "src/lib/prisma.ts",
      "src/lib/security/email-hash.ts",
      "src/lib/security/empreinte-secret.ts",
      "src/server/email/sonde-livraison-adresse.ts",
      "src/server/zoho-mail/client.ts",
    ]);
  });

  it("aucun import au nom calculé, qui échapperait au parcours", () => {
    expect(g.importsCalcules).toEqual([]);
  });

  it("n'utilise aucun paquet hors de Node (ni nodemailer, ni bullmq, ni client HTTP)", () => {
    expect(g.paquets.filter((p) => !p.startsWith("node:"))).toEqual([]);
  });

  it("le parcours voit bien un import dynamique vers les notifications (contre-épreuve)", () => {
    const pris: string[] = [];
    const f = join(RACINE, "src/features/admin-submissions/reponses-entrantes-contact.ts");
    for (const i of ts.preProcessFile(readFileSync(f, "utf8"), true, true).importedFiles)
      pris.push(i.fileName);
    expect(pris).toContain("@/server/notifications");
  });

  it("n'écrit que dans `emails_non_ranges` et `settings`, et n'y supprime rien", () => {
    // Le seul SQL écrit à la main permis : ce verrou, qui n'écrit rien.
    const verrou = "tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('emails-non-ranges'))`";
    const brut = modules.map((f) => readFileSync(join(RACINE, f), "utf8")).join("\n");
    expect(brut.split(verrou)).toHaveLength(2);
    const code = brut.replace(verrou, "");
    const ecrits = [
      ...code.matchAll(/\.(\w+)\s*\.\s*(create|createMany|update|updateMany|upsert)\(/g),
    ].map((x) => x[1]);
    expect([...new Set(ecrits)].sort()).toEqual(["emailNonRange", "setting"]);
    expect(code).not.toMatch(/\.(delete|deleteMany)\(\s*\{|\$executeRaw|\$queryRaw|\bfetch\(/);
  });
});
