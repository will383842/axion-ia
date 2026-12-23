/**
 * Contenu propre à la personne sur sa page générique (LOCAL-4, 4.3) : composition PURE, aucun accès base.
 *
 * Entrée : le prénom, l'adresse de la page, le département et les clés de secteurs de la fiche locale publiée.
 * Sortie : une introduction (au moins 4 tournures, choisie selon l'adresse), 3 secteurs (au plus) choisis et
 * ordonnés selon l'adresse, chacun avec un usage de l'IA tiré de `SECTOR_IA_OPPORTUNITIES`, et un lien vers la
 * page du département. Aucun chiffre, aucun extrait de la fiche. Rien ne dit que la personne est spécialiste de
 * ces secteurs : la page décrit le département, pas la personne.
 */
import { SECTOR_IA_OPPORTUNITIES } from "@/content/ville-tissu-data";
import { localiserDansDepartement } from "@/lib/equipe/departements";
import { cleSecteurDepuisLibelle } from "@/server/equipe/fiche-departement/schema";

export const NB_SECTEURS_GENERIQUE = 3;
export const LIBELLE_LIEN_DEPARTEMENT = "Les chiffres du département";

export interface SecteurGenerique {
  libelle: string;
  usage: string;
}

export interface ContenuGeneriqueLocal {
  titre: string;
  introduction: string;
  secteurs: SecteurGenerique[];
  lienLibelle: string;
}

/** Empreinte stable (FNV-1a 32 bits) d'une adresse : même adresse, même choix, à chaque rendu. */
export function empreinteSlug(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const INTRODUCTIONS: ReadonlyArray<(prenom: string, lieu: string) => string> = [
  (p, l) =>
    `${p}, Collaborateur d'Axion-IA.com, est présent ${l}. Voici des secteurs qui y comptent, chacun avec un usage possible de l'IA.`,
  (p, l) =>
    `Avec ${p}, Collaborateur d'Axion-IA.com, la page s'ouvre sur des secteurs d'activité de ce territoire ${l} et sur ce que l'IA peut y changer.`,
  (p, l) =>
    `Pour qui cherche à comprendre le tissu économique ${l}, voici trois secteurs, présentés ici avec ${p}, Collaborateur d'Axion-IA.com.`,
  (p, l) =>
    `${p} rejoint le réseau d'Axion-IA.com ${l}. Trois secteurs de la zone, et pour chacun une piste concrète d'usage de l'IA.`,
  (p, l) =>
    `Des entreprises de tous les secteurs existent ${l}. En voici trois, avec un exemple d'usage de l'IA, à découvrir avec ${p}, Collaborateur d'Axion-IA.com.`,
];

export const NB_INTRODUCTIONS = INTRODUCTIONS.length;

function secteurDepuisCle(cle: string) {
  return SECTOR_IA_OPPORTUNITIES.find((s) => cleSecteurDepuisLibelle(s.labelFr) === cle);
}

/**
 * `null` si la fiche ne donne pas au moins 2 secteurs connus : la page reste alors celle d'aujourd'hui.
 * Les secteurs sont d'abord dédoublés, triés par clé (ordre stable), puis tournés et choisis selon l'adresse :
 * deux adresses d'un même département obtiennent en général un choix et un ordre différents.
 */
export function construireContenuGeneriqueLocal(entree: {
  slug: string;
  prenom: string;
  code: string;
  clesSecteurs: readonly string[];
}): ContenuGeneriqueLocal | null {
  const lieu = localiserDansDepartement(entree.code);
  const prenom = entree.prenom.trim();
  if (!lieu || !prenom) return null;

  const cles = [...new Set(entree.clesSecteurs)].filter((c) => secteurDepuisCle(c)).sort();
  if (cles.length < 2) return null;

  const h = empreinteSlug(entree.slug);
  const depart = h % cles.length;
  const sens = (h >>> 8) % 2 === 0 ? 1 : -1;
  const choisies: string[] = [];
  for (let i = 0; i < Math.min(NB_SECTEURS_GENERIQUE, cles.length); i++) {
    choisies.push(cles[(((depart + sens * i) % cles.length) + cles.length) % cles.length]!);
  }

  const secteurs = choisies.map((c) => {
    const s = secteurDepuisCle(c)!;
    return { libelle: s.labelFr, usage: s.opportunityFr };
  });

  return {
    titre: `Des secteurs ${lieu}`,
    introduction: INTRODUCTIONS[(h >>> 16) % INTRODUCTIONS.length]!(prenom, lieu),
    secteurs,
    lienLibelle: LIBELLE_LIEN_DEPARTEMENT,
  };
}
