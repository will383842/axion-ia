/**
 * Haut de la page d'un collaborateur (module PUR) : titre, réponse courte, repère d'origine
 * pour Axion-IA.com. Une seule source pour le `<h1>`, l'`alt` et la légende de la photo, le titre de
 * lien de `llms.txt` et `ogImageAlt`.
 */
import type { ContenuV2 } from "./contenu";
import { listeExemples } from "./exemples-concrets";
import {
  duDepartement,
  libelleLieuComplet,
  localiserDansDepartement,
  nomDepartementSansArticle,
  nomRegionDuDepartement,
} from "./departements";
import type { FichePublique } from "./types";

type Lieu = Pick<FichePublique, "nom" | "accord" | "ville" | "departement"> & { slug?: string };

/** `reponseQui` doit tenir en 280 à 450 caractères (regles.ts) : marge de sécurité. */
const CARACTERES_MAX = 440;
const PLAFOND_DEPUIS = 60;
/** G9 : la région n'entre dans la réponse courte que si la phrase d'ouverture reste à 60 mots ou moins. */
const MOTS_MAX_AVEC_REGION = 60;

function nbMots(t: string): number {
  return t.split(/\s+/).filter((m) => m !== "").length;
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
      : "Collaborateur(trice) · Axion-IA.com";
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

function liste(noms: ReadonlyArray<string>): string {
  if (noms.length <= 1) return noms.join("");
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

function phrases(
  f: Lieu,
  secteurs: ReadonlyArray<string>,
  nbExemples = 3,
  serre = false,
  avecRegion = false,
): string[] {
  const lieu = lieuApres(f);
  const dep = duDepartement(f.departement);
  const pronom = f.accord === "f" ? "Elle" : f.accord === "m" ? "Il" : f.nom;
  const collab = f.accord === "f" ? "une collaboratrice" : "un collaborateur";
  const zones: string[] = [];
  if (f.ville) zones.push(deVille(f.ville));
  if (dep && dep !== (f.ville ? deVille(f.ville) : "") && !serre) zones.push(dep);
  const nomRegion = avecRegion ? nomRegionDuDepartement(f.departement) : null;
  const zone =
    zones.length > 0
      ? ` ${zones.join(" et ")}${nomRegion ? `, dans toute la région ${nomRegion}` : ""}`
      : "";
  const exemples = listeExemples(f.slug ?? f.nom, nbExemples);
  // Ordre du discours : la Journée IA d'abord, les solutions concrètes ensuite, la formation en dernier.
  const premiere = `${f.nom} accompagne les dirigeants de TPE et de PME${zone} : tout commence par la Journée IA, qui analyse l'entreprise et en tire des solutions concrètes : ${exemples}.`;
  const identite =
    f.accord === "n"
      ? `${f.nom} fait partie de l'équipe Axion-IA.com${lieu ? ` ${lieu}` : ""}.`
      : `${pronom} est ${collab} d'Axion-IA.com${lieu ? ` ${lieu}` : ""}.`;
  const troisieme = secteurs.length > 0 ? `${pronom} connaît bien ${liste(secteurs)}.` : "";
  const formation = "La Journée IA se prolonge par la formation de l'équipe.";
  const derniere = "Écrivez à Axion-IA.com depuis cette page.";
  return [premiere, identite, troisieme, formation, derniere].filter((p) => p !== "");
}

function assembler(
  f: Lieu,
  secteurs: ReadonlyArray<string>,
  nbExemples = 3,
  serre = false,
  avecRegion = false,
): string {
  return phrases(f, secteurs, nbExemples, serre, avecRegion).join(" ");
}

/**
 * Secteurs cités (3 au plus), puis exemples : réduits un par un jusqu'à tenir dans la limite. Au moins un
 * secteur de la personne est gardé (la personnalisation tombe en dernier, après les exemples génériques) ;
 * en dernier recours, le département sort de la phrase d'ouverture (formule serrée).
 */
function composer(f: Lieu, contenu: Pick<ContenuV2, "secteurs">): string {
  const noms = contenu.secteurs.slice(0, 3).map((s) => formeSecteur(s.nom));
  let fiche = f;
  let nb = 3;
  let serre = false;
  let avecRegion = true;
  const trop = (): boolean => {
    const p = phrases(fiche, noms, nb, serre, avecRegion);
    // la région vit dans la phrase d'ouverture : c'est elle qui est plafonnée à 60 mots
    return (
      p.join(" ").length > CARACTERES_MAX ||
      (avecRegion && nbMots(p[0] ?? "") > MOTS_MAX_AVEC_REGION)
    );
  };
  while (trop()) {
    if (nb > 2) nb--;
    else if (avecRegion)
      avecRegion = false; // la région saute avant tout secteur
    else if (noms.length > 1) noms.pop();
    else if (nb > 1) nb--;
    else if (!serre) serre = true;
    else if (fiche.ville) {
      // nom de ville démesuré : la clé sort de la fiche (exactOptionalPropertyTypes), le département reste
      const { ville: _ville, ...sansVille } = fiche;
      fiche = sansVille;
    } else if (noms.length > 0) noms.pop();
    else break;
  }
  return assembler(fiche, noms, nb, serre, avecRegion);
}

/**
 * Réponse courte (280 à 450 caractères) de la page : une phrase qui dit qui, où, ce qu'Axion-IA.com fait,
 * et comment en parler. Fonction pure, appelée une fois par `ficheDepuisMembre`.
 */
export function reponseCourte(f: Lieu, contenu: Pick<ContenuV2, "secteurs">): string {
  return composer(f, contenu);
}

/**
 * Découpe la réponse courte : les noms de secteurs (propres à la personne) d'un côté, les mots fixes
 * (communs) de l'autre. La concaténation des morceaux redonne exactement le texte.
 */
export function segmenterReponse(
  texte: string,
  contenu: Pick<ContenuV2, "secteurs">,
): Array<{ texte: string; personne: boolean }> {
  const marque = " connaît bien ";
  const debut = texte.indexOf(marque);
  const morceaux: Array<{ texte: string; personne: boolean }> = [];
  let curseur = 0;
  if (debut >= 0) {
    let lecture = debut + marque.length;
    for (const s of contenu.secteurs.slice(0, 3)) {
      const forme = formeSecteur(s.nom);
      const i = texte.indexOf(forme, lecture);
      if (i < 0) continue;
      if (i > curseur) morceaux.push({ texte: texte.slice(curseur, i), personne: false });
      morceaux.push({ texte: forme, personne: true });
      curseur = lecture = i + forme.length;
    }
  }
  if (curseur < texte.length) morceaux.push({ texte: texte.slice(curseur), personne: false });
  return morceaux;
}
