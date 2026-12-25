import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Actions2027,
  FeuilleMaillage2027,
  Maillage2027,
} from "@/components/pages-2027/maillage/Maillage2027";
import { getIndexableRegions } from "@/content/regions";
import { termesPourOffre } from "@/content/maillage-glossaire";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { PliTel } from "@/components/pages-2027/offres/PliTel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { BRIQUES, CHEMIN_HUB, HUB } from "./contenu-2027";
import { CHEMIN_TECHNO, ficheBriqueParSlug } from "./contenu-briques-2027";
import { cheminBrique, grapheBrique } from "./jsonld-briques-2027";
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

/** Fiche « brique » (v2027), gabarit de la maquette du 19/12 avec quatre étapes. Serveur seulement, sans JavaScript client. */
export function CorpsBrique2027({ slug }: { slug: string }) {
  const f = ficheBriqueParSlug(slug);
  const brique = BRIQUES.find((b) => b.slug === slug);
  if (!f || !brique) notFound();
  const voisines = BRIQUES.filter((b) => b.slug !== slug);
  const classeScene = `sc-${f.slug}`;
  return (
    <CadrePage2027 cle="mise-en-place-brique">
      <FeuillePage2027 cle="mise-en-place" />
      <JsonLd graphe={grapheBrique(f)} />
      <section className="mp-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nomFil, href: CHEMIN_HUB },
                { nom: brique.nom, href: cheminBrique(f.slug) },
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
          <TitreMp niveau={2} large id="t-inst" texte={f.h2Installe} />
          <div className="mp-nb" aria-hidden="true">
            <b>{f.benefices.length}</b>
            <span>bénéfices</span>
          </div>
        </div>
        <p className="mp-intro">{f.intro}</p>
        <div className="mp-corps">
          <div className="mp-cards">
            {f.benefices.map((t) => (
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
                <Picto nom={f.scene[0]?.[0] ?? brique.icone} />
              </span>
              <b>{f.benefices.length}</b>
              <span className="lb">bénéfices</span>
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

      <Bande id="etapes" etiquette="t-et" fond="peche">
        <div className="tete">
          <TitreMp
            niveau={2}
            large
            id="t-et"
            texte={{ avant: "Quatre ", accent: "étapes", apres: "" }}
          />
        </div>
        <ol className="mp-etapes4">
          {f.etapes.map((e, i) => (
            <li key={e.titre}>
              <b>{i + 1}</b>
              {e.titre}
              <span>{e.texte}</span>
            </li>
          ))}
        </ol>
      </Bande>

      <Bande id="questions" etiquette="t-faq" classeIn="mp-faq-g">
        <div className="t">
          <TitreMp niveau={2} large id="t-faq" texte={f.h2Faq} />
          <BulleQuestion />
        </div>
        <FaqMp id={`faq-${f.slug}`} questions={f.faq} />
      </Bande>

      <Bande id="voisines" etiquette="t-v" fond="sable">
        <div className="tete">
          <TitreMp
            niveau={2}
            large
            id="t-v"
            texte={{ avant: "Les autres ", accent: "briques", apres: " de mise en place" }}
          />
        </div>
        <nav className="tel-c mp-voisines" aria-label="Autres briques de la mise en place">
          {voisines.map((v) => (
            <Link key={v.slug} href={`/fr${CHEMIN_HUB}/${v.slug}`} prefetch={false}>
              {v.nom}
            </Link>
          ))}
          <Link className="tous" href={`/fr${CHEMIN_TECHNO}`} prefetch={false}>
            Toutes les briques
          </Link>
        </nav>
      </Bande>

      {/* Une seule feuille « maillage » pour les deux blocs (elle n'est plus dédoublonnée par React). */}
      <FeuilleMaillage2027 />
      <Actions2027
        feuille={false}
        id="t-actions"
        titre={{ avant: "Passer à ", accent: "l’action" }}
        actions={[
          {
            nom: "Un échange sur votre besoin",
            libelle: "Décrire mon besoin",
            href: `/fr/contact?type=implementation&subType=${encodeURIComponent(f.slug)}`,
          },
          {
            nom: "Cadrer avant de construire",
            libelle: "Commencer par un audit IA",
            href: "/fr/audit",
          },
        ]}
      />
      <Maillage2027
        feuille={false}
        termes={termesPourOffre("implementation", f.slug)}
        regions={getIndexableRegions()}
      />

      <AppelFinal titre={f.fin} depuis={`mise-en-place-${f.slug}-fin`} />
      <Maj />
    </CadrePage2027>
  );
}
