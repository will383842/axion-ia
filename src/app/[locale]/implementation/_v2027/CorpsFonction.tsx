import Link from "next/link";
import { notFound } from "next/navigation";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  CHEMIN_FONCTION,
  CHEMIN_HUB,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  FONCTIONS,
  HUB,
  fonctionParSlug,
} from "./contenu-2027";
import { cheminFonction, grapheFonction } from "./jsonld-2027";
import { Picto } from "./pictos";

/** Gabarit « Automatiser votre {fonction} avec l'IA » (v2027), un par fonction. Serveur seulement. */
export function CorpsFonction2027({ slug }: { slug: string }) {
  const f = fonctionParSlug(slug);
  if (!f) notFound();
  const voisines = FONCTIONS.filter((x) => x.slug !== f.slug);
  return (
    <CadrePage2027 cle="mise-en-place-fonction">
      <FeuillePage2027 cle="mise-en-place" />
      <JsonLd graphe={grapheFonction(f)} />
      <section className="mp-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nomFil, href: CHEMIN_HUB },
                { nom: f.nom, href: cheminFonction(f.slug) },
              ]}
            />
            <Titre niveau={1} id="hero-heading" texte={f.h1} />
            <p className="mp-appui">{f.appui}</p>
            <div className="mp-act">
              <BoutonAppel depuis={`mise-en-place-${f.slug}-hero`} micro />
            </div>
            <p className="mp-bref" data-en-bref>
              {f.enBref}
            </p>
          </div>
          <div
            className="mp-scene"
            role="img"
            aria-label={`${f.scene.map((s) => s[1]).join(", puis ")}.`}
          >
            {f.scene.map(([icone, texte]) => (
              <div key={texte} className="mp-sc">
                <span className="pic">
                  <Picto nom={icone} />
                </span>
                <span>{texte}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Section id="installe" etiquette="t-inst">
        <Titre
          niveau={2}
          large
          id="t-inst"
          texte={{ avant: "Ce que nous ", accent: "installons" }}
        />
        <div className="mp-corps">
          <div className="mp-tiles">
            {f.tuiles.map((t) => (
              <details key={t.titre} className="mp-tile" name="tuile">
                <summary>
                  <span className="k">
                    <Picto nom={t.icone} />
                  </span>
                  <span>{t.titre}</span>
                </summary>
                <div className="corps">
                  <p>{t.texte}</p>
                  <span className="aud">{t.public}</span>
                </div>
              </details>
            ))}
          </div>
          <figure className="mp-apercu">
            <figcaption className="ex">Exemple</figcaption>
            <div className="recu">
              <b>{f.exemple.recu}</b>
              <br />
              {f.exemple.detail}
            </div>
            <div className="prep">
              <small>{f.exemple.prepare}</small>
              {f.exemple.texte}
            </div>
            <span className="val">
              <Picto nom="t-shield" />
              {f.exemple.bouton}
            </span>
          </figure>
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <div className="mp-faq-g">
          <div className="t">
            <Titre niveau={2} large id="t-faq" texte={f.h2Faq} />
          </div>
          <Faq id={`faq-${f.slug}`} questions={f.faq} />
        </div>
      </Section>

      <Section fond="sable" id="voisines" etiquette="t-v">
        <Titre niveau={2} large id="t-v" texte={{ avant: "D’autres ", accent: "fonctions" }} />
        <nav className="mp-voisines" aria-label="Autres pages de la mise en place">
          {voisines.map((v) => (
            <Link key={v.slug} href={`/fr${CHEMIN_FONCTION}/${v.slug}`} prefetch={false}>
              {v.nom}
            </Link>
          ))}
          <Link className="tous" href={`/fr${CHEMIN_HUB}#fonctions`} prefetch={false}>
            Toutes les fonctions
          </Link>
        </nav>
        <p className="mp-mt5">
          Une autre tâche en tête ?{" "}
          <Link className="mp-lien" href="/fr/demande-devis" prefetch={false}>
            Décrivez-la dans une demande de devis
          </Link>
        </p>
      </Section>

      <p className="mp-maj">
        Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time> ·{" "}
        <Link href="/fr/equipe/williams" prefetch={false}>
          Williams Jullin, fondateur
        </Link>
      </p>
      <section className="mp-fin" aria-labelledby="t-fin">
        <div className="p27-in">
          <div className="mp-coches" aria-hidden="true">
            {f.coches.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <Titre niveau={2} id="t-fin" texte={{ avant: "Parlons de ", accent: f.finAccent }} />
          <BoutonAppel depuis={`mise-en-place-${f.slug}-fin`} micro />
          <nav className="liens" aria-label="Pour aller plus loin">
            <Link href={`/fr${CHEMIN_HUB}`} prefetch={false}>
              {HUB.nomFil}
            </Link>
            <Link href={`/fr${CHEMIN_HUB}#chemin`} prefetch={false}>
              Le chemin complet
            </Link>
            <Link href="/fr/contact" prefetch={false}>
              Nous écrire
            </Link>
          </nav>
        </div>
      </section>
    </CadrePage2027>
  );
}
