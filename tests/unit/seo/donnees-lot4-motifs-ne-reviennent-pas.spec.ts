/**
 * Refonte données, lot 4 (visibilité entreprise et pages de service) : les motifs
 * corrigés ne reviennent pas dans les fichiers du lot.
 *
 * Valeurs justes : « Votre entreprise présentée sur Axion-IA.com, avec un lien vers
 * votre site » (accord écrit, CGV 37.1) ; ni « même équipe » ni délai garanti ;
 * premier contact = « un échange », sans durée ; cible et zone complètes.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = path.join(process.cwd(), "src");

const FICHIERS_LOT: readonly string[] = [
  "app/[locale]/visibilite-entreprise",
  "components/visibilite",
  "lib/seo/page-images.ts",
  "app/[locale]/formations/page.tsx",
  "app/[locale]/formations/entreprise/page.tsx",
  "components/formations",
  "app/[locale]/un-a-un/page.tsx",
  "components/sections/AuditConversionBlocks.tsx",
  "components/sections/LocalGeoFaqSection.tsx",
  "components/sections/InterventionDetailPage.tsx",
  "components/services",
  "app/[locale]/tarifs",
  "app/[locale]/stack-ia",
  "app/[locale]/cartographie",
  "app/[locale]/prix-audit-ia",
  "app/[locale]/secteurs",
  "app/[locale]/galerie",
  "app/[locale]/blog",
  "app/[locale]/connaissances",
];

function lister(rel: string): string[] {
  const abs = path.join(RACINE, rel);
  if (statSync(abs).isFile()) return [abs];
  const sortie: string[] = [];
  for (const nom of readdirSync(abs)) {
    if (nom === "__tests__" || nom.includes(".spec.") || nom.includes(".test.")) continue;
    const enfant = path.join(rel, nom);
    const st = statSync(path.join(RACINE, enfant));
    if (st.isDirectory()) sortie.push(...lister(enfant));
    else if (/\.(ts|tsx)$/.test(nom)) sortie.push(path.join(RACINE, enfant));
  }
  return sortie;
}

function sansCommentaires(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/** Motifs interdits (registre des faits, ECARTS-DONNEES lot 4). */
const MOTIFS: ReadonlyArray<readonly [string, RegExp]> = [
  ["backlink / dofollow (B8, B9)", /backlink|dofollow/i],
  [
    "« offerte avec votre prestation » (B9)",
    /offert(?:e|s|es)?\s+avec\s+(?:votre|chaque|toutes?|tous)/i,
  ],
  [
    "« visibilité offerte » (B8)",
    /visibilit[ée]\s+offerte|visibilit[ée] est offerte|free visibility/i,
  ],
  ["« page dédiée » à l'entreprise (B8)", /dedicated page|page\s+dédiée\s+(?:à|sur|de votre)/i],
  ["« même équipe » (G1, G2)", /même équipe|m[êe]me personne suit|same team/i],
  [
    "continuité d'équipe / interlocuteur unique (G2)",
    /continuit[ée] d['’]équipe|interlocuteur unique/i,
  ],
  ["délai garanti (G7)", /d[ée]lai garanti|guaranteed timeline/i],
  ["durée du premier échange (C10)", /45[\s  ]*(?:min|minutes)\b|45-min/i],
  ["« Diagnostic IA » en public (C10)", /diagnostic IA/i],
  [
    "« TPE et PME » seuls (D7, D8)",
    /TPE et de PME|TPE et (?:les )?PME|PME et (?:de )?TPE|TPE ou (?:une )?PME|TPE \/ PME/i,
  ],
  ["borne « 2 à 250 salariés » (D7, D8)", /2 à 250|maxEmployees/i],
  ["« nos clients » : aucun client livré (G3)", /nos clients|que nos clients|our customers/i],
  ["zone « France métropolitaine » seule (E1, E4)", /France métropolitaine|metropolitan France/i],
  ["zone « Belgique, Suisse, Luxembourg » (E1, E4)", /Belgique,\s*Suisse|Belgium,\s*Switzerland/i],
  [
    "mention de l'étranger sur une page publique (prix et offre à l'étranger : CGV seulement)",
    /[àa]\s+l['’]étranger|\babroad\b|purely abroad|based abroad/i,
  ],
  [
    "promesse de visibilité retirée (podcast, coup de projecteur, bonus)",
    /podcast (?:du )?dirigeant|executive(?: or employee)? podcast|interviews (?:des )?participants|coup de projecteur|spotlight on your|visibility, as a bonus/i,
  ],
  [
    "« outre-mer compris » (zone : Partout en France)",
    /outre-mer compris|overseas[^.]{0,20}included/i,
  ],
  [
    "délai chiffré du coaching « sous 7 jours » (délai précisé au devis)",
    /sous 7 jours|within 7 days/i,
  ],
  [
    "question « à l'international » (aucune réponse publique sur l'étranger)",
    /à l['’]international ou seulement|internationally or only/i,
  ],
  ["« devis ferme » (devis écrit)", /devis ferme|fast firm quote|firm quote/i],
  ["durée « 2 à 4 h » de l'audit (aucune durée publique)", /2 à 4 ?h\b/i],
  [
    "délai de devis chiffré « 48 h » / « 24-48 h » (délai précisé au devis)",
    /sous 48 ?h|24-48 ?h|within 48 ?h|in 24-48/i,
  ],
  ["durée « 45 minutes » du premier échange", /Diagnostic IA de 45 min|45 minutes/i],
  [
    "« Île-de-France en priorité » (E1)",
    /Île-de-France en priorité|Paris and Greater Paris first|premier terrain/i,
  ],
];

/** Exceptions mesurées, motif par motif (fichier relatif → motifs tolérés). */
const TOLERES: Readonly<Record<string, readonly string[]>> = {
  // Composant d'affichage « Nos clients » : rendu nul tant que LOGOS_CLIENTS_AFFICHES est faux.
  "components/services/audit/ClientLogosMarqueeBand.tsx": [
    "« nos clients » : aucun client livré (G3)",
  ],
};

describe("lot 4 : les motifs corrigés ne reviennent pas", () => {
  const fichiers = FICHIERS_LOT.flatMap(lister);

  it("garde anti-test-vide : les fichiers du lot sont lus", () => {
    expect(fichiers.length).toBeGreaterThan(60);
  });

  for (const [nom, motif] of MOTIFS) {
    it(`aucun « ${nom} » dans les fichiers du lot`, () => {
      const fautes: string[] = [];
      for (const f of fichiers) {
        const rel = path.relative(RACINE, f).split(path.sep).join("/");
        if (TOLERES[rel]?.includes(nom)) continue;
        const lignes = sansCommentaires(readFileSync(f, "utf8")).split("\n");
        lignes.forEach((l, i) => {
          if (motif.test(l)) fautes.push(`${rel}:${i + 1} ${l.trim().slice(0, 90)}`);
        });
      }
      expect(fautes, fautes.join("\n")).toEqual([]);
    });
  }
});
