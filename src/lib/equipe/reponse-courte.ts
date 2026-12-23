/**
 * Haut de la page d'un collaborateur (module PUR) : titre, réponse courte, repère d'origine
 * pour Axion-IA.com. Une seule source pour le `<h1>`, l'`alt` et la légende de la photo, le titre de
 * lien de `llms.txt` et `ogImageAlt`.
 */
import type { ContenuV2 } from "./contenu";
import { exemplesCandidats } from "./exemples-concrets";
import { premierSecteurEnPhrase } from "./secteurs-phrase";
import {
  duDepartement,
  libelleLieuComplet,
  localiserDansDepartement,
  nomDepartementSansArticle,
} from "./departements";
import type { FichePublique } from "./types";

type Lieu = Pick<FichePublique, "nom" | "accord" | "ville" | "departement"> & { slug?: string };

/** `reponseQui` doit tenir en 280 à 450 caractères (regles.ts) : marge de sécurité ; et 40 à 60 mots (examen). */
const CARACTERES_MIN = 280;
const CARACTERES_MAX = 440;
const MOTS_MIN = 40;
const MOTS_MAX = 60;
const PLAFOND_DEPUIS = 60;

/** Même découpage en mots que `compterMots` de l'examen (src/server/equipe/examen/mesures.ts). */
function nbMots(t: string): number {
  return t.trim() === "" ? 0 : t.trim().split(/\s+/).length;
}

/** « à Lyon », « dans le Rhône », ou `null` si ni ville ni département connus. */
export function lieuApres(f: Pick<Lieu, "ville" | "departement">): string | null {
  if (f.ville) return `à ${f.ville}`;
  return localiserDansDepartement(f.departement);
}

/**
 * Lieu enrichi, pour le `<title>` : « à Nantes, Loire-Atlantique » (ville affichée + département connu) ;
 * sinon le lieu simple. Jamais la rue.
 */
export function lieuApresAvecDepartement(f: Pick<Lieu, "ville" | "departement">): string | null {
  const dep = nomDepartementSansArticle(f.departement);
  if (f.ville && dep && dep.toLowerCase() !== f.ville.trim().toLowerCase()) {
    return `à ${f.ville}, ${dep}`;
  }
  return lieuApres(f);
}

/**
 * Lieu complet, pour la méta description : « à Nantes, Loire-Atlantique (44), Pays de la Loire ».
 * Ville masquée : le département seul (« dans la Loire-Atlantique »).
 */
export function lieuApresComplet(f: Pick<Lieu, "ville" | "departement">): string | null {
  if (f.ville) return `à ${libelleLieuComplet(f.ville, f.departement)}`;
  return localiserDansDepartement(f.departement);
}

/**
 * H1 de la fiche : « Camille, collaboratrice Axion-IA.com à Lyon » ; ville masquée : « … dans le Rhône » ;
 * accord neutre : « Camille, de l'équipe Axion-IA.com à Lyon ».
 */
export function titreFiche(f: Lieu): string {
  const lieu = lieuApres(f);
  const base =
    f.accord === "f"
      ? `${f.nom}, collaboratrice Axion-IA.com`
      : f.accord === "m"
        ? `${f.nom}, collaborateur Axion-IA.com`
        : `${f.nom}, de l'équipe Axion-IA.com`;
  return lieu ? `${base} ${lieu}` : base;
}

/**
 * Alt de la photo : « Portrait de Camille, collaboratrice Axion-IA.com à Lyon » (accord neutre :
 * « de l'équipe »). Décrit la photo ; ne reprend pas le H1.
 */
export function altPortrait(f: Lieu): string {
  return `Portrait de ${titreFiche(f)}`;
}

/** Libellé de la pastille au-dessus du H1. */
export function libellePastille(accord: Lieu["accord"]): string {
  return accord === "f"
    ? "Collaboratrice · Axion-IA.com"
    : accord === "m"
      ? "Collaborateur · Axion-IA.com"
      : "Équipe · Axion-IA.com";
}

/** `?depuis=` de l'emplacement : « equipe-{slug} », 60 caractères au plus, sans tiret final. */
export function depuisEquipe(slug: string): string {
  return `equipe-${slug}`.slice(0, PLAFOND_DEPUIS).replace(/-+$/, "");
}

/** « de Lyon », « du Mans », « d'Annecy » : la ville après « de ». */
function deVille(ville: string): string {
  if (/^Le /.test(ville)) return `du ${ville.slice(3)}`;
  if (/^Les /.test(ville)) return `des ${ville.slice(4)}`;
  if (/^[AEIOUYÀÂÉÈÊÎÔÛH]/.test(ville)) return `d'${ville}`;
  return `de ${ville}`;
}

