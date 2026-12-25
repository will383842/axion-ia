/**
 * Page département v2027 (`/fr/implantations/[region]/departement/[code]`), corps SERVEUR : aucun JavaScript
 * client hors celui de la carte de France commune. Page conçue sans maquette (accord de Will du 22/12/2026).
 *
 * Idée visuelle : « la plaque du département ». Le numéro du département, géant, sur un aplat brique qui sort
 * de la grille ; son contour découpé posé dessus ; le même numéro revient en petites plaques pour les
 * départements voisins. Aucune autre page ne porte ce numéro géant.
 *
 * Tout ce que la page AFFICHE est calculé par `page.tsx` (collaborateurs, zone voisine, villes, voisins,
 * fil d'Ariane, JSON-LD) et reçu en propriétés : seule la présentation vit ici. Le h1, la phrase-réponse, les
 * liens internes et le JSON-LD sont ceux de l'ancienne page, mot pour mot.
 * Carte de France : `CarteFranceUnique`, la carte du reste du site, appelée sans la modifier.
 * CSS : `public/refonte/pages/departement.css` (fichier statique, sous `.p27`).
 */
import Link from "next/link";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { proprietesUsage } from "@/components/carte-france/usages";
import { CarteDepartement, aUnContour } from "@/components/equipe/CarteDepartement";
import { CartesCollaborateurs } from "@/components/equipe/CartesCollaborateurs";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CadreSansMaquette } from "@/components/pages-2027/sans-maquette/Cadre";
import { getVillesCoreByDepartement } from "@/content/villes/core";
import { duDepartement, localiserDansDepartement } from "@/lib/equipe/departements";
import { projeter } from "@/lib/equipe/geo";
import type { CollaborateurZone } from "@/lib/equipe/zone";

import { PARCOURS, PREFIXE_H1, STATUT, TEXTES } from "./contenu-2027";
import { IconeParcours, PictoEpingle, Trajectoire } from "./visuels";

export const CLE_PAGE = "departement" as const;

const adresse = (href: string): string => `/fr${href}`;

export interface PropsCorpsDepartement {
  code: string;
  nom: string;
  titre: string;
  phrase: string;
  region: { slug: string; nameFr: string };
  liste: ReadonlyArray<CollaborateurZone>;
  proches: ReadonlyArray<CollaborateurZone>;
  arrives: ReadonlyArray<{ slug: string; prenom: string; ville?: string | null }>;
  villes: ReadonlyArray<{ slug: string; nameFr: string; region: string }>;
  limitrophes: ReadonlyArray<{ code: string; nom: string; regionSlug: string }>;
  filAriane: ReadonlyArray<{ href: string; label: string }>;
  jsonLd: ReadonlyArray<Record<string, unknown>>;
}

/** Position du département sur la carte de France : moyenne de ses communes connues (métropole seulement). */
function positionSurLaCarte(code: string): { x: number; y: number } | null {
  const villes = getVillesCoreByDepartement(code);
  if (villes.length === 0) return null;
  const lat = villes.reduce((s, v) => s + v.geo.lat, 0) / villes.length;
  const lon = villes.reduce((s, v) => s + v.geo.lon, 0) / villes.length;
  const p = projeter(lat, lon);
  return p ? { x: p.x, y: p.y } : null;
}

