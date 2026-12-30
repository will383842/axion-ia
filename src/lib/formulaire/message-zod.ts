/**
 * Refus Zod → phrase en français qui nomme le champ tel qu'il est affiché à l'écran.
 * Module pur.
 */
import type { ZodError, ZodIssue } from "zod";

const pluriel = (n: number | bigint, mot: string) => `${n} ${mot}${Number(n) > 1 ? "s" : ""}`;

function phrase(issue: ZodIssue, champ: string): string {
  switch (issue.code) {
    case "invalid_type":
      return issue.received === "undefined" || issue.received === "null"
        ? "ce champ est obligatoire."
        : "valeur non valide.";
    case "too_small":
      if (issue.type === "string") {
        return Number(issue.minimum) <= 1
          ? "ce champ est obligatoire."
          : `au moins ${pluriel(issue.minimum, "caractère")}.`;
      }
      return `la valeur minimale est ${issue.minimum}.`;
    case "too_big":
      return issue.type === "string"
        ? `${pluriel(issue.maximum, "caractère")} au maximum.`
        : `la valeur maximale est ${issue.maximum}.`;
    case "invalid_string":
      if (issue.validation === "url") return "adresse web non valide (elle commence par https://).";
      if (champ === "slug") {
        return "seules les lettres minuscules sans accent, les chiffres et les tirets sont acceptés.";
      }
      if (champ === "colorAccent") return "un dièse suivi de six caractères, au format #RRGGBB.";
      return "format non valide.";
    case "invalid_union": {
      const premier = issue.unionErrors[0]?.issues[0];
      return premier ? phrase(premier, champ) : "valeur non valide.";
    }
    case "invalid_enum_value":
      return "choix non valide.";
    case "invalid_date":
      return "date non valide.";
    default:
      return "valeur non valide.";
  }
}

/**
 * `libelles` : chemin complet (`fr.title`) ou nom du champ (`title`) → libellé affiché. Pour un
 * chemin `fr.…` / `en.…`, le libellé est précédé du nom de l'onglet.
 */
export function messageZod(error: ZodError, libelles: Readonly<Record<string, string>>): string {
  const issue = error.issues[0];
  if (!issue) return "Certains champs ne sont pas valides.";
  const chemin = issue.path.map(String);
  const onglet = chemin[0] === "fr" ? "FR" : chemin[0] === "en" ? "EN" : null;
  const reste = onglet ? chemin.slice(1) : chemin;
  const champ = reste[0] ?? "";
  const libelle = libelles[chemin.join(".")] ?? libelles[champ] ?? "Formulaire";
  const prefixe = onglet ? `Contenu ${onglet} · ` : "";
  return `${prefixe}${libelle} : ${phrase(issue, champ)}`;
}

/** Onglet de langue où se trouve le premier champ refusé, s'il y en a un. */
export function ongletDuRefus(error: ZodError): "fr" | "en" | undefined {
  const tete = error.issues[0]?.path[0];
  return tete === "fr" || tete === "en" ? tete : undefined;
}

/** Champs dont le formulaire porte la valeur dans `<nom>_html` (éditeur riche). */
const EDITEUR = new Set(["body", "problem", "solution", "bodyFr", "bodyEn"]);

/** Nom, à l'écran, du premier champ refusé : `fr.title` → `fr_title`. */
export function champDuRefus(error: ZodError): string | undefined {
  const [tete, suite] = error.issues[0]?.path.map(String) ?? [];
  const deLangue = tete === "fr" || tete === "en";
  const nom = deLangue ? suite : tete;
  if (!nom) return undefined;
  const complet = deLangue ? `${tete}_${nom}` : nom;
  return EDITEUR.has(nom) ? `${complet}_html` : complet;
}
