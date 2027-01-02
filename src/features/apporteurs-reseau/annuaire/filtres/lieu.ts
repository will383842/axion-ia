/**
 * « Où ? » : ce que la personne écrit (ville, code postal, nom ou numéro de département) devient une
 * commune, un département, une courte liste à choisir, ou rien. Lu des données livrées, sans appel.
 */
import "server-only";

import {
  departementDepuisAdresse,
  departementDuCodePostal,
} from "@/lib/equipe/departement-depuis-adresse";
import { nomDepartementSansArticle, NOMS_DEPARTEMENTS } from "@/lib/equipe/departements";

import { normaliser, proposerCommunes, type CommuneProposee } from "./communes";

const SAISIE_MAX = 80;

export type Ville = { genre: "ville"; code: string; nom: string; departement: string };
export type Departement = { genre: "departement"; code: string; nom: string };
export type Lieu =
  | { genre: "vide" }
  | { genre: "inconnu" }
  | { genre: "plusieurs"; choix: (Ville | Departement)[] }
  | Ville
  | Departement;

const INCONNU = { genre: "inconnu" } as const;

const ville = ({ codeInsee, nom, departement }: CommuneProposee): Ville => ({
  genre: "ville",
  code: codeInsee,
  nom,
  departement,
});

function departement(code: string): Departement | null {
  const nom = Object.hasOwn(NOMS_DEPARTEMENTS, code) ? nomDepartementSansArticle(code) : null;
  return nom ? { genre: "departement", code, nom } : null;
}

/** Ce qu'on remet dans le champ « Où ? » : relu, il désigne ce lieu et lui seul. */
export function valeurDuLieu(l: Ville | Departement): string {
  return l.genre === "ville" ? `${l.nom} (${l.departement})` : `${l.nom} (département ${l.code})`;
}

const unSeulOuChoix = (choix: (Ville | Departement)[]): Lieu =>
  choix.length === 0 ? INCONNU : choix.length === 1 ? choix[0]! : { genre: "plusieurs", choix };

/** Paris, Lyon, Marseille : le code postal d'un arrondissement désigne l'arrondissement. */
function sansLaVilleDesArrondissements(villes: Ville[]): Ville[] {
  const arrondies = new Set(
    villes.flatMap((v) => /^(.+) \d+(?:er|e) Arrondissement$/.exec(v.nom)?.[1] ?? []),
  );
  return villes.filter((v) => !arrondies.has(v.nom));
}

export function resoudreLieu(saisie: string): Lieu {
  const texte = saisie.trim();
  if (!texte) return { genre: "vide" };
  if (texte.length > SAISIE_MAX) return INCONNU;

  const precise = /^(.+?)\s*\((département )?(\d{2,3}|2[AB])\)$/i.exec(texte);
  if (precise) {
    const [, nom = "", estDepartement, code = ""] = precise;
    if (estDepartement) return departement(code.toUpperCase()) ?? INCONNU;
    const cle = normaliser(nom);
    return unSeulOuChoix(
      proposerCommunes(nom)
        .filter((c) => c.departement === code.toUpperCase() && normaliser(c.nom) === cle)
        .map(ville),
    );
  }
  if (/^([0-9]{1,3}|2[AB])$/i.test(texte))
    return departement(texte.toUpperCase().padStart(2, "0")) ?? INCONNU;
  const proposees = proposerCommunes(texte).map(ville);
  if (/^[0-9]+$/.test(texte)) return unSeulOuChoix(sansLaVilleDesArrondissements(proposees));

  const cle = normaliser(texte);
  const exactes = proposees.filter((v) => normaliser(v.nom) === cle);
  const code = Object.keys(NOMS_DEPARTEMENTS).find(
    (d) => normaliser(nomDepartementSansArticle(d) ?? "") === cle,
  );
  // Paris, la ville et le département, c'est le même endroit.
  const dep = code && !exactes.some((v) => v.code === "75056") ? departement(code) : null;
  if (exactes.length === 0 && !dep) return unSeulOuChoix(proposees);
  return unSeulOuChoix([...exactes, ...(dep ? [dep] : [])]);
}

/** La commune de son adresse, seulement si une seule est possible ; sinon `null`. */
export function communeDeLAdresse(adresse: string | null | undefined): Ville | null {
  const dep = departementDepuisAdresse(adresse);
  if (!adresse || !dep) return null;
  const trouvees = new Map<string, Ville>();
  for (const [, cp = "", suite = ""] of adresse.matchAll(/(?<!\d)(\d{5})(?!\d)([^,;\d]*)/g)) {
    if (departementDuCodePostal(cp) !== dep) continue;
    const communes = proposerCommunes(cp).map(ville);
    const cle = normaliser(suite.replace(/\b(bp|cs|cedex|france)\b.*$/i, ""));
    const nommees = communes.filter((c) => normaliser(c.nom) === cle);
    // Un code postal à une seule commune la désigne, même si l'adresse nomme un lieu-dit.
    const retenues = nommees.length > 0 ? nommees : communes.length === 1 ? communes : [];
    for (const c of retenues) trouvees.set(c.code, c);
  }
  return trouvees.size === 1 ? [...trouvees.values()][0]! : null;
}
