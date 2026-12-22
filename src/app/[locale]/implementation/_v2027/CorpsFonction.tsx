import Link from "next/link";
import { notFound } from "next/navigation";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { PliTel } from "@/components/pages-2027/offres/PliTel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import {
  CHEMIN_FONCTION,
  CHEMIN_HUB,
  FONCTIONS,
  HUB,
  faqFonction,
  fonctionParSlug,
} from "./contenu-2027";
import { cheminFonction, grapheFonction } from "./jsonld-2027";
import { Picto } from "./pictos";
import {
  AppelFinal,
  Bande,
  BoutonAppelMp,
  BulleQuestion,
  FaqMp,
  Maj,
  TitreMp,
  VisuelHero,
} from "./ui-2027";

/** Gabarit d'une fonction (v2027), ordre de la maquette du 19/12 (service client). Serveur seulement. */
export function CorpsFonction2027({ slug }: { slug: string }) {
  const f = fonctionParSlug(slug);
  if (!f) notFound();
  const voisines = FONCTIONS.filter((x) => x.slug !== f.slug);
  const classeScene = `sc-${f.slug}`;
  return (
    <CadrePage2027 cle="mise-en-place-fonction">
      <FeuillePage2027 cle="mise-en-place" />
      <JsonLd graphe={grapheFonction(f)} />
      <section className="mp-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nomFil, href: CHEMIN_HUB },
                { nom: f.nom, href: cheminFonction(f.slug) },
              ]}
            />
            <TitreMp niveau={1} id="hero-heading" texte={f.h1} soul extra="mp-h1m" />
            <p className="appui">{f.appui}</p>
            <div className="mp-act">
              <BoutonAppelMp depuis={`mise-en-place-${f.slug}-hero`} micro />
            </div>
            <p className="mp-bref" data-en-bref>
              {f.enBref}
            </p>
          </div>
          <VisuelHero>
            <div
              className={`mp-scene ${classeScene} h2l-sur`}
              role="img"
              aria-label={`${f.scene.map((s) => s[1]).join(" puis ")}.`}
            >
              {f.scene.map(([icone, texte]) => (
                <div key={texte} className="mp-sc" aria-hidden="true">
                  <span className="pic">
                    <Picto nom={icone} />
                  </span>
                  <span>{texte}</span>
                </div>
              ))}
            </div>
          </VisuelHero>
        </div>
      </section>

      <Bande id="installe" etiquette="t-inst">
        <div className="tete mp-tete">
          <TitreMp
            niveau={2}
            large
            id="t-inst"
            texte={{ avant: "Ce que l’IA ", accent: "prépare", apres: ` ${f.contexte}` }}
          />
          <div className="mp-nb" aria-hidden="true">
            <b>{f.tuiles.length}</b>
            <span>tâches</span>
          </div>
        </div>
        <p className="mp-intro">Nous transformons votre entreprise. L’IA est le moyen.</p>
        <div className="mp-corps">
          <div className="mp-cards">
            {f.tuiles.map((t) => (
              <details key={t.titre} className="mp-card">
                <summary>
                  <span className="k">
                    <Picto nom={t.icone} />
                  </span>
                  <h3>{t.titre}</h3>
                </summary>
                <p>{t.texte}</p>
                <span className="aud">{t.public}</span>
              </details>
            ))}
          </div>
          <aside className="mp-side">
            <div className={`mp-stat ${classeScene}`} aria-hidden="true">
              <span className="big">
                <Picto nom={f.scene[0]?.[0] ?? f.icone} />
              </span>
              <b>{f.tuiles.length}</b>
              <span className="lb">tâches</span>
              <span className="pts">
                {f.coches.map((c) => (
                  <i key={c}>{c}</i>
                ))}
              </span>
            </div>
            <PliTel libelle="Un exemple">
              <figure className="mp-apercu">
                <figcaption className="ex">Exemple fictif</figcaption>
                <div className="recu">
                  <b>{f.exemple.recu}</b>
                  <br />
                  {f.exemple.detail}
                </div>
                <div className="prep">
                  <small>{f.exemple.prepare}</small>
                  {f.exemple.texte}
                </div>
                <p className="val-etat">
                  <Picto nom="t-shield" />
                  {f.exemple.etat}
                </p>
              </figure>
            </PliTel>
          </aside>
        </div>
      </Bande>

      <Bande id="questions" etiquette="t-faq" classeIn="mp-faq-g">
        <div className="t">
          <TitreMp niveau={2} large id="t-faq" texte={f.h2Faq} />
          <BulleQuestion />
        </div>
        <FaqMp id={`faq-${f.slug}`} questions={faqFonction(f)} lienDevis />
      </Bande>

      <Bande id="voisines" etiquette="t-v" fond="sable">
        <div className="tete">
          <TitreMp
            niveau={2}
            large
            id="t-v"
            texte={{ avant: "L’IA dans vos autres ", accent: "fonctions" }}
          />
        </div>
        <nav className="tel-c mp-voisines" aria-label="Autres pages de la mise en place">
          {voisines.map((v) => (
            <Link key={v.slug} href={`/fr${CHEMIN_FONCTION}/${v.slug}`} prefetch={false}>
              {v.nom}
            </Link>
          ))}
          <Link className="tous" href={`/fr${CHEMIN_FONCTION}`} prefetch={false}>
            Toutes les fonctions
          </Link>
        </nav>
      </Bande>

      <AppelFinal titre={f.fin} depuis={`mise-en-place-${f.slug}-fin`} />
      <Maj />
    </CadrePage2027>
  );
}
