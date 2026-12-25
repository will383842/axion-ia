/**
 * Analyse des lots de situations concrètes (fichiers `lot-N.md`) et validation.
 * Pur, sans I/O. Serveur seulement.
 */
import { GRENOBLE_SANS_FRANCE } from "@/lib/grenoble-siege";
import type { ErreurRealisation, RealisationConcrete } from "./types";

export type { ErreurRealisation, RealisationConcrete } from "./types";

const RESULTATS_CONNUS = ["Chiffre d'affaires", "Marge", "Charges", "Productivité"] as const;

const CLES = {
  "Le vécu": "vecu",
  "Ce qu'on met en place": "miseEnPlace",
  "Ce que ça change": "changement",
  "Résultat pour l'entreprise": "resultats",
  "Validation humaine": "validation",
  "Pour qui": "pourQui",
  "Exemple de réalisation pour un devis": "ligneDevis",
} as const;

const RENVOI = /\b[A-Z]{1,3}-\d{1,3}\b/;
const PARENTHESE_AVEC_RENVOI = /\s*\([^()]*\b[A-Z]{1,3}-\d{1,3}\b[^()]*\)/g;

function nettoyer(texte: string): string {
  return texte.replace(PARENTHESE_AVEC_RENVOI, "").replace(/\s+/g, " ").trim();
}

function lotDe(nomFichier: string): string {
  const m = /lot-(\d+)/i.exec(nomFichier);
  return m ? `lot-${Number(m[1])}` : nomFichier.replace(/\.md$/i, "");
}

/** Extrait les fiches d'un fichier de lot. Les fiches « fusionnée / déplacée » sont ignorées. */
export function analyserLot(nomFichier: string, texte: string): RealisationConcrete[] {
  const lot = lotDe(nomFichier);
  const blocs = texte.replace(/\r/g, "").split(/\n(?=## |### )/);
  const fiches: RealisationConcrete[] = [];
  let section = "";
  for (const bloc of blocs) {
    if (bloc.startsWith("## ")) {
      section = (bloc.split("\n")[0] ?? "").replace(/^##\s+/, "").trim();
      continue;
    }
    if (!bloc.startsWith("### ")) continue;
    const [entete = "", ...lignes] = bloc.split("\n");
    if (/\((fusionnée|déplacée)/.test(entete)) continue;
    const m = /^###\s+(\S+)\s+·\s+(.+)$/.exec(entete.trim());
    if (!m) continue;
    const valeurs: Record<string, string> = {};
    for (const ligne of lignes) {
      const l = /^- (.+?) : (.*)$/.exec(ligne.trim());
      if (!l) continue;
      const cle = CLES[l[1] as keyof typeof CLES];
      if (cle) valeurs[cle] = nettoyer(l[2] ?? "");
    }
    const resultats = (valeurs.resultats ?? "")
      .split("+")
      .map((r) => r.trim())
      .filter((r): r is string => (RESULTATS_CONNUS as readonly string[]).includes(r));
    fiches.push({
      id: m[1]!,
      titre: nettoyer(m[2]!),
      lot,
      section,
      vecu: valeurs.vecu ?? "",
      miseEnPlace: valeurs.miseEnPlace ?? "",
      changement: valeurs.changement ?? "",
      resultats,
      validation: valeurs.validation ?? "",
      pourQui: valeurs.pourQui ?? "",
      ligneDevis: valeurs.ligneDevis ?? "",
    });
  }
  return fiches;
}

const INTERDITS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\d[\d\s.,]*\s*(€|euros?\b|%)/i, "chiffre suivi de €, euro(s) ou %"],
  [/témoign/i, "témoignage"],
  [/un de nos clients/i, "« un de nos clients »"],
  [GRENOBLE_SANS_FRANCE, "Grenoble sans « partout en France »"],
  [/suppression de poste/i, "suppression de poste"],
  [/supprimer des postes/i, "supprimer des postes"],
  [/licenci/i, "licenciement"],
  [/réduire les effectifs/i, "réduire les effectifs"],
  [
    /(?<![\p{L}\p{N}])(LLM|API|RAG|OCR|CRM|workflow|n8n|Zapier|prompt|IA générative)(?![\p{L}\p{N}])/iu,
    "mot technique",
  ],
];

const REQUIS = [
  "titre",
  "vecu",
  "miseEnPlace",
  "changement",
  "validation",
  "pourQui",
  "ligneDevis",
] as const;

/** Rend les erreurs avec l'identifiant fautif. Liste vide = catalogue valide. */
export function validerRealisations(
  liste: ReadonlyArray<RealisationConcrete>,
): ErreurRealisation[] {
  const erreurs: ErreurRealisation[] = [];
  const vus = new Set<string>();
  for (const f of liste) {
    if (vus.has(f.id)) erreurs.push({ id: f.id, message: "identifiant en double" });
    vus.add(f.id);
    for (const champ of REQUIS) {
      if (!f[champ].trim()) erreurs.push({ id: f.id, message: `champ requis vide : ${champ}` });
    }
    if (f.resultats.length === 0)
      erreurs.push({ id: f.id, message: "champ requis vide : resultats" });
    const textes: Array<[string, string]> = [
      ["titre", f.titre],
      ["vecu", f.vecu],
      ["miseEnPlace", f.miseEnPlace],
      ["changement", f.changement],
      ["validation", f.validation],
      ["pourQui", f.pourQui],
      ["ligneDevis", f.ligneDevis],
    ];
    for (const [champ, texte] of textes) {
      if (RENVOI.test(texte)) erreurs.push({ id: f.id, message: `renvoi restant dans ${champ}` });
      for (const [re, nom] of INTERDITS) {
        if (re.test(texte)) erreurs.push({ id: f.id, message: `${nom} dans ${champ}` });
      }
    }
  }
  return erreurs;
}
