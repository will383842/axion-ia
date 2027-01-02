/**
 * Hub « L'IA par secteur » v2027 (`/fr/secteurs`) : composant SERVEUR. Source : maquette 27-secteurs/maquette-secteurs.html
 * (état du 19/12/2026). Le texte secondaire replié au téléphone est dans des `<details class="sc-plus">` fermés : la feuille
 * les affiche de force dès 768 px (`::details-content`). Aucun JavaScript client.
 */
import Link from "next/link";

import { ImageDeLaPage } from "@/components/images-de-page/ImageDeLaPage";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  AppelNuit,
  BarreCollee,
  BoutonPlein,
  BullesFaq,
  CarteTache,
  Credits,
  FilAriane,
  H2,
  Micro,
  PhotoSecteur,
  Prod,
  QuestionsReponses,
  urlSecteur,
} from "./blocs";
import { HUB, SECTEURS_2027, secteurParSlug } from "./contenu-2027";
import { Fleche, Icone } from "./icones";
import { jsonLdHub } from "./jsonld-2027";
import { Feuille } from "./commun";
import { T } from "./typo";

const FIL = [{ href: "/fr", nom: "Accueil" }, { nom: "Secteurs" }] as const;

export function CorpsHub2027() {
  // Sous 900 px, chaque photo couvre une case d'environ 240 px de large (recadrée en bande par la feuille).
  const collage = [
    { slug: "btp_immobilier", sizes: "(max-width:899px) 240px, 30vw", haute: true },
    { slug: "sante_medecine", sizes: "(max-width:899px) 240px, 24vw", haute: false },
    { slug: "commerce_retail", sizes: "(max-width:899px) 240px, 30vw", haute: false },
  ] as const;
  return (
    <CadrePage2027 cle="secteurs">
      <Feuille />
      <div className="sc-pg">
        <section className="band peche sc-hero sc-hub" aria-labelledby="hero-heading">
          <div className="in">
            <div>
              <FilAriane items={FIL} />
              <h1 className="sc-h1" id="hero-heading">
                <T>{HUB.h1.avant}</T>
                <em className="acc">{HUB.h1.accent}</em>
              </h1>
              <p className="sc-bref sc-bh" data-en-bref>
                <T>{HUB.enBref}</T>
              </p>
              <div className="sc-act">
                <BoutonPlein depuis="secteurs-hub" />
                <a className="lien-fl" href="#secteurs">
                  Voir les {SECTEURS_2027.length} secteurs ↓
                </a>
              </div>
              <Micro />
            </div>
            <div className="sc-collage" aria-hidden="true">
              {collage.map((c, i) => (
                <figure key={c.slug} className={`c${i + 1}`}>
                  <PhotoSecteur slug={c.slug} taille={640} sizes={c.sizes} haute={c.haute} />
                </figure>
              ))}
              <div className="sc-sticker">
                <span>
                  <b>{SECTEURS_2027.length}</b>secteurs
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="band" id="secteurs" aria-labelledby="t-sec">
          <div className="in">
            <H2 id="t-sec" avant="Choisissez votre " accent="secteur" apres=" d’activité" />
            <ul className="sc-tiles">
              {SECTEURS_2027.map((s) => (
                <li key={s.slug}>
                  <Link
                    className={`sc-t tt-${s.teinte}`}
                    href={urlSecteur(s.slug)}
                    prefetch={false}
                    aria-label={`Secteur ${s.mid}`}
                  >
                    <span className="ph">
                      <PhotoSecteur
                        slug={s.slug}
                        taille={640}
                        sizes="(max-width:379px) 92vw, (max-width:899px) 50vw, 20vw"
                      />
                    </span>
                    <span className="tx">
                      <span className="pi">
                        <Icone id={s.pic} />
                      </span>
                      <b>
                        <T>{s.label}</T>
                      </b>
                      <span className="ex">
                        <T>{s.exemple}</T>
                      </span>
                      <span className="go" aria-hidden="true">
                        <span className="lab" data-l="Voir le secteur" /> <Fleche />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="band brique" id="journee" aria-labelledby="t-j">
          <div className="in">
            <H2 id="t-j" avant="Une Journée IA, adaptée à votre " accent="métier" />
            <ol className="sc-3">
              {HUB.moments.map((m) => (
                <li key={m.moment}>
                  <span className="pp">
                    <Icone id={m.icone} />
                  </span>
                  <div className="tx">
                    <em>
                      <T>{m.moment}</T>
                    </em>
                    <p>
                      <T>{m.texte}</T>
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <Link className="sc-lien-b" href="/fr/journee-ia" prefetch={false}>
              Voir la Journée IA <Fleche />
            </Link>
            <ImageDeLaPage chemin="/secteurs" />
          </div>
        </section>

        <section className="band sable" id="taches" aria-labelledby="t-t">
          <div className="in">
            <H2 id="t-t" avant="L’IA prépare le travail, vous le " accent="validez" />
            <ul className="sc-tk q4 sc-car" aria-label="Exemples de tâches par secteur">
              {HUB.exemples.map((e, k) => {
                const s = secteurParSlug(e.slug);
                const t = s?.taches[e.index];
                if (!s || !t) return null;
                return (
                  <CarteTache
                    key={s.slug}
                    rang={k}
                    icone={t.icone}
                    surtitre={s.label}
                    titre={t.titre}
                    avant={t.avant}
                    apres={t.apres}
                  />
                );
              })}
            </ul>
            <div className="m-v" aria-hidden="true">
              Faites défiler →
            </div>
          </div>
        </section>

        <section className="band peche sc-2c" id="faq" aria-labelledby="t-f">
          <div className="in">
            <H2 id="t-f" avant="Vos " accent="questions" apres=" sur l’IA dans votre secteur" />
            <BullesFaq />
            <div className="sc-r">
              <QuestionsReponses questions={HUB.faq} />
              <p className="sc-liens-faq">
                <Link href="/fr/faq/secteurs-ia" prefetch={false}>
                  Toutes les questions sur l’IA par secteur <Fleche />
                </Link>
              </p>
              <Prod statut />
              <Credits secteurs={SECTEURS_2027} />
            </div>
          </div>
        </section>

        <AppelNuit depuis="secteurs-hub-final" />
        <BarreCollee depuis="secteurs-hub-collee" />
      </div>
      <JsonLd graphe={jsonLdHub()} />
    </CadrePage2027>
  );
}
