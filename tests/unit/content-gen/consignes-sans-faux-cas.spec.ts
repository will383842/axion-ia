/**
 * Garde-fou : aucune consigne envoyée au modèle ne doit pousser l'IA à inventer
 * un cas client ou un témoignage. Aucun cas réel n'est validé : jamais de faux
 * témoignage. Seuls les littéraux de chaîne sont lus (les commentaires ne comptent pas).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { PLAN_365 } from "@/server/content-gen/plan-365/donnees";

const RACINE = join(process.cwd(), "src/server/content-gen");
const DOSSIERS = ["generators", "shared"];

const MOTIFS_INTERDITS = [
  "cas concret anonymis",
  "un de nos clients",
  "l un de nos clients",
  "nos clients ont",
  "temoignage client",
  "cas client",
];

// Interdictions explicites déjà présentes dans les consignes (« ni cas client fictif »,
// « INTERDIT : fabriquer un cas client ») : elles empêchent l'invention, elles ne la provoquent pas.
const INTERDICTIONS_TOLEREES = [/\bni cas client\b/g, /\bfabriquer un cas client\b/g];

function normaliser(texte: string): string {
  const base = texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, " ")
    .replace(/\s+/g, " ");
  return INTERDICTIONS_TOLEREES.reduce((t, re) => t.replace(re, " "), base);
}

function fichiersTs(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier)) {
    if (nom === "__tests__") continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiersTs(chemin));
    else if (nom.endsWith(".ts") && !nom.endsWith(".d.ts")) sortie.push(chemin);
  }
  return sortie;
}

function litteraux(fichier: string): string[] {
  const source = readFileSync(fichier, "utf8");
  const sf = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true);
  const trouves: string[] = [];
  const visiter = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      trouves.push(n.text);
    } else if (ts.isTemplateExpression(n)) {
      trouves.push(n.head.text, ...n.templateSpans.map((s) => s.literal.text));
    }
    ts.forEachChild(n, visiter);
  };
  visiter(sf);
  return trouves;
}

describe("consignes des générateurs : pas de faux cas client", () => {
  const fichiers = DOSSIERS.flatMap((d) => fichiersTs(join(RACINE, d)));

  it("lit bien des fichiers", () => {
    expect(fichiers.length).toBeGreaterThan(10);
  });

  it("aucun littéral de chaîne ne pousse à inventer un cas ou un témoignage", () => {
    const fautes: string[] = [];
    for (const f of fichiers) {
      for (const texte of litteraux(f)) {
        const n = normaliser(texte);
        for (const motif of MOTIFS_INTERDITS) {
          if (n.includes(motif))
            fautes.push(`${f.replace(process.cwd() + "/", "")} : « ${motif} »`);
        }
      }
    }
    expect(fautes).toEqual([]);
  });

  it("aucun liensInternes du plan ne pointe vers /cas-concrets (page redirigée)", () => {
    const fautes = PLAN_365.filter((s) =>
      (s.liensInternes ?? []).some((l) => l.includes("/cas-concrets")),
    ).map((s) => JSON.stringify(s).slice(0, 80));
    expect(fautes).toEqual([]);
  });
});
