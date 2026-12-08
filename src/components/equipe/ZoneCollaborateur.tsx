import { Link } from "@/i18n/navigation";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { localiserDansDepartement, nomDepartement } from "@/lib/equipe/departements";
import { titreDeSection } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";
import { aUnContour, CarteDepartement, villesDuDepartement } from "./CarteDepartement";
import { Fleche, SectionPersonne } from "./SectionPersonne";

/**
 * « Où {Prénom} intervient habituellement » : ancrage local et maillage interne.
 * Composant serveur. Toujours rendu (les liens servent même sans réponse). Un lien de ville
 * n'existe que si la ville est indexée ET choisie par la personne (`v2.villeIndexee`) ; sans
 * choix de ville, aucun nom de ville n'apparaît.
 */
export function ZoneCollaborateur({
  prenom,
  accord,
  ville,
  departement,
  v2,
}: {
  prenom: string;
  accord: Accord;
  /** Ville choisie par la personne ; absente sinon. */
  ville?: string | undefined;
  departement?: string | undefined;
  v2: ContenuV2;
}) {
  const titre = titreDeSection("zone", prenom, accord);
  const villeChoisie = ville && ville.trim() !== "" ? ville.trim() : null;
  const endroit = villeChoisie
    ? aVille(villeChoisie)
    : (localiserDansDepartement(departement) ?? null);
  const phrase = endroit
    ? `${prenom} intervient ${endroit} et partout en France avec Axion-IA.com.`
    : `${prenom} intervient partout en France avec Axion-IA.com.`;
  const lienVille = villeChoisie && v2.villeIndexee ? v2.villeIndexee : null;
  const lienRegion =
    v2.regionSlug && v2.regionNom ? { slug: v2.regionSlug, nom: v2.regionNom } : null;
  const lieuCarte = villeChoisie ?? nomDepartement(departement) ?? null;
  const region = lienRegion?.nom ?? null;
  const avecCarte = aUnContour(departement);
  const villes = villesDuDepartement(departement, villeChoisie);
  return (
    <SectionPersonne id="zone" titre={titre} fond="fond" grille="zg">
      <figure className={avecCarte ? "cz rv cz-carte" : "cz rv"} aria-hidden="true">
        {avecCarte ? (
          <>
            <CarteDepartement departement={departement} villes={villes} />
            {region ? <span className="zn">{region}</span> : null}
          </>
        ) : (
          <>
            <svg className="cz-pin" viewBox="0 0 36 36" width="64" height="64" focusable="false">
              <use href="#m-pin" />
            </svg>
            {lieuCarte ? <span className="cz-lieu">{lieuCarte}</span> : null}
            {region ? <span className="zn">{region}</span> : null}
          </>
        )}
      </figure>
      <div className="rv">
        <h2 id="zone-titre">{titre}</h2>
        {v2.zone ? (
          <p className="cit" data-origine="personne">
            {v2.zone}
          </p>
        ) : (
          <p className="cit">{phrase}</p>
        )}
        {villes.length > 0 ? (
          <ul className="zp" aria-label="Communes autour de chez vous">
            {villes.map((v) => (
              <li key={v.nom}>
                <span className="pil">{v.nom}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <ul className="ll">
          {lienVille && villeChoisie ? (
            <li>
              <Link
                href={{
                  pathname: "/implantations/[region]/[ville]",
                  params: { region: lienVille.regionSlug, ville: lienVille.slug },
                }}
              >
                <span>Axion-IA.com {aVille(villeChoisie)}</span>
                <Fleche taille={26} />
              </Link>
            </li>
          ) : null}
          {lienRegion ? (
            <li>
              <Link
                href={{
                  pathname: "/implantations/[region]",
                  params: { region: lienRegion.slug },
                }}
              >
                <span>
                  Axion-IA.com {enRegion({ slug: lienRegion.slug, nameFr: lienRegion.nom })}
                </span>
                <Fleche taille={26} />
              </Link>
            </li>
          ) : null}
          <li>
            <Link href="/equipe">
              <span>Les collaborateurs d&apos;Axion-IA.com</span>
              <Fleche taille={26} />
            </Link>
          </li>
        </ul>
      </div>
    </SectionPersonne>
  );
}
