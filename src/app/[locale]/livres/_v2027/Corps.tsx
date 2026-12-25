/**
 * Hub `/fr/livres` v2027, conçu sans maquette (accord de Will du 22/12/2026). Composant SERVEUR, aucun JavaScript.
 * Idée visuelle : L'ÉTAGÈRE. Les livres sont posés debout sur une planche dessinée ; les places encore libres sont
 * tracées en pointillés, sans rien promettre. Tout le texte vient de `@/content/livres` et de `./contenu-2027`.
 * CSS : `public/refonte/pages/livres.css` (préfixe `lvh-`, sous `.p27`, jetons seulement).
 */
import Link from "next/link";

import { CadreSansMaquette } from "@/components/pages-2027/sans-maquette/Cadre";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { LIVRES, estPublie, type Livre } from "@/content/livres";

import { APPEL, AUTEUR, ETAGERE, FIL, H1, REPONSE_HUB, STATUT } from "./contenu-2027";
import { jsonLdHubLivres2027 } from "./jsonld-2027";

const fiche = (livre: Livre): string => `/fr/livres/${livre.slug}`;

function Jaquette({
  livre,
  format,
  prioritaire = false,
  sizes,
}: {
  livre: Livre;
  format: "product" | "card";
  prioritaire?: boolean;
  sizes: string;
}) {
  const j = livre.jackets[format];
  return (
    <picture>
      <source srcSet={j.avif} type="image/avif" />
      <img
        src={j.webp}
        alt={livre.coverAlt}
        width={j.width}
        height={j.height}
        decoding="async"
        sizes={sizes}
        {...(prioritaire ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
      />
    </picture>
  );
}

/** Un emplacement encore vide de l'étagère : décor pur, aucune promesse de titre ni de date. */
function PlaceLibre({ variante }: { variante: "a" | "b" }) {
  return <span className={`lvh-libre lvh-libre--${variante}`} aria-hidden="true" />;
}

export function CorpsHubLivres2027() {
  const vedette = LIVRES[0];
  return (
    <CadreSansMaquette cle="livres">
      <JsonLd graphe={jsonLdHubLivres2027()} />

      {/* 1. Premier écran : l'étagère (B1, aplat brique débordant) */}
      <section className="lvh-hero" aria-labelledby="lvh-h1">
        <div className="p27-in">
          <FilAriane items={FIL} />
          <div className="lvh-hero-g">
            <div className="lvh-hero-t">
              <Titre niveau={1} id="lvh-h1" texte={H1} />
              {vedette ? (
                <p className="lvh-accroche">
                  <span aria-hidden="true">«&nbsp;</span>
                  {vedette.hook}
                  <span aria-hidden="true">&nbsp;»</span>
                </p>
              ) : null}
              {vedette ? (
                <div className="lvh-actions">
                  <Link className="p27-btn" href={fiche(vedette)} prefetch={false}>
                    {ETAGERE.bouton}
                  </Link>
                </div>
              ) : null}
              <p className="lvh-reponse" data-en-bref>
                {REPONSE_HUB}
              </p>
            </div>

            {vedette ? (
              <figure className="lvh-etagere">
                <span className="lvh-soleil" aria-hidden="true" />
                <div className="lvh-rang">
                  <Link
                    className="lvh-debout"
                    href={fiche(vedette)}
                    prefetch={false}
                    aria-label={`${vedette.title} : ${vedette.subtitle}`}
                  >
                    <Jaquette
                      livre={vedette}
                      format="card"
                      prioritaire
                      sizes="(min-width: 1024px) 300px, 46vw"
                    />
                  </Link>
                  <PlaceLibre variante="a" />
                  <PlaceLibre variante="b" />
                </div>
                <span className="lvh-planche" aria-hidden="true" />
                <figcaption className="lvh-pilule">
                  {estPublie(vedette) ? STATUT.publie : STATUT.aParaitre}
                </figcaption>
                {vedette.pageCount === null ? null : (
                  <p className="lvh-cachet">
                    <b>{vedette.pageCount}</b>
                    <span>pages</span>
                  </p>
                )}
              </figure>
            ) : null}
          </div>
        </div>
      </section>

      {/* 2. Le catalogue : une grande fiche par livre (B9 détourné : la carte est un livre couché) */}
      <Section fond="sable" id="catalogue" etiquette="lvh-t-catalogue">
        <Titre niveau={2} id="lvh-t-catalogue" texte={ETAGERE.titre} />
        <ul className="lvh-liste">
          {LIVRES.map((livre, i) => (
            <li key={livre.slug} className="lvh-carte">
              <Link className="lvh-carte-l" href={fiche(livre)} prefetch={false}>
                <span className="lvh-carte-img">
                  <Jaquette livre={livre} format="card" sizes="(min-width: 768px) 260px, 60vw" />
                </span>
                <div className="lvh-carte-t">
                  <span className="lvh-num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="lvh-carte-h">{livre.title}</h3>
                  <span className="lvh-carte-s">{livre.subtitle}</span>
                  <span className="lvh-carte-a">
                    {livre.author.name}
                    {estPublie(livre) ? "" : ` · ${STATUT.aParaitre.toLowerCase()}`}
                  </span>
                  <span className="lvh-carte-c">{ETAGERE.lien}</span>
                </div>
              </Link>
              {livre.categories.length > 0 ? (
                <ul className="lvh-themes" aria-label={`Thèmes du livre ${livre.title}`}>
                  {livre.categories.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
          <li className="lvh-vide" aria-hidden="true">
            <span />
          </li>
        </ul>
        <p className="lvh-note">{ETAGERE.note}</p>
      </Section>

      {/* 3. L'auteur (bande sombre courte) */}
      {vedette ? (
        <Section fond="mocha" id="auteur" etiquette="lvh-t-auteur">
          <div className="lvh-auteur">
            <p className="lvh-mono" aria-hidden="true">
              {AUTEUR.initiales(vedette.author.name)}
            </p>
            <div>
              <Titre niveau={2} id="lvh-t-auteur" texte={AUTEUR.titre} />
              <p className="lvh-auteur-n">{vedette.author.name}</p>
              <p className="lvh-auteur-p">{AUTEUR.texte}</p>
              {vedette.author.url === null ? null : (
                <Link className="lvh-lien" href={vedette.author.url} prefetch={false}>
                  {AUTEUR.lien}
                </Link>
              )}
            </div>
          </div>
        </Section>
      ) : null}

      {/* 4. Appel final, discret */}
      <Section fond="peche" id="echanger" etiquette="lvh-t-fin">
        <div className="lvh-fin">
          <Titre niveau={2} id="lvh-t-fin" texte={APPEL.titre} />
          <p className="lvh-fin-p">{APPEL.texte}</p>
          <BoutonAppel depuis="livres-bas" />
        </div>
      </Section>
    </CadreSansMaquette>
  );
}
