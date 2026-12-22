/**
 * /fr/formations/secteurs v2027, « la rue des enseignes » : chaque secteur est une enseigne suspendue, cliquable dès
 * le premier écran ; la liste reprend ensuite chaque secteur en tuile, avec ce que l'équipe y gagne.
 * Composant SERVEUR, aucun JavaScript client. Les formations viennent du catalogue (lecture seule) ; les textes de
 * `contenu-2027.ts`. CSS : `formations.css` et `formations-listes.css` (famille) + `formations-secteurs.css` (classes `fs-`).
 */
import Link from "next/link";

import { FaqPliee } from "@/components/pages-2027/offres/PliTel";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { nomPublic } from "../../_v2027/fiche-donnees";
import { Fleche, Picto } from "../../metiers/_v2027/Pictos";
import { grapheListe2027 } from "../../metiers/_v2027/jsonld-liste";
import { CONFIG_SECTEURS as c } from "./contenu-2027";

const BASE = "/refonte/pages/formations";

export function CorpsSecteurs2027() {
  const formations = getFormationsV2ByCategorie(c.categorie);
  const n = formations.length;
  const secteurs = formations.map((f) => ({
    slug: f.slugFr,
    nomComplet: nomPublic(f),
    nom: c.cartes[f.slugFr]?.nom ?? f.axeLabelFr ?? f.titreFr,
    appui: c.cartes[f.slugFr]?.appui ?? "",
    icone: c.cartes[f.slugFr]?.icone ?? "equipe",
  }));
  return (
    <CadrePage2027 cle={c.cle}>
      <FeuillePage2027 cle="formations" />
      <FeuillePage2027 cle="formations-listes" />
      <FeuillePage2027 cle="formations-secteurs" />

      <section className="fs-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Formations", href: "/formations" },
              { nom: c.nomFil, href: c.chemin },
            ]}
          />
          <div className="fs-hero-g">
            <div className="fs-tete">
              <p className="fs-chip">{c.chip(n)}</p>
              <Titre niveau={1} texte={c.h1} id="hero-heading" />
              <p className="fs-appui">{c.appui}</p>
            </div>
            {/* La rue : une enseigne par secteur, suspendue à la tringle. Ce sont de vrais liens. */}
            <nav className="fs-rue" aria-label="Les secteurs, en enseignes">
              <ul>
                {secteurs.map((s) => (
                  <li key={s.slug}>
                    <Link
                      className="fs-enseigne"
                      href={`/fr/formations/${s.slug}`}
                      prefetch={false}
                      aria-label={s.nomComplet}
                    >
                      <span className="fs-pic">
                        <Picto nom={s.icone} />
                      </span>
                      <b>{s.nom}</b>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="fs-actions">
              <BoutonAppel depuis={c.depuis} micro />
            </div>
          </div>
        </div>
      </section>

      <Section fond="sable" id="liste" etiquette="t-liste">
        <div className="fs-entete">
          <Titre niveau={2} texte={c.titreListe} large id="t-liste" />
          <p className="fs-bref" data-en-bref>
            {c.enBref(n)}
          </p>
        </div>
        <ol className="fs-grille">
          {secteurs.map((s) => (
            <li key={s.slug}>
              <Link className="fs-tuile" href={`/fr/formations/${s.slug}`} prefetch={false}>
                {/* Le numéro de la tuile est posé par la feuille (compteur CSS), pas dans le texte. */}
                <span className="fs-num" aria-hidden="true" />
                <span className="fs-pic">
                  <Picto nom={s.icone} />
                </span>
                <span className="fs-tt">
                  <b>{s.nom}</b>
                  {s.appui ? <span>{s.appui}</span> : null}
                </span>
                <span className="fs-go">
                  Voir la formation <Fleche />
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="fs-croise">
          <Link href={c.croise.href} prefetch={false}>
            {c.croise.libelle} <Fleche />
          </Link>
        </p>
      </Section>

      <Section id="choisir" etiquette="t-choisir">
        <Titre niveau={2} texte={c.titreBlocs} large id="t-choisir" />
        <ul className="fs-regles">
          {c.blocs.map((b) => (
            <li key={b.titre}>
              <span className="fs-pic">
                <Picto nom={b.icone} />
              </span>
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
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="peche" id="questions" etiquette="t-faq">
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
