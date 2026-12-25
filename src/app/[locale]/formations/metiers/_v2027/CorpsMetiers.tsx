/**
 * /fr/formations/metiers v2027 : composant SERVEUR, aucun JavaScript client. Cartes : une par formation du catalogue.
 * Idée visuelle de la page : LE PLAN DES BUREAUX. L'entreprise vue de dessus, une pièce par métier ; plus bas,
 * chaque formation est une porte avec sa plaque. La liste « par secteur » garde le gabarit commun (`ListeFormations`).
 * CSS : `formations-metiers.css` (propre à la page) ; `formations.css` et `formations-listes.css` restent liées
 * (appel final, repli téléphone, mise à jour).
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
import { Fleche, Picto } from "./Pictos";
import { CONFIG_METIERS as C } from "./contenu-2027";
import { grapheListe2027 } from "./jsonld-liste";
import { PLAN } from "./scene-2027";

const BASE = "/refonte/pages/formations";

export function CorpsMetiers2027(): ReactNode {
  const formations = getFormationsV2ByCategorie(C.categorie);
  const n = formations.length;
  return (
    <CadrePage2027 cle={C.cle}>
      <FeuillePage2027 cle="formations" />
      <FeuillePage2027 cle="formations-listes" />
      <FeuillePage2027 cle="formations-metiers" />

      <section className="mt-hero" aria-labelledby="hero-heading">
        <div className="p27-in mt-hero-in">
          <div className="mt-tete">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Formations", href: "/formations" },
                { nom: C.nomFil, href: C.chemin },
              ]}
            />
            <p className="mt-chip">{C.chip(n)}</p>
            <Titre niveau={1} texte={C.h1} id="hero-heading" />
            <p className="mt-appui">{C.appui}</p>
          </div>

          <figure className="mt-vis" data-hero-visuel aria-hidden="true">
            <div className="mt-plan">
              {formations.map((f) => {
                const carte = C.cartes[f.slugFr];
                return (
                  <span key={f.slugFr} className="mt-piece">
                    <Picto nom={carte?.icone ?? "equipe"} />
                    <b>{carte?.nom ?? f.axeLabelFr ?? f.titreFr}</b>
                  </span>
                );
              })}
            </div>
            <span className="mt-pastille">
              <b>{n}</b>
              {PLAN.pastille}
            </span>
            {C.puces.map((p, i) => (
              <span key={p.libelle} className={`mt-etiq mt-etiq--${i + 1}`}>
                {p.libelle}
              </span>
            ))}
          </figure>

          <div className="mt-act">
            <BoutonAppel depuis={C.depuis} />
            <a className="mt-btn-s" href="#liste">
              Voir les {n} métiers
            </a>
            <p className="p27-micro">
              Un échange, en visio ou par téléphone, gratuit et sans engagement.
            </p>
          </div>
        </div>
      </section>

      <div className="mt-bref-b">
        <div className="p27-in">
          <details className="mt-bref">
            <summary>En bref</summary>
            <p data-en-bref>{C.enBref(n)}</p>
          </details>
        </div>
      </div>

      <Section id="liste" etiquette="t-liste">
        <Titre niveau={2} texte={C.titreListe} large id="t-liste" />
        <ul className="mt-portes">
          {formations.map((f, i) => {
            const carte = C.cartes[f.slugFr];
            return (
              <li key={f.slugFr}>
                <Link
                  className="mt-porte"
                  href={`/fr/formations/${f.slugFr}`}
                  prefetch={false}
                  aria-label={nomPublic(f)}
                >
                  <span className="mt-no" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="mt-ppic">
                    <Picto nom={carte?.icone ?? "equipe"} />
                  </span>
                  <b>{carte?.nom ?? f.axeLabelFr ?? f.titreFr}</b>
                  {carte ? <span className="mt-pt">{carte.appui}</span> : null}
                  <span className="mt-go" aria-hidden="true">
                    <Fleche />
                  </span>
                </Link>
              </li>
            );
          })}
          <li>
            <Link className="mt-porte mt-porte--croise" href={C.croise.href} prefetch={false}>
              <span className="mt-ppic">
                <Picto nom="batiment" />
              </span>
              <b>{C.croise.libelle}</b>
              <span className="mt-go" aria-hidden="true">
                <Fleche />
              </span>
            </Link>
          </li>
        </ul>
      </Section>

      <Section fond="mocha" id="choisir" etiquette="t-choisir">
        <div className="mt-choisir">
          <div>
            <Titre niveau={2} texte={C.titreBlocs} large id="t-choisir" />
            <ol className="mt-panneaux">
              {C.blocs.map((b) => (
                <li key={b.titre}>
                  <span className="mt-cpic">
                    <Picto nom={b.icone} />
                  </span>
                  <b>{b.titre}</b>
                  <span className="mt-ct">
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
                </li>
              ))}
            </ol>
          </div>
          <figure className="mt-salle">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de la maquette, décor */}
            <img
              src={`${BASE}/carte-formations.svg`}
              alt=""
              width={480}
              height={320}
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <b>{PLAN.objectif.gras}</b> {PLAN.objectif.suite}
            </figcaption>
          </figure>
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <div className="mt-faq">
          <Titre niveau={2} texte={C.titreFaq} large id="t-faq" />
          <div>
            <FaqPliee id={`faq-${C.cle}`} questions={C.faq} />
            <p className="fm-maj">
              Page mise à jour le <time dateTime={C.dateIso}>{C.dateLisible}</time>
            </p>
          </div>
        </div>
      </Section>

      <section className="p27-nuit fm-nuit" id="appel-final" aria-labelledby="t-fin">
        <div className="p27-in p27-nuit-in">
          <div className="p27-nuit-t">
            <Titre niveau={2} texte={C.fin.titre} large id="t-fin" />
            <p className="p27-nuit-st">{C.fin.appui}</p>
            <div className="p27-nuit-act">
              <BoutonAppel depuis={`${C.depuis}-fin`} />
              <Link href="/fr/formations" prefetch={false}>
                Voir toutes les formations
              </Link>
              <Link href="/fr/journee-ia" prefetch={false}>
                Voir la Journée IA
              </Link>
            </div>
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
            className="p27-nuit-fen"
            src={`${BASE}/nuit-d.svg`}
            alt=""
            width={1440}
            height={300}
            loading="lazy"
            decoding="async"
          />
        </picture>
      </section>
      <JsonLd graphe={grapheListe2027(C)} />
    </CadrePage2027>
  );
}
