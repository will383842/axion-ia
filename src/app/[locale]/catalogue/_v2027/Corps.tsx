import Link from "next/link";
import type { ReactNode } from "react";
import { preload } from "react-dom";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { ImageDeLaPage } from "@/components/images-de-page/ImageDeLaPage";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { AFFICHES_IA_OUVERTE, CHEMIN_AFFICHES } from "@/content/affiches";

import * as C from "./contenu-2027";
import { grapheCatalogue2027 } from "./jsonld-2027";

/**
 * Un dessin. Le navigateur prend le SVG de `<source>` (léger, net) ; `<img src>` porte le JPEG que lisent Google
 * Images et Bing, jamais téléchargé. Le décor reste un SVG seul.
 */
function Scene({ d, classe, tete }: { d: C.Dessin; classe?: string; tete?: boolean }) {
  const img = (
    <img
      className={classe ?? "cat-scene"}
      src={d.jpeg || d.src}
      alt={d.alt}
      width={d.largeur}
      height={d.hauteur}
      {...(tete
        ? { fetchPriority: "high" as const }
        : { loading: "lazy" as const, decoding: "async" as const })}
    />
  );
  return d.jpeg ? (
    <picture className="cat-img">
      <source type="image/svg+xml" srcSet={d.src} />
      {img}
    </picture>
  ) : (
    img
  );
}

/** Repère de partie, en tête de chaque bloc : où suis-je, et comment revenir au sommaire. */
function Repere({ partie }: { partie: 1 | 2 | "autre" }) {
  const nom = partie === 1 ? C.PARTIE_UN : partie === 2 ? C.PARTIE_DEUX : null;
  return (
    <p className={`cat-rep cat-rep--${partie}`}>
      {nom ? (
        <>
          <b aria-hidden="true">{partie}</b>
          <span>{nom}</span>
        </>
      ) : (
        <span>En pratique</span>
      )}
      <a href="#sommaire">Sommaire</a>
    </p>
  );
}

function Bande({ nom, teinte }: { nom: string; teinte: C.Teinte }) {
  return <p className={`cat-bande cat-t--${teinte}`}>{nom}</p>;
}

function Tuiles({
  liste,
  classe = "cat-tuiles",
}: {
  liste: ReadonlyArray<C.Tuile>;
  classe?: string;
}) {
  return (
    <ul className={classe}>
      {liste.map((x) => (
        <li key={x.nom}>
          <PictoTrait nom={x.picto} classe="cat-pic" />
          <h3>{x.nom}</h3>
          <p>{x.texte}</p>
        </li>
      ))}
    </ul>
  );
}

const Ancre = ({ ancre, nom }: { ancre: string; nom: string }) => (
  <a className="cat-lien" href={`#${ancre}`}>
    {nom}
  </a>
);

const Lien = ({
  href,
  libelle,
  classe = "cat-lien",
}: {
  href: string;
  libelle: string;
  classe?: string;
}) => (
  <Link className={classe} href={href} prefetch={false}>
    {libelle}
  </Link>
);

function ParOu() {
  return (
    <p className="cat-parou">
      {C.PAR_OU.avant}
      <Ancre ancre="journee-ia" nom={C.PAR_OU.libelle} />
    </p>
  );
}