export function CorpsDepartement2027(p: PropsCorpsDepartement) {
  const sansPersonne = p.liste.length === 0;
  const lieu = localiserDansDepartement(p.code);
  // Le h1 reste celui de l'ancienne page, mot pour mot ; seul le lieu passe en italique d'accent.
  const h1 =
    lieu && p.titre === `${PREFIXE_H1}${lieu}` ? { avant: PREFIXE_H1, accent: lieu } : p.titre;
  const ici = positionSurLaCarte(p.code);
  const carte = proprietesUsage({ usage: "regions" });
  const contour = aUnContour(p.code);

  return (
    <CadreSansMaquette cle={CLE_PAGE}>
      <JsonLdGraph schemas={[...p.jsonLd]} />

      {/* 1. Premier écran (B1, héros à aplat débordant) : la plaque du département. */}
      <section className="dpt-hero" aria-labelledby="dep-titre">
        <div className="p27-in dpt-hero-g">
          <div className="dpt-hero-t">
            <nav className="p27-fil dpt-fil" aria-label="Fil d'Ariane">
              <ol>
                <li>
                  <Link href="/fr" prefetch={false}>
                    Accueil
                  </Link>
                </li>
                {p.filAriane.map((f, i) => (
                  <li key={f.href} aria-current={i === p.filAriane.length - 1 ? "page" : undefined}>
                    {i === p.filAriane.length - 1 ? (
                      f.label
                    ) : (
                      <Link href={adresse(f.href)} prefetch={false}>
                        {f.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
            <p className="dpt-kick">
              <PictoEpingle />
              {p.region.nameFr}
            </p>
            <Titre niveau={1} id="dep-titre" texte={h1} />
            <p className="dpt-reponse" data-reponse data-en-bref>
              {p.phrase}
            </p>
            <div className="dpt-actions">
              <BoutonAppel depuis={`departement-${p.code.toLowerCase()}-haut`} />
              <a className="dpt-lien" href="#dep-liste">
                {sansPersonne ? TEXTES.voirProches : TEXTES.voirEquipe}
              </a>
            </div>
          </div>

          <div className="dpt-plaque" aria-hidden="true">
            <span className="dpt-num">{p.code}</span>
            {contour ? (
              <CarteDepartement departement={p.code} etiquettes={false} classe="dpt-contour" />
            ) : null}
            <span className="dpt-cachet">
              <b>{TEXTES.cachetHaut}</b>
              {TEXTES.cachetBas}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Les personnes (B9) : mêmes cartes que le reste du site, mêmes liens vers les fiches. */}
      <section className="p27-sec p27-sec--sable dpt-gens" aria-labelledby="dep-liste">
        <div className="p27-in">
          <div className="dpt-gens-tete">
            <h2 id="dep-liste" className="p27-h p27-h--2">
              {sansPersonne ? "Les plus proches de vous" : "Les collaborateurs du département"}
            </h2>
            {p.liste.length > 0 ? (
              <p className="dpt-compte" aria-hidden="true">
                <b>{p.liste.length}</b>
                <span>{p.nom}</span>
              </p>
            ) : null}
          </div>
          {p.liste.length > 0 ? (
            <div className="dpt-cartes">
              <CartesCollaborateurs liste={p.liste} />
            </div>
          ) : null}
          {p.proches.length > 0 ? (
            <div className="dpt-cartes dpt-cartes--proches">
              <p className="dpt-voisine">
                Un collaborateur ou une collaboratrice Axion-IA.com de la zone voisine vous répond.
              </p>
              <CartesCollaborateurs liste={p.proches} />
            </div>
          ) : null}
          {p.arrives.length > 0 ? (
            <div className="dpt-arrives" data-provisoires>
              <h3>Ont rejoint l&rsquo;équipe récemment</h3>
              <ul className="dpt-puces">
                {p.arrives.map((a) => (
                  <li key={a.slug}>
                    <Link href={adresse(`/equipe/${a.slug}`)} prefetch={false}>
                      {a.ville ? `${a.prenom}, ${a.ville}` : a.prenom}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {sansPersonne && p.proches.length === 0 ? (
            <div className="dpt-vide">
              <span className="dpt-vide-num" aria-hidden="true">
                {p.code}
              </span>
              <p>{TEXTES.vide}</p>
              <Link href={adresse("/equipe")} prefetch={false} className="dpt-lien">
                Voir tous les collaborateurs Axion-IA.com
              </Link>
            </div>
          ) : null}
        </div>
      </section>

      {/* 3. Ce qui se passe (B13, schéma de parcours à trois nœuds). */}
      <section className="p27-sec dpt-parcours" aria-labelledby="dep-parcours">
        <div className="p27-in">
          <Titre niveau={2} id="dep-parcours" texte={PARCOURS.titre} />
          <div className="dpt-noeuds-box">
            <Trajectoire />
            <ol className="dpt-noeuds">
              {PARCOURS.noeuds.map((n, i) => (
                <li key={n.titre}>
                  <span className="dpt-disque" aria-hidden="true">
                    <IconeParcours rang={i} />
                  </span>
                  <h3>{n.titre}</h3>
                  <p>{n.texte}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 4. La carte de France du site (B11), posée telle quelle sur encre : ici, et partout en France. */}
      <section className="dpt-carte" aria-labelledby="dep-carte">
        <div className="p27-in">
          <div className="dpt-carte-tete">
            <Titre niveau={2} id="dep-carte" texte={TEXTES.titreCarte} />
            <p>{TEXTES.appuiCarte}</p>
          </div>
          <CarteFranceUnique
            {...carte}
            titre={`Carte de France : ${p.nom} et les treize régions`}
            fond="transparent"
            ici={ici ? { ...ici, etiquette: p.nom } : null}
          />
        </div>
      </section>

      {/* 5. Autour du département (maillage : région, départements voisins, villes ; mêmes liens qu'avant). */}
      <nav className="p27-sec p27-sec--peche dpt-autour" aria-labelledby="dep-autour">
        <div className="p27-in">
          <h2 id="dep-autour" className="p27-h p27-h--2">
            {TEXTES.autour} <em className="p27-acc">{duDepartement(p.code) ?? p.nom}</em>
          </h2>
          <div className="dpt-bento">
            <Link
              className="dpt-region"
              href={adresse(`/implantations/${p.region.slug}`)}
              prefetch={false}
            >
              <span className="dpt-region-s">{TEXTES.laRegion}</span>
              <strong>{`Région ${p.region.nameFr}`}</strong>
            </Link>
            {p.limitrophes.length > 0 ? (
              <div className="dpt-bloc">
                <h3>{TEXTES.voisins}</h3>
                <ul className="dpt-plaques">
                  {p.limitrophes.map((d) => (
                    <li key={d.code}>
                      <Link
                        href={adresse(
                          `/implantations/${d.regionSlug}/departement/${d.code.toLowerCase()}`,
                        )}
                        prefetch={false}
                      >
                        <i aria-hidden="true">{d.code}</i>
                        {d.nom}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {p.villes.length > 0 ? (
              <div className="dpt-bloc dpt-bloc--villes">
                <h3>{TEXTES.villes}</h3>
                <ul className="dpt-puces">
                  {p.villes.map((v) => (
                    <li key={v.slug}>
                      <Link href={adresse(`/implantations/${v.region}/${v.slug}`)} prefetch={false}>
                        {v.nameFr}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </nav>

      {/* 6. Appel (B15, carte inclinée) puis note de statut (B20). */}
      <section className="p27-sec dpt-fin" aria-labelledby="dep-fin">
        <div className="p27-in">
          <div className="dpt-appel">
            <Titre niveau={2} id="dep-fin" texte={TEXTES.titreAppel} />
            <p>{TEXTES.appuiAppel}</p>
            <BoutonAppel
              depuis={`departement-${p.code.toLowerCase()}-bas`}
              classe="p27-btn dpt-btn-encre"
            />
            <Link href={adresse("/contact")} prefetch={false} className="dpt-lien dpt-lien--encre">
              Une question ? Nous écrire
            </Link>
          </div>
          <p className="dpt-statut">{STATUT}</p>
        </div>
      </section>
    </CadreSansMaquette>
  );
}
