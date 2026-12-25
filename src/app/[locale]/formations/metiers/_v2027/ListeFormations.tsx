/**
 * Gabarit commun des deux listes de formations v2027 : « par métier » et « par secteur ».
 * Composant SERVEUR, aucun JavaScript client. Cartes : une par formation du catalogue (lecture seule).
 * CSS : `formations.css` (héros, appel final, repli téléphone) + `formations-listes.css` (cartes), fichiers statiques.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FaqPliee } from "@/components/pages-2027/offres/PliTel";
import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { nomPublic } from "../../_v2027/fiche-donnees";
import { Chevron, Fleche, Picto } from "./Pictos";
import { grapheListe2027 } from "./jsonld-liste";
import type { ConfigListe } from "./config-liste";

const BASE = "/refonte/pages/formations";

export function ListeFormations2027({
  config: c,
  visuel,
}: {
  config: ConfigListe;
  /**
   * Visuel propre à la liste (passe du 22/12/2026, « par secteur ») : il remplace l'illustration commune, et
   * « En bref » passe alors sous le premier écran, déplié. Sans lui, le gabarit ne change pas (« par métier »).
   */
  visuel?: ReactNode;
}): ReactNode {
  const formations = getFormationsV2ByCategorie(c.categorie);
  const n = formations.length;
  return (
    <CadrePage2027 cle={c.cle}>
      <FeuillePage2027 cle="formations" />
      <FeuillePage2027 cle="formations-listes" />
      <section
        className={visuel ? "fm-hero fl-hero-propre" : "fm-hero"}
        aria-labelledby="hero-heading"
      >
        <div className="p27-in fm-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Formations", href: "/formations" },
                { nom: c.nomFil, href: c.chemin },
              ]}
            />
            <p className="fl-chip">{c.chip(n)}</p>
            <Titre niveau={1} texte={c.h1} id="hero-heading" />
            <p className="fm-appui">{c.appui}</p>
            {visuel ? null : (
              <details className="fl-bref">
                <summary>En bref</summary>
                <p data-en-bref>{c.enBref(n)}</p>
              </details>
            )}
            <ul className="fl-puces">
              {c.puces.map((p) => (
                <li key={p.libelle}>
                  <Picto nom={p.icone} />
                  {p.libelle}
                </li>
              ))}
            </ul>
            <div className="fm-act">
              <BoutonAppel depuis={c.depuis} micro />
            </div>
          </div>
          {visuel ? (
            <div className="fl-vis-propre">{visuel}</div>
          ) : (
            <figure className="fm-vis">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de la maquette, décor */}
              <img
                src={`${BASE}/carte-formations.svg`}
                alt=""
                aria-hidden="true"
                width={480}
                height={320}
                decoding="async"
                fetchPriority="high"
              />
            </figure>
          )}
        </div>
      </section>
      {visuel ? (
        <div className="fl-bande-bref">
          <div className="p27-in">
            <b>En bref</b>
            <p data-en-bref>{c.enBref(n)}</p>
          </div>
        </div>
      ) : null}

      <Section id="liste" etiquette="t-liste">
        <Titre niveau={2} texte={c.titreListe} large id="t-liste" />
        <ul className="fl-grille">
          {formations.map((f) => {
            const carte = c.cartes[f.slugFr];
            return (
              <li key={f.slugFr}>
                <Link
                  className="fl-carte"
                  href={`/fr/formations/${f.slugFr}`}
                  prefetch={false}
                  aria-label={nomPublic(f)}
                >
                  <span className="fl-pic">
                    <Picto nom={carte?.icone ?? "equipe"} />
                  </span>
                  <span className="fl-tt">
                    <b>{carte?.nom ?? f.axeLabelFr ?? f.titreFr}</b>
                    {carte ? <span>{carte.appui}</span> : null}
                  </span>
                  <span className="fl-go" aria-hidden="true">
                    <Chevron />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="fl-croise">
          <Link className="fl-lien" href={c.croise.href} prefetch={false}>
            {c.croise.libelle} <Fleche />
          </Link>
        </p>
      </Section>

      <Section fond="sable" id="choisir" etiquette="t-choisir">
        <Titre niveau={2} texte={c.titreBlocs} large id="t-choisir" />
        <ul className="fl-trio">
          {c.blocs.map((b) => (
            <li key={b.titre}>
              <span className="fl-pic">
                <Picto nom={b.icone} />
              </span>
              <div>
                <b>{b.titre}</b>
                <span>
                  {b.texte}
                  {b.lien ? (
                    <>
                      <Link href={b.lien.href} prefetch={false}>
                        {b.lien.libelle}
                      </Link>
                      {b.lien.suite}
                    </>
                  ) : null}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} texte={c.titreFaq} large id="t-faq" />
        <FaqPliee id={`faq-${c.cle}`} questions={c.faq} />
        <p className="fm-maj">
          Page mise à jour le <time dateTime={c.dateIso}>{c.dateLisible}</time>
        </p>
      </Section>

      <section className="fm-nuit" id="appel-final" aria-labelledby="t-fin">
        <div className="p27-in fm-nuit-in">
          <Titre niveau={2} texte={c.fin.titre} id="t-fin" />
          <p className="fm-nuit-st">{c.fin.appui}</p>
          <div className="fm-nuit-act">
            <BoutonAppel depuis={`${c.depuis}-fin`} />
            <Link className="fm-nuit-ecrire" href="/fr/formations" prefetch={false}>
              Voir toutes les formations
            </Link>
            <Link className="fm-nuit-ecrire" href="/fr/journee-ia" prefetch={false}>
              Voir la Journée IA
            </Link>
          </div>
        </div>
        <picture>
          <source
            media="(max-width:767px)"
            srcSet={`${BASE}/nuit-m.svg`}
            width={390}
            height={200}
          />
          <img
            className="fm-nuit-fen"
            src={`${BASE}/nuit-d.svg`}
            alt=""
            width={1440}
            height={300}
            loading="lazy"
            decoding="async"
          />
        </picture>
      </section>
      <JsonLd graphe={grapheListe2027(c)} />
    </CadrePage2027>
  );
}
