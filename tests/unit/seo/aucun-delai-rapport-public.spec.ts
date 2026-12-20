// Aucun texte public n'annonce le délai de remise du rapport de la Journée IA.
//
// Décision du dirigeant (20/12/2026) : « sous 10 jours ouvrés », « Le rapport chiffré suit sous… »,
// « within N business days », « dix jours ouvrés » sont contre-vendeurs. Le délai reste à sa place
// contractuelle : CGV art. 47.1 (c), devis, console d'administration, échéances internes
// (`DELAI_RAPPORT_JOURS_OUVRES`). Il n'apparaît plus dans une page, une méta-description, un JSON-LD,
// une FAQ, un texte alternatif, un fichier `llms*.txt`, une fiche de contenu ni une illustration.
//
// Le garde balaie les SOURCES des textes publics (le code qui les écrit) et lit les textes résolus
// des constantes partagées. Les exceptions sont nommées une à une, avec leur raison.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import * as commun from "@/content/journee-ia-commun";
import { OFFRE_JOURNEE_IA } from "@/content/offre";

const RACINE = process.cwd();

/** Les formules interdites, telles qu'elles se sont écrites. */
const FORMULES: ReadonlyArray<{ nom: string; re: RegExp }> = [
  {
    nom: "dix jours ouvrés à côté du mot rapport",
    re: /(?:rapport|(?:full|the|your) report)[^.\n]{0,120}\b(?:10|dix|ten)\s+(?:jours?\s+ouvr|business\s+days?|working\s+days?)|\b(?:10|dix|ten)\s+(?:jours?\s+ouvr|business\s+days?|working\s+days?)[^.\n]{0,120}(?:rapport|(?:full|the|your) report)/i,
  },
  {
    nom: "rapport … sous/within N jours ouvrés",
    re: /rapport[^.`"\n]{0,90}(?:sous|within|en|in)\s+(?:\d+|[a-zé]+)\s+(?:jours?\s+ouvr|business\s+days?|working\s+days?)/i,
  },
  { nom: "« sous N jours ouvrés » (Journée IA)", re: /sous\s+\$\{D\}\s+jours/i },
  {
    nom: "constante du délai dans un texte public",
    re: /\$\{DELAI_RAPPORT_JOURS_OUVRES\}|\{DELAI_RAPPORT_JOURS_OUVRES\}/,
  },
  { nom: "jeton {{DELAI}}", re: /\{\{DELAI\}\}/ },
  {
    nom: "ROI chiffré sous N jours (fiches locales)",
    re: /ROI chiffré[^".\n]{0,25}(?:sous|en)\s+\d+\s+jours/i,
  },
  { nom: "Le rapport chiffré suit sous", re: /rapport chiffré suit sous/i },
  // DELAI-2 : tous les rapports, notes, livrables et plans remis (audits, coaching, catalogue).
  {
    nom: "rapport / livrable / note / plan « sous 48 h » ou « sous 7 jours »",
    re: /(?:rapport|livrable|note de cadrage|plan d['’]action|cahier de prompts|synthèse)[^.\n"`]{0,60}(?:sous|dans les)\s+(?:48\s*h|48\s*heures|7\s*j\b|7\s*jours|sept\s+jours)/i,
  },
  {
    nom: "sous 48 h / 7 jours … au plus tard (remise d'un rapport)",
    re: /(?:remis(?:e)?|livré(?:e)?)\s+sous\s+(?:48|7)\s*(?:h|j)|sous\s+48\s*h\s+ouvrées[^.\n"]{0,40}(?:7\s*j|7\s*jours)|(?:7\s*j|7\s*jours)\s+(?:max|au plus tard)/i,
  },
  {
    nom: "report / deliverable / framing note within 48 h or 7 days (EN)",
    re: /(?:report|framing note|action plan|synthesis)[^.\n"`]{0,60}(?:within|in)\s+(?:48\s*(?:business\s+|working\s+)?h|48\s+(?:business\s+|working\s+)?hours|7\s+days|seven\s+days)|(?:7|seven)\s+days\s+(?:max|at the latest)/i,
  },
  {
    nom: "audit sur place « livré » (formule bancale sans rapport)",
    re: /audit sur place (?:est )?livr(?:é|able)\b|audit sur place livré/i,
  },
  {
    nom: "audit « livre une recommandation … en 5 jours »",
    re: /livre une recommandation chiffrée en 5 jours|delivers a costed recommendation in 5 days/i,
  },
];

/** Dossiers de textes publics balayés (relatifs à la racine du dépôt). */
const DOSSIERS = [
  "src/app",
  "src/components",
  "src/content",
  "src/features",
  "src/messages",
  "src/lib/email",
  "public",
];

/** Ce qui n'est PAS un texte public (ou qui est contractuel) : jamais balayé. */
const EXCLUS: ReadonlyArray<RegExp> = [
  /__tests__|\.spec\.|\.test\./,
  /\(admin\)/, // console d'administration
  /\/admin\//, // composants et API d'administration
  /content\/legal\.ts$/, // CGV : art. 47.1 (c), le délai contractuel y reste
  /content\/cgv-archives\//,
  /app\/\[locale\]\/conditions-generales\//,
  /features\/admin-/, // imprimés et pilotage internes
  /features\/apporteurs-reseau\/(contrat|avenant|facturation|autofacture|virement|changement|passage|annulation|emails|expiration|affectation|console|releve|texte-option)/, // contrats et mécaniques internes des apporteurs
  /app\/apporteur\//, // espace apporteur authentifié
  /content\/journee-ia-commun\.ts$/, // définit la constante (usage interne, commentée)
  /content\/keywords\//, // catalogue de mots-clés (études), pas un texte rendu
  /\.(png|jpg|webp|woff2?|pdf)$/,
];

function fichiers(dossier: string, acc: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    const st = statSync(chemin);
    if (st.isDirectory()) fichiers(chemin, acc);
    else acc.push(chemin);
  }
  return acc;
}

const SOURCES = DOSSIERS.flatMap((d) => fichiers(join(RACINE, d)))
  .map((chemin) => relative(RACINE, chemin).split("\\").join("/"))
  .filter((rel) => !EXCLUS.some((re) => re.test(rel)))
  .filter((rel) => /\.(ts|tsx|json|txt|md|mdx|svg|html|css)$/.test(rel));

describe("aucun texte public n'annonce le délai de remise du rapport", () => {
  it("le balayage couvre bien des fichiers (garde contre une liste vide)", () => {
    expect(SOURCES.length).toBeGreaterThan(500);
    expect(SOURCES).toContain("src/app/[locale]/journee-ia/contenu.ts");
    expect(SOURCES).toContain("src/app/[locale]/_v2027/contenu-2027.ts");
    expect(SOURCES).toContain("src/content/villes/journee-ia-locale.ts");
  });

  for (const { nom, re } of FORMULES) {
    it(`aucune source publique ne contient : ${nom}`, () => {
      const fautes: string[] = [];
      for (const rel of SOURCES) {
        const texte = readFileSync(join(RACINE, rel), "utf8");
        const m = re.exec(texte);
        if (m) fautes.push(`${rel} → « ${m[0].slice(0, 100)} »`);
      }
      expect(fautes).toEqual([]);
    });
  }

  it("les textes partagés de la Journée IA (résolus) ne portent aucun délai", () => {
    const textes = [
      commun.RAPPORT_COMPLET,
      commun.GARANTIE,
      commun.EN_BREF_ACCUEIL,
      commun.DESCRIPTION_SERVICE_JOURNEE_IA,
      ...commun.EN_BREF_JOURNEE_IA_PARAGRAPHES,
      OFFRE_JOURNEE_IA.rapport,
    ];
    for (const t of textes) {
      expect(t).not.toMatch(/jours?\s+ouvr|business\s+days?|working\s+days?|\{\{DELAI\}\}/i);
    }
  });

  it("l'offre publique n'expose plus de délai de rapport", () => {
    expect(JSON.stringify(OFFRE_JOURNEE_IA)).not.toMatch(/rapportJoursOuvres/);
  });

  it("l'illustration « après la journée » ne montre plus de calendrier de dix jours", () => {
    const svg = readFileSync(
      join(RACINE, "public/refonte/pages/journee-ia/scene-apres.svg"),
      "utf8",
    );
    // Le calendrier se dessinait par 10 pastilles r="11" et une coche r="14".
    expect(svg.match(/r="11" fill="none" stroke="#e6dcc4"/g) ?? []).toHaveLength(0);
  });
});
