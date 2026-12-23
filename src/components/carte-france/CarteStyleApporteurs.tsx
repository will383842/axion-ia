// Adaptateur de la carte « Qui est dans votre région ? » (page apporteurs, refonte 2027) : les mêmes propriétés
// qu'avant, traduites vers LA carte unique (`CarteFranceUnique`, fond sombre). Aucun dessin ici.
import { CarteFranceUnique } from "./CarteFranceUnique";
import type { EncartOutreMer, ItemListeCarte } from "./types";

export interface Repere {
  slug: string;
  x: number;
  y: number;
  present: boolean;
  /** Texte de l'infobulle (<title>). */
  libelle: string;
}

export interface Pastille {
  slug: string;
  nom: string;
  /** `present` : pleine ● ; `libre` : bordure pointillée ○ ; `neutre` : simple lien, aucune affirmation. */
  etat: "present" | "libre" | "neutre";
  /** Absent = pastille non cliquable (page apporteurs). */
  href?: string;
  /** Texte réservé aux lecteurs d'écran (ex. « : déjà présent »). */
  precision?: string;
}

export interface PersonnePastille {
  slug: string;
  texte: string;
  href: string;
}

export interface TerritoireCarte {
  code: string;
  nom: string;
  silhouette: string;
  href: string;
  present: boolean;
}

interface Props {
  ariaLabel: string;
  reperes: ReadonlyArray<Repere>;
  pastilles: ReadonlyArray<Pastille>;
  personnes: ReadonlyArray<PersonnePastille>;
  /** Légende « ● Déjà présent · ○ Place libre », seulement quand l'usage a du sens. */
  legende?: boolean;
  /** Texte quand `personnes` est vide (omis si `undefined`). */
  texteVide?: string;
  territoires?: ReadonlyArray<TerritoireCarte>;
  /** Grande carte centrée dans sa section (pages v2027) ; sans cela, taille de la page apporteurs. */
  grande?: boolean;
  /** Conservé pour compatibilité : l'échelle de texte est celle de la carte unique. */
  tailleTexte?: string;
  libelleListe?: string;
  attributs?: Record<string, string>;
}

export function CarteStyleApporteurs({
  ariaLabel,
  reperes,
  pastilles,
  personnes,
  legende = false,
  texteVide,
  territoires,
  grande = false,
  libelleListe = "Régions",
  attributs,
}: Props) {
  const liste: ItemListeCarte[] = pastilles.map((p) => ({
    id: p.slug,
    texte: p.nom,
    etat: p.etat,
    ...(p.href ? { href: p.href } : {}),
    ...(p.precision ? { precision: p.precision } : {}),
  }));
  const gens: ItemListeCarte[] = personnes.map((p) => ({
    id: p.slug,
    texte: p.texte,
    href: p.href,
    etat: "neutre",
  }));
  const outreMer: EncartOutreMer[] = (territoires ?? []).map((t) => ({ ...t }));
  return (
    <CarteFranceUnique
      titre={ariaLabel}
      reperes={reperes.map((r) => ({
        id: r.slug,
        x: r.x,
        y: r.y,
        libelle: r.libelle,
        etat: r.present ? "present" : "libre",
      }))}
      listes={[
        { libelle: libelleListe, items: liste },
        { libelle: "Collaborateurs présents", items: gens },
      ]}
      outreMer={outreMer}
      taille={grande ? "grande" : "petite"}
      legende={
        legende
          ? [
              { libelle: "Déjà présent", couleur: "var(--s, var(--color-pep-or))" },
              { libelle: "Place libre", couleur: "none" },
            ]
          : []
      }
      enPlus={
        gens.length === 0 && texteVide ? (
          <p className="mt-4 text-base text-[var(--color-mocha-fg-muted)]">{texteVide}</p>
        ) : null
      }
      attributs={{ "data-carte-regions": "", ...attributs }}
    />
  );
}
