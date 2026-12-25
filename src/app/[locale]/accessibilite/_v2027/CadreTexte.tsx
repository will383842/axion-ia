/**
 * Cadre v2027 des pages de texte qui n'entrent pas dans le gabarit légal (accessibilité, sous-processeurs) :
 * même bandeau d'ouverture, même fil d'Ariane, mêmes jetons et même feuille (`legal.css`, complétée de `texte.css`)
 * que `CorpsLegal2027`, avec un corps libre en `children`.
 *
 * RÈGLE D'OR : aucun texte de page n'est écrit ici. Titre, accroche, date, rubriques et liens « Voir aussi »
 * arrivent tels quels de la page ; seule la mise en page change. Pas d'appel final ni de décompte de lecture :
 * ce serait ajouter des mots que la page n'a pas aujourd'hui.
 *
 * Serveur seulement, sans JavaScript client.
 */
import type { ReactNode } from "react";
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { PageRefonte } from "@/lib/refonte/pages";

export interface PropsCadreTexte {
  cle: PageRefonte;
  /** Étiquette posée au-dessus du titre (celle de la page actuelle). */
  chip: string;
  title: string;
  titleEm?: string;
  intro: string;
  /** « En bref » citable (`data-en-bref`), affiché sous l'accroche. Sans lui, l'accroche porte la marque. */
  enBref?: string | undefined;
  /** La page pose elle-même son bloc `data-en-bref` dans ses `children`. */
  brefDansCorps?: boolean;
  /** Nom de la page dans le fil d'Ariane et chemin sans locale. */
  nomFil: string;
  chemin: string;
  /** Ligne de date sous l'accroche, rendue telle quelle. */
  maj?: ReactNode;
  jsonLd?: ReadonlyArray<Record<string, unknown> | null | undefined | false>;
  voirAussi?: ReadonlyArray<{ href: string; label: string }>;
  libelleVoirAussi: string;
  libelleTexte: string;
  /** Corps en bandes pleine largeur : les `children` apportent leurs propres sections. */
  large?: boolean;
  /** Sommaire en colonne (ancres des rubriques), pour un texte long. Les intitulés sont ceux des rubriques. */
  sommaire?: { libelle: string; liens: ReadonlyArray<{ id: string; titre: string }> };
  children: ReactNode;
}

export function CadreTexte2027({
  cle,
  chip,
  title,
  titleEm,
  intro,
  enBref,
  brefDansCorps = false,
  nomFil,
  chemin,
  maj,
  jsonLd,
  voirAussi,
  libelleVoirAussi,
  libelleTexte,
  large = false,
  sommaire,
  children,
}: PropsCadreTexte) {
  return (
    <CadrePage2027 cle={cle}>
      <FeuillePage2027 cle="legal" />
      <FeuillePage2027 cle="texte" />
      {jsonLd && jsonLd.length > 0 ? <JsonLd graphe={jsonLd} /> : null}
      <section className="l-hero" aria-labelledby="t-h1">
        <div className="p27-in l-hero-g t-seul">
          <div className="l-hero-tx">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: nomFil, href: chemin },
              ]}
            />
            <p className="l-chip">{chip}</p>
            <Titre
              id="t-h1"
              niveau={1}
              texte={titleEm ? { avant: `${title} `, accent: titleEm } : title}
            />
            <p className="l-intro" data-en-bref={enBref || brefDansCorps ? undefined : true}>
              {intro}
            </p>
            {enBref ? (
              <p className="l-intro" data-en-bref>
                {enBref}
              </p>
            ) : null}
            {maj ? <p className="t-maj">{maj}</p> : null}
          </div>
        </div>
      </section>

      {large ? (
        children
      ) : (
        <section className="l-corps" aria-label={libelleTexte}>
          {sommaire ? (
            <div className="p27-in l-2c">
              <aside className="l-toc">
                <details>
                  <summary>
                    <span>{sommaire.libelle}</span>
                    <span className="pl" aria-hidden="true" />
                  </summary>
                  <nav aria-label={sommaire.libelle}>
                    <ol>
                      {sommaire.liens.map((l) => (
                        <li key={l.id}>
                          <a href={`#${l.id}`}>{l.titre}</a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                </details>
              </aside>
              <div className="l-col">{children}</div>
            </div>
          ) : (
            <div className="p27-in l-1c">{children}</div>
          )}
        </section>
      )}

      {voirAussi && voirAussi.length > 0 ? (
        <section className="l-voir" aria-label={libelleVoirAussi}>
          <div className="p27-in l-voir-g">
            <nav aria-label={libelleVoirAussi}>
              <p className="l-voir-t">{libelleVoirAussi}</p>
              <ul className="l-lies">
                {voirAussi.map((l) => (
                  <li key={l.href}>
                    <Link href={`/fr${l.href}`} prefetch={false}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </section>
      ) : null}
    </CadrePage2027>
  );
}

/** Rubrique repliable au téléphone, dépliée dès 768 px (texte toujours dans le HTML) : même balisage que `CorpsLegal2027`. */
export function RubriqueTexte({
  id,
  rang,
  titre,
  children,
}: {
  id: string;
  rang: number;
  titre: string;
  children: ReactNode;
}) {
  return (
    <section className="l-sec" id={id}>
      <details>
        <summary>
          <span className="nb" aria-hidden="true">
            {rang}
          </span>
          <h2>{titre}</h2>
          <span className="pl" aria-hidden="true" />
        </summary>
        <div className="l-txt">{children}</div>
      </details>
    </section>
  );
}
