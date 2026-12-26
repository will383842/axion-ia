/**
 * Lot IMP-03 — gardes de textes interdits sur l'espace apporteur V10.
 * Parcourt `_v10/**` (sources, hors tests) et, si elle existe, la console V10.
 * Ce test ne corrige aucun texte : les correspondances déjà présentes sont nommées
 * dans EXCEPTIONS, avec la date et le lot qui les corrigera.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const ESPACE_V10 = "src/app/apporteur/dossier/[id]/[jeton]/_v10";
// Chemins facultatifs de la console V10 : ignorés tant qu'ils n'existent pas.
const CONSOLE_V10_FACULTATIFS = [
  "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/_v10",
  "src/components/admin/apporteurs/v10",
];

// Écrans d'accès sortis de `_v10` (lot 0-C1) : toujours soumis aux mêmes règles.
const COMMUNS = "src/app/apporteur/dossier/[id]/[jeton]/_communs";
const SORTIS_DE_V10 = [
  "LienDiscret.tsx",
  "LienEnvoye.tsx",
  "PasDeMessage.tsx",
  "textes-acces.ts",
].map((f) => `${COMMUNS}/${f}`);

type Regle = { nom: string; motif: RegExp; portee?: RegExp };

const REGLES: Regle[] = [
  { nom: "le 5 du mois", motif: /le\s+5\s+du\s+mois/i },
  { nom: "signé par les deux parties", motif: /signé\s+par\s+les\s+deux\s+parties/i },
  { nom: "non assujetti", motif: /non[- ]assujetti/i },
  { nom: "Montants fictifs", motif: /Montants fictifs/i },
  { nom: "Grenoble", motif: /Grenoble/i },
  { nom: "Aucun gain garanti", motif: /Aucun gain garanti/i },
  { nom: "Diagnostic IA", motif: /Diagnostic IA/i },
  { nom: "offert", motif: /\boffert(e|s|es)?\b/i },
  { nom: "3 fois le prix", motif: /3\s+fois\s+le\s+prix/i },
  { nom: "durée restante", motif: /il\s+reste\s+\d+\s+(jours?|heures?)/i },
  // Textes publics de la page courte : seulement les fichiers de textes.
  {
    nom: "provisoire (textes publics)",
    motif: /provisoire/i,
    portee: /\/textes-v10\/|\/textes-acces\.ts$/,
  },
  // Marque sans « .com » ; sensible à la casse, donc les identifiants `axion-ia` sont épargnés.
  { nom: "Axion-IA sans .com", motif: /Axion-IA(?!\.com)/ },
];

/** Correspondances déjà présentes sur main : `fichier relatif|règle`. */
const EXCEPTIONS: { cle: string; date: string; lot: string }[] = [
  {
    cle: `${COMMUNS}/textes-acces.ts|signé par les deux parties`,
    date: "2026-12-16",
    lot: "à corriger avec le contrat (IMP-10 à IMP-14, à confirmer)",
  },
];

function trouver(texte: string, fichier: string): string[] {
  const rel = fichier.replaceAll("\\", "/");
  const trouves: string[] = [];
  for (const r of REGLES) {
    if (r.portee && !r.portee.test(rel)) continue;
    if (r.motif.test(texte)) trouves.push(r.nom);
  }
  return trouves;
}

function fichiersSource(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom === "__tests__" || nom === "__instantanes__") continue;
      sortie.push(...fichiersSource(chemin));
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.spec\.tsx?$/.test(nom)) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

function racines(): string[] {
  return [ESPACE_V10, ...CONSOLE_V10_FACULTATIFS]
    .map((p) => join(RACINE, p))
    .filter((p) => existsSync(p));
}

describe("textes interdits : espace V10 et console V10", () => {
  it("l'espace V10 est bien parcouru", () => {
    const fichiers = fichiersSource(join(RACINE, ESPACE_V10));
    expect(fichiers.some((f) => f.includes("/textes-v10/"))).toBe(true);
  });

  it("aucun texte interdit hors exceptions nommées", () => {
    const fautes: string[] = [];
    const fichiers = [
      ...racines().flatMap(fichiersSource),
      ...SORTIS_DE_V10.map((p) => join(RACINE, p)),
    ];
    for (const f of fichiers) {
      const rel = relative(RACINE, f).replaceAll("\\", "/");
      for (const nom of trouver(readFileSync(f, "utf8"), rel)) {
        if (!EXCEPTIONS.some((e) => e.cle === `${rel}|${nom}`)) fautes.push(`${rel} : « ${nom} »`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it("chaque exception est encore utile (sinon la retirer)", () => {
    for (const e of EXCEPTIONS) {
      const [rel, nom] = e.cle.split("|");
      expect(trouver(readFileSync(join(RACINE, rel!), "utf8"), rel!)).toContain(nom);
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.lot.length).toBeGreaterThan(0);
    }
  });

  it("est rouge sur une chaîne témoin", () => {
    const temoin = [
      "versé le 5 du mois",
      "Montants fictifs",
      "il reste 3 jours",
      "Il reste 1\u00a0jour",
      "chez Axion-IA",
      "un diagnostic offert",
    ].join(" / ");
    const trouves = trouver(temoin, `${ESPACE_V10}/textes-v10/x.ts`);
    expect(trouves).toEqual(
      expect.arrayContaining([
        "le 5 du mois",
        "Montants fictifs",
        "durée restante",
        "Axion-IA sans .com",
        "offert",
      ]),
    );
    expect(trouver("Il reste 1\u00a0jour", `${ESPACE_V10}/a.ts`)).toContain("durée restante");
    expect(trouver("le 5\u00a0du mois", `${ESPACE_V10}/a.ts`)).toContain("le 5 du mois");
    expect(trouver("page provisoire", `${ESPACE_V10}/textes-v10/x.ts`)).toContain(
      "provisoire (textes publics)",
    );
    expect(trouver("page provisoire", `${ESPACE_V10}/CadreV10.tsx`)).toEqual([]);
    expect(trouver("Axion-IA.com et axion-ia", `${ESPACE_V10}/a.ts`)).toEqual([]);
  });
});
