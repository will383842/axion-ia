/**
 * N8 — fil d'Ariane de la banque d'images : UNE liste, deux usages (le fil visible
 * et le JSON-LD du hub), donc des libellés identiques par construction.
 *
 * Niveaux : Accueil > Banque d'images [> vue filtrée].
 * Règle des adresses : aucun `item` ne porte de `?`, sauf le dernier d'une vue
 * filtrée, qui est alors l'adresse CANONIQUE de la page (jamais une adresse à
 * paramètres qui ne serait pas la canonique).
 */
export interface NiveauFilGalerie {
  readonly name: string;
  readonly url: string;
}

interface EntreeFilGalerie {
  readonly locale: "fr" | "en";
  readonly siteUrl: string;
  /** Libellé de la vue filtrée (thème, région, rubrique), `null` sans filtre. */
  readonly niveau3: string | null;
  /** Adresse canonique de la page servie (avec ses paramètres éventuels). */
  readonly canonique: string;
}

export function filGalerie({
  locale,
  siteUrl,
  niveau3,
  canonique,
}: EntreeFilGalerie): ReadonlyArray<NiveauFilGalerie> {
  return [
    { name: locale === "fr" ? "Accueil" : "Home", url: `${siteUrl}/${locale}` },
    {
      name: locale === "fr" ? "Banque d'images" : "Image bank",
      url: `${siteUrl}/${locale}/galerie`,
    },
    ...(niveau3 ? [{ name: niveau3, url: canonique }] : []),
  ];
}
