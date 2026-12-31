import type * as React from "react";
import { Link } from "@/i18n/navigation";
import { villesUniques } from "@/lib/equipe/villes-uniques";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { getRegionByDepartement } from "@/content/villes/core";
import { localiserDansDepartement, nomDepartement } from "@/lib/equipe/departements";
import { codeDepartementNormal } from "@/lib/equipe/departements-limitrophes";
import { titreDeSection } from "@/lib/equipe/sections-page";
import { zoneIntervention } from "@/lib/equipe/zone-intervention";
import type { Accord } from "@/lib/equipe/types";
import { aUnContour, villesDuDepartement, type VilleDeCarte } from "./CarteDepartement";
import { CONTOURS_DEPARTEMENTS } from "./contours-departements";
import { avecMarque } from "./marque";
import { Fleche, SectionPersonne } from "./SectionPersonne";

/** Téléphone : deux listes de pastilles (département, région), six villes au plus dans chacune (les autres restent dans le HTML). */
const MAX_VILLES_MOBILE = 6;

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
  const zoneRegion = zoneIntervention({
    departement,
    ville: villeChoisie,
    afficherVille: villeChoisie !== null,
  });
  const phrase = zoneRegion
    ? `${prenom} intervient dans toute la région ${zoneRegion.regionNom}${villeChoisie ? `, dont ${villeChoisie}` : ""}, et partout en France avec Axion-IA.com.`
    : endroit
      ? `${prenom} intervient ${endroit} et partout en France avec Axion-IA.com.`
      : `${prenom} intervient partout en France avec Axion-IA.com.`;
  const lienVille = villeChoisie && v2.villeIndexee ? v2.villeIndexee : null;
  const lienRegion =
    v2.regionSlug && v2.regionNom ? { slug: v2.regionSlug, nom: v2.regionNom } : null;
  const codeDep = codeDepartementNormal(departement);
  const regionDep = codeDep ? getRegionByDepartement(codeDep) : undefined;
  const lienDepartement =
    codeDep && regionDep ? { region: regionDep.slug, code: codeDep.toLowerCase() } : null;
  const lieuCarte = villeChoisie ?? nomDepartement(departement) ?? null;
  const region = lienRegion?.nom ?? null;
  const nomDep = nomDepartement(departement) ?? null;
  const avecCarte = aUnContour(departement);
  const villes = villesUniques(villesDuDepartement(departement, villeChoisie));
  const villesRegion = zoneRegion ? villesUniques(zoneRegion.villes) : [];
  // Une ville déjà citée (avec son lien) dans les grandes villes de la région n'est pas répétée dans les communes.
  const villesPilules = villesUniques(villes, villesRegion);
  return (
    <SectionPersonne id="zone" titre={titre} fond="fond" grille="zg">
      <figure className={avecCarte ? "cz rv cz-carte" : "cz rv"} aria-hidden="true">
        {avecCarte ? (
          <>
            <CarteZone departement={departement} villes={villes} />
            {nomDep || region ? <span className="zn">{nomDep ?? region}</span> : null}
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
        <h2 id="zone-titre">{avecMarque(titre)}</h2>
        {v2.zone ? (
          <p className="cit" data-origine="personne">
            {v2.zone}
          </p>
        ) : (
          <p className="cit">{phrase}</p>
        )}
        {villesPilules.length > 0 ? (
          <ul className="zp" aria-label="Communes autour de votre entreprise">
            {villesPilules.map((v, i) => (
              <li key={v.nom} className={i >= MAX_VILLES_MOBILE ? "dbl" : undefined}>
                <span className="pil">{v.nom}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {zoneRegion && villesRegion.length > 0 ? (
          <ul className="zp" aria-label={`Grandes villes de la région ${zoneRegion.regionNom}`}>
            {villesRegion.map((v, i) => (
              <li key={v.nom} className={i >= MAX_VILLES_MOBILE ? "dbl" : undefined}>
                {v.page && v.slug ? (
                  <Link
                    className="pil"
                    href={{
                      pathname: "/implantations/[region]/[ville]",
                      params: { region: zoneRegion.regionSlug, ville: v.slug },
                    }}
                  >
                    {v.nom}
                  </Link>
                ) : (
                  <span className="pil">{v.nom}</span>
                )}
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
                <span>{avecMarque(`Axion-IA.com ${aVille(villeChoisie)}`)}</span>
                <Fleche taille={26} />
              </Link>
            </li>
          ) : null}
          {lienDepartement ? (
            <li>
              <Link
                href={{
                  pathname: "/implantations/[region]/departement/[code]",
                  params: lienDepartement,
                }}
              >
                <span>
                  {avecMarque(`Axion-IA.com ${localiserDansDepartement(codeDep) ?? ""}`.trim())}
                </span>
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
                  {avecMarque(
                    `Axion-IA.com ${enRegion({ slug: lienRegion.slug, nameFr: lienRegion.nom })}`,
                  )}
                </span>
                <Fleche taille={26} />
              </Link>
            </li>
          ) : null}
          <li>
            <Link href="/equipe">
              <span>{avecMarque("Les collaborateurs d'Axion-IA.com")}</span>
              <Fleche taille={26} />
            </Link>
          </li>
        </ul>
      </div>
    </SectionPersonne>
  );
}

/**
 * Carte de la zone (maquette) : le contour du département sur l'arche colorée, un point par ville et,
 * pour les villes à l'écart les unes des autres, une pastille qui la nomme (la ville de la personne en
 * terracotta). Positions en pourcentage du cadre : aucun JavaScript.
 */
function CarteZone({
  departement,
  villes,
}: {
  departement: string | undefined;
  villes: ReadonlyArray<VilleDeCarte>;
}) {
  const brut = (departement ?? "").trim().toUpperCase();
  const code = /^\d$/.test(brut) ? `0${brut}` : brut;
  const c = CONTOURS_DEPARTEMENTS[code];
  if (!c) return null;
  const marge = 8;
  const w = c.w + marge * 2;
  const h = c.h + marge * 2;
  const pct = (x: number, y: number) => ({
    "--x": `${(((x + marge) / w) * 100).toFixed(1)}%`,
    "--y": `${(((y + marge) / h) * 100).toFixed(1)}%`,
  });
  const cotes = ["a-r", "a-br", "a-r", "a-b"] as const;
  let rang = 0;
  // Téléphone : une étiquette trop proche d'une étiquette déjà gardée (la ville de la personne d'abord) est
  // masquée (classe `dbl`) ; son point reste. Les noms restent dans le HTML.
  const etiquettes = villes.filter((v) => v.etiquette);
  const gardees: Array<{ x: number; y: number }> = [];
  const masquees = new Set<string>();
  for (const v of [...etiquettes].sort((a, b) => Number(b.ici ?? false) - Number(a.ici ?? false))) {
    const px = ((v.x + marge) / w) * 100;
    const py = ((v.y + marge) / h) * 100;
    if (!v.ici && gardees.some((g) => Math.abs(g.x - px) < 34 && Math.abs(g.y - py) < 12))
      masquees.add(v.nom);
    else gardees.push({ x: px, y: py });
  }
  return (
    <div className="mp2">
      <svg viewBox={`${-marge} ${-marge} ${w} ${h}`} aria-hidden="true" focusable="false">
        <path
          d={c.p}
          className="fd"
          style={{ stroke: "var(--p-tendre)", strokeWidth: 11, strokeLinejoin: "round" }}
        />
        <path d={c.p} className="fs" />
      </svg>
      <ul className="pm" aria-hidden="true">
        {villes.map((v) => (
          <li key={`d-${v.nom}`} className="d" style={pct(v.x, v.y) as React.CSSProperties} />
        ))}
        {villes
          .filter((v) => v.etiquette)
          .map((v) => (
            <li
              key={v.nom}
              className={`${v.ici ? "a-l ici" : (cotes[rang++ % cotes.length] ?? "a-r")}${masquees.has(v.nom) ? "\x20dbl" : ""}`}
              style={pct(v.x, v.y) as React.CSSProperties}
            >
              {v.nom}
            </li>
          ))}
      </ul>
    </div>
  );
}
