import Link from "next/link";
import type { ReactNode } from "react";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Picto2027, type NomPicto } from "../../_v2027/Pictos";

/**
 * Premier écran de la fiche d'un mot (passe qualité du 22/12/2026). Idée visuelle propre à la page : la FICHE DE
 * DICTIONNAIRE. La définition citable n'est plus un paragraphe sous le titre : elle est le visuel, posée sur une
 * fiche bristol inclinée, avec son onglet de famille, son cachet et ses autres noms.
 * Titre, fiche et bouton tiennent ensemble dans 1440 × 900 et dans 390 × 844.
 */
export function HerosFiche2027({
  slug,
  terme,
  titre,
  definition,
  famille,
  ancreFamille,
  picto,
  rang,
  total,
  alias,
  maj,
}: {
  slug: string;
  terme: string;
  /** Titre complet (« <terme> : définition simple ») : le terme est repris tel quel, la fin passe en accent. */
  titre: string;
  definition: string;
  famille: string;
  ancreFamille: string;
  picto: NomPicto;
  rang: number;
  total: number;
  alias: readonly string[];
  maj: ReactNode;
}) {
  const fin = " : définition simple";
  const debut = titre.endsWith(fin) ? titre.slice(0, -fin.length) : titre;
  return (
    <section aria-labelledby="hero-heading" className="gf-hero">
      <div className="p27-in gf-g">
        <div className="gf-t">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Glossaire", href: "/glossaire" },
              { nom: terme, href: `/glossaire/${slug}` },
            ]}
          />
          <Link className="gf-retour" href="/fr/glossaire" prefetch={false}>
            ‹ Glossaire
          </Link>
          <h1 id="hero-heading" className="p27-h p27-h--1">
            {debut}
            {titre.endsWith(fin) ? (
              <>
                {"\u00a0: "}
                <em className="p27-acc">définition simple</em>
              </>
            ) : null}
          </h1>
          <p className="gf-appui">Le mot expliqué sans jargon, avec un exemple en entreprise.</p>
          <div className="gf-act">
            <BoutonAppel depuis="glossaire-fiche" />
            <a className="gf-suite" href="#comprendre">
              Voir l’exemple en entreprise <span aria-hidden="true">↓</span>
            </a>
          </div>
          <p className="gf-maj">{maj}</p>
        </div>
        <div className="gf-v">
          <span className="gf-dos" aria-hidden="true" />
          <div className="gf-carte" data-aeo="glossary-definition">
            <Link className="gf-onglet" href={`/fr/glossaire#${ancreFamille}`} prefetch={false}>
              <Picto2027 nom={picto} /> {famille}
            </Link>
            <b className="gf-q">Qu’est-ce que « {terme} » ?</b>
            {/* « En bref » : la définition et ses autres noms, deux phrases citables ensemble. */}
            <div data-en-bref>
              <p className="gf-def">{definition}</p>
              {alias.length > 0 ? (
                <p className="gf-alias">
                  <span>Aussi appelé</span> {alias.slice(0, 2).join(", ")}.
                </p>
              ) : null}
            </div>
            <span className="gf-rang">
              Mot {rang} sur {total} · {famille}
            </span>
            <span className="gf-cachet" aria-hidden="true">
              <Picto2027 nom={picto} />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