/** Le nom d'un secteur dans une phrase : minuscule initiale, sauf sigle (« BTP », « IA »). */
export function formeSecteur(nom: string): string {
  const n = nom.trim();
  return /^\p{Lu}\p{Ll}/u.test(n) ? n.charAt(0).toLocaleLowerCase("fr") + n.slice(1) : n;
}

type ModeZone = "vd" | "v" | "d" | "-";

/** « de Nantes et de la Loire-Atlantique », « d'Aix-en-Provence », « des Yvelines » ou rien. */
function zoneDe(f: Lieu, mode: ModeZone): string {
  const dep = duDepartement(f.departement);
  const v = f.ville ? deVille(f.ville) : null;
  if (mode === "vd" && v) return ` ${dep && dep !== v ? `${v} et ${dep}` : v}`;
  if (mode === "v" && v) return ` ${v}`;
  if ((mode === "d" || mode === "vd" || mode === "v") && dep) return ` ${dep}`;
  return "";
}

function texteReponse(
  f: Lieu,
  mode: ModeZone,
  secteur: string | null,
  formation: boolean,
  exemple: string,
): string {
  return [
    `${f.nom} aide les dirigeants${zoneDe(f, mode)} à mettre l'IA au travail, dans les TPE, PME, associations, collectivités et fédérations.`,
    `Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme ${exemple}.`,
    secteur ? `${f.nom} connaît notamment ${secteur}.` : "",
    "Axion-IA.com accompagne tous les secteurs.",
    formation ? "La Journée IA se prolonge par la formation de votre équipe." : "",
  ]
    .filter((p) => p !== "")
    .join(" ");
}

function dansLesBornes(t: string): boolean {
  const mots = nbMots(t);
  return (
    t.length >= CARACTERES_MIN && t.length <= CARACTERES_MAX && mots >= MOTS_MIN && mots <= MOTS_MAX
  );
}

/**
 * Premier texte qui tient dans 280 à 440 caractères ET 40 à 60 mots : le secteur prime sur la formation
 * et sur le lieu complet ; un nom de ville démesuré fait tomber la ville, jamais le département.
 */
function composer(f: Lieu, contenu: Pick<ContenuV2, "secteurs">): string {
  const forme = premierSecteurEnPhrase(contenu.secteurs);
  const exemples = exemplesCandidats(f.slug ?? f.nom);
  const secteurs: Array<string | null> = forme ? [forme, null] : [null];
  const modes: ModeZone[] = ["vd", "v", "d", "-"];
  for (const secteur of secteurs)
    for (const mode of modes)
      for (const formation of [true, false])
        for (const exemple of exemples) {
          const t = texteReponse(f, mode, secteur, formation, exemple);
          if (dansLesBornes(t)) return t;
        }
  const court = [...exemples].sort((a, b) => a.length - b.length)[0] ?? "";
  return texteReponse(f, "d", null, false, court);
}

/** Découpe en phrases (point suivi d'une majuscule) ; `phrasesReponse(t).join(" ") === t`. */
export function phrasesReponse(texte: string): string[] {
  return texte.split(/(?<=\.) (?=\p{Lu})/u);
}

/**
 * Réponse courte (280 à 450 caractères) de la page : une phrase qui dit qui, où, ce qu'Axion-IA.com fait,
 * et comment en parler. Fonction pure, appelée une fois par `ficheDepuisMembre`.
 */
export function reponseCourte(f: Lieu, contenu: Pick<ContenuV2, "secteurs">): string {
  return composer(f, contenu);
}

/**
 * Découpe la réponse courte : le secteur cité (propre à la personne) d'un côté, les mots fixes (communs)
 * de l'autre. La concaténation des morceaux redonne exactement le texte.
 */
export function segmenterReponse(
  texte: string,
  contenu: Pick<ContenuV2, "secteurs">,
): Array<{ texte: string; personne: boolean }> {
  const marque = " connaît notamment ";
  const debut = texte.indexOf(marque);
  const forme = premierSecteurEnPhrase(contenu.secteurs);
  if (debut >= 0 && forme) {
    const i = debut + marque.length;
    if (texte.startsWith(forme, i)) {
      const morceaux = [
        { texte: texte.slice(0, i), personne: false },
        { texte: forme, personne: true },
      ];
      if (i + forme.length < texte.length)
        morceaux.push({ texte: texte.slice(i + forme.length), personne: false });
      return morceaux;
    }
  }
  return [{ texte, personne: false }];
}