function ListeFormations() {
  const L = C.LISTE_FORMATIONS;
  return (
    <details className="cat-deplier">
      <summary>{L.resume}</summary>
      {L.groupes.map((g) => (
        <div key={g.nom}>
          <p className="cat-k">{g.nom}</p>
          <ul>
            {g.fiches.map((f) => (
              <li key={f.href}>
                <Lien href={f.href} libelle={f.nom} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </details>
  );
}

function SectionOffre({
  o,
  fond,
  children,
}: {
  o: C.Offre;
  fond: "ivoire" | "sable";
  children?: ReactNode;
}) {
  const titre = `t-${o.id}`;
  return (
    <Section id={o.id} etiquette={titre} fond={fond}>
      <Repere partie={1} />
      <Bande nom={o.nom} teinte={o.teinte} />
      <div className="cat-tete">
        <div>
          <Titre niveau={2} large id={titre} texte={o.titre} />
          <p className="cat-sous">{o.sous}</p>
        </div>
        <Scene d={o.image} />
      </div>
      <Tuiles liste={o.tuiles} />
      {o.faits ? (
        <ul className="cat-faits">
          {o.faits.map((f) => (
            <li key={f}>
              <PictoTrait nom="coche" classe="cat-pic" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {o.etapes ? (
        <ol className="cat-num">
          {o.etapes.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
      ) : null}
      <p className="cat-devis">{o.note}</p>
      <p>
        <Lien href={o.lien.href} libelle={o.lien.libelle} classe="cat-btn2" />
      </p>
      <ParOu />
      {children}
    </Section>
  );
}

function Cas({ c }: { c: C.Cas }) {
  return (
    <li className="cat-cas">
      <Scene d={c.image} />
      <p className="cat-famille">{c.famille}</p>
      <h3>
        {c.phrase.avant}
        <em className="p27-acc">{c.phrase.accent}</em>
      </h3>
      <p>{c.texte}</p>
      <p>
        <Ancre ancre={c.offre.ancre} nom={c.offre.nom} />
      </p>
    </li>
  );
}

/** /fr/catalogue v2027 : composant serveur, aucun JavaScript propre à la page. */
export function CorpsCatalogue2027() {
  preload(C.COUVERTURE.src, { as: "image", fetchPriority: "high" });
  const J = C.JOURNEE;
  const D = C.DIRIGEANT;
  return (
    <CadrePage2027 cle="catalogue">
      <FeuillePage2027 cle="catalogue" />

      <section className="cat-hero" aria-labelledby="hero-heading">
        <div className="p27-in cat-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: C.HERO.fil, href: "/catalogue" },
              ]}
            />
            <Titre niveau={1} id="hero-heading" texte={C.HERO.h1} />
            <p className="cat-grand">{C.HERO.ligne}</p>
            <p>{C.HERO.court}</p>
            <div className="cat-act">
              <BoutonAppel depuis="catalogue" />
              <a className="cat-btn2" href="#sommaire">
                Sommaire
              </a>
            </div>
          </div>
          <figure className="cat-fig">
            <Scene d={C.COUVERTURE} classe="cat-couv" tete />
            <figcaption>{C.LEGENDE_COUVERTURE}</figcaption>
          </figure>
        </div>
      </section>

      <Section fond="sable" id="sommaire" etiquette="t-som">
        <Titre niveau={2} large id="t-som" texte={C.SOMMAIRE.titre} />
        <p className="cat-sous" data-en-bref="">
          {C.SOMMAIRE.intro}
        </p>
        <div className="cat-som">
          <nav className="cat-som-bloc cat-som-bloc--un" aria-label={C.PARTIE_UN}>
            <h3>
              <b aria-hidden="true">1</b> {C.PARTIE_UN}
            </h3>
            <ul>
              {C.ENTREES_OFFRES.map((e) => (
                <li key={e.ancre}>
                  <a href={`#${e.ancre}`} className={`cat-t--${e.teinte}`}>
                    <strong>{e.nom}</strong>
                    <span>{e.texte}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav className="cat-som-bloc cat-som-bloc--deux" aria-label={C.PARTIE_DEUX}>
            <h3>
              <b aria-hidden="true">2</b> {C.PARTIE_DEUX}
            </h3>
            <ul>
              {C.ENTREES_SITUATIONS.map((e) => (
                <li key={e.ancre}>
                  <a href={`#${e.ancre}`}>
                    <strong>{e.nom}</strong>
                    <span>{e.texte}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <h3>{C.SOMMAIRE.butsTitre}</h3>
        <ul className="cat-faits">
          {C.SOMMAIRE.buts.map((b) => (
            <li key={b.texte}>
              <PictoTrait nom={b.picto} classe="cat-pic" />
              <span>{b.texte}</span>
            </li>
          ))}
        </ul>
        <p className="cat-liens">
          {C.SOMMAIRE.suite.map((s) => (
            <Ancre key={s.ancre} ancre={s.ancre} nom={s.nom} />
          ))}
        </p>
        <ImageDeLaPage chemin="/catalogue" />
      </Section>

      <Section id="pour-qui" etiquette="t-qui">
        <div className="cat-tete">
          <div>
            <Titre niveau={2} large id="t-qui" texte={C.PUBLICS.titre} />
            <p className="cat-sous">{C.PUBLICS.intro}</p>
          </div>
          <Scene d={C.PUBLICS.image} />
        </div>
        <ul className="cat-tuiles">
          {C.PUBLICS.liste.map((p) => (
            <li key={p.nom}>
              <h3>{p.nom}</h3>
              <p>{p.texte}</p>
            </li>
          ))}
        </ul>
        <CarteFranceUnique usage="reference" sansListes />
      </Section>

      <Section fond="sable" id="journee-ia" etiquette="t-jia">
        <Repere partie={1} />
        <Bande nom="La Journée IA" teinte="or" />
        <div className="cat-tete">
          <div>
            <Titre niveau={2} large id="t-jia" texte={J.titre} />
            <p className="cat-sous">{J.sous}</p>
            <p className="cat-cachet">{J.prix}</p>
          </div>
          <Scene d={J.image} />
        </div>
        <Tuiles liste={J.moments} />
        <p>{J.lieu}</p>
        <h3>{J.recevez}</h3>
        <div className="cat-garantie">
          <div>
            <p className="cat-grand">{J.garantie.seuil}</p>
            <p className="cat-grand">{J.garantie.sinon}</p>
            <p>{J.garantie.phrase}</p>
            <p>{J.garantie.condition}</p>
            <p className="cat-liens">
              {J.garantie.liens.map((l) => (
                <Lien key={l.href} href={l.href} libelle={l.libelle} />
              ))}
            </p>
          </div>
          <Scene d={J.plan} classe="cat-plan" />
        </div>
        <Tuiles liste={J.liste} classe="cat-tuiles cat-six" />
        <p className="cat-deduction">{J.deduction}</p>
        <p className="cat-note">{J.mentions}</p>
        <p>
          <Lien href={J.lien.href} libelle={J.lien.libelle} classe="cat-btn2" />
        </p>
      </Section>

      {C.OFFRES_COMMUNES.map((o, i) => (
        <SectionOffre key={o.id} o={o} fond={i % 2 === 0 ? "ivoire" : "sable"}>
          {o.id === C.FORMATIONS.id ? <ListeFormations /> : null}
        </SectionOffre>
      ))}

      <Section id={D.id} etiquette="t-dir" fond="ivoire">
        <Repere partie={1} />
        <Bande nom={D.nom} teinte="prune" />
        <div className="cat-tete">
          <div>
            <Titre niveau={2} large id="t-dir" texte={D.titre} />
            <p className="cat-sous">{D.sous}</p>
          </div>
          <Scene d={D.image} />
        </div>
        <ol className="cat-tuiles">
          {D.temps.map((m) => (
            <li key={m.nom}>
              <h3>{m.nom}</h3>
              <p>{m.texte}</p>
              <p className="cat-liens">
                {m.liens.map((l) => (
                  <Ancre key={l.ancre} ancre={l.ancre} nom={l.nom} />
                ))}
              </p>
            </li>
          ))}
        </ol>
        <div className="cat-duo">
          <div className="cat-carte cat-t--prune" id="coaching">
            <p className="cat-k">{D.coaching.surtitre}</p>
            <h3>{D.coaching.nom}</h3>
            <p>{D.coaching.texte}</p>
            <p className="cat-k">{D.coaching.prix}</p>
            <Lien href={D.coaching.lien.href} libelle={D.coaching.lien.libelle} />
          </div>
          <div className="cat-carte cat-t--mocha">
            <h3>{D.brasDroit.nom}</h3>
            <p>{D.brasDroit.texte}</p>
          </div>
        </div>
        <ParOu />
      </Section>

      <Section fond="peche" id="argent" etiquette="t-arg">
        <Repere partie={2} />
        <Titre niveau={2} large id="t-arg" texte={C.ARGENT.titre} />
        <p className="cat-sous">{C.ARGENT.sous}</p>
        <ul className="cat-sits">
          {C.ARGENT.cas.map((c) => (
            <Cas key={c.famille} c={c} />
          ))}
        </ul>
        <p className="cat-rappel">{C.ARGENT.dettes}</p>
        <p>
          {C.ARGENT.tendue.avant}
          <Lien href={C.ARGENT.tendue.lien.href} libelle={C.ARGENT.tendue.lien.libelle} />
        </p>
        <p>
          {C.ARGENT.charges.avant}
          <Ancre ancre={C.ARGENT.charges.lien.ancre} nom={C.ARGENT.charges.lien.nom} />
        </p>
      </Section>

      <Section id="travail" etiquette="t-tra">
        <Repere partie={2} />
        <Titre niveau={2} large id="t-tra" texte={C.TRAVAIL.titre} />
        <ul className="cat-sits">
          {C.TRAVAIL.cas.map((c) => (
            <Cas key={c.famille} c={c} />
          ))}
        </ul>
        <p className="cat-note">{C.TRAVAIL.mention}</p>
      </Section>

      <Section fond="sable" id="travailler-plus" etiquette="t-plus">
        <Repere partie={2} />
        <div className="cat-tete">
          <div>
            <Titre niveau={2} large id="t-plus" texte={C.TRAVAILLER_PLUS.titre} />
            <p className="cat-sous">{C.TRAVAILLER_PLUS.sous}</p>
          </div>
          <Scene d={C.TRAVAILLER_PLUS.image} />
        </div>
        <p className="cat-k">{C.TRAVAILLER_PLUS.regarde}</p>
        <Tuiles liste={C.TRAVAILLER_PLUS.lignes} />
        <p className="cat-note">{C.TRAVAILLER_PLUS.rappel}</p>
        <p>
          <a className="cat-btn2" href={`#${C.TRAVAILLER_PLUS.offre.ancre}`}>
            {C.TRAVAILLER_PLUS.offre.nom}
          </a>
        </p>
      </Section>

      <Section id="comment" etiquette="t-com">
        <Repere partie="autre" />
        <Titre niveau={2} large id="t-com" texte={C.COMMENT.titre} />
        <p className="cat-sous">{C.COMMENT.sous}</p>
        <ol className="cat-etapes">
          {C.COMMENT.etapes.map((e) => (
            <li key={e.nom}>
              <h3>{e.nom}</h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
        <Tuiles liste={C.COMMENT.garanties} />
      </Section>

      <Section fond="sable" id="questions" etiquette="t-faq">
        <Repere partie="autre" />
        <Titre niveau={2} large id="t-faq" texte={C.QUESTIONS.titre} />
        <Scene d={C.QUESTIONS.image} classe="cat-scene cat-scene--large" />
        <Faq id="faq-catalogue" questions={C.QUESTIONS.liste} jsonLd />
        {AFFICHES_IA_OUVERTE ? (
          <p className="cat-liens">
            <Lien href={`/fr${CHEMIN_AFFICHES}`} libelle={C.LIEN_AFFICHES} />
          </p>
        ) : null}
      </Section>

      <BandeauNuit titre={C.FIN.titre} appui={C.FIN.appui}>
        <BoutonAppel depuis="catalogue-fin" />
      </BandeauNuit>
      <JsonLd graphe={grapheCatalogue2027()} />
    </CadrePage2027>
  );
}
