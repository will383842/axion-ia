/**
 * Fiche secteur v2027 (`/fr/secteurs/<slug>`) : composant SERVEUR. Source : maquette 27-secteurs/maquette-secteur.html
 * (exemple BTP, état du 19/12/2026) et fiches/*.html. Ordre : tâches, avant/après, vocabulaire, prix, Bras droit IA,
 * FAQ, autres secteurs. Le prix, le seuil de la règle, la condition et la phrase du Bras droit IA sont LUS de leurs sources.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT, SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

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
  Prod,
  QuestionsReponses,
  Vignette,
  PhotoSecteur,
  urlSecteur,
} from "./blocs";
import { Feuille } from "./commun";
import { SECTEURS_2027, TITRES_FICHE, type Secteur2027 } from "./contenu-2027";
import { Fleche, Icone } from "./icones";
import { jsonLdSecteur } from "./jsonld-2027";
import { T } from "./typo";

/** Titre « Le vocabulaire du BTP, tel quel » : article et nom court de chaque métier. */
const VOCABULAIRE: Readonly<Record<string, readonly [string, string]>> = {
  comptabilite_finance: ["de la ", "comptabilité"],
  btp_immobilier: ["du ", "BTP"],
  restauration_hotellerie: ["de la ", "restauration"],
  sante_medecine: ["de la ", "santé"],
  juridique: ["du ", "droit"],
  commerce_retail: ["du ", "commerce"],
  industrie_logistique: ["de l’", "industrie"],
  artisanat_services: ["de l’", "artisanat"],
  rh_recrutement: ["des ", "RH"],
  collectivites_public: ["des ", "collectivités"],
};

const insecable = (t: string): string => t.replace(/[\u202f\u00a0 ]/g, "\u00a0");
const ponctuation = (t: string): string => t.replace(/ ([:;?!»€%])/g, "\u00a0$1");

/** Texte citable de la fiche (« En bref »), visible sous le H1 à toutes les largeurs. */
export const enBrefSecteur = (s: Secteur2027): string => s.reponse;

export function CorpsSecteur2027({ slug }: { slug: string }) {
  const s = SECTEURS_2027.find((x) => x.slug === slug);
  if (!s) return null;
  const autres = SECTEURS_2027.filter((x) => x.slug !== s.slug);
  const titres = TITRES_FICHE[s.slug];
  const [artMots, motsAccent] = VOCABULAIRE[s.slug] ?? ["de votre ", "métier"];
  const seuil = insecable(`${formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true })} HT`);
  const prix = insecable(formatTierPrice(JOURNEE_IA_TIER));
  return (
    <CadrePage2027 cle="secteur">
      <Feuille />
      <div className="sc-pg">
        <section className="band mocha sc-hero sombre" aria-labelledby="hero-heading">
          <div className="in">
            <div>
              <FilAriane
                items={[
                  { href: "/fr", nom: "Accueil" },
                  { href: "/fr/secteurs", nom: "Secteurs" },
                  { nom: s.label },
                ]}
              />
              <span className="sc-pastille">
                <span className="pp">
                  <Icone id={s.pic} />
                </span>
                Secteur · <T>{s.label}</T>
              </span>
              <h1 className="sc-h1 long" id="hero-heading">
                <T>{s.h1}</T>
              </h1>
              <div className="sc-bref">
                <p data-en-bref>
                  <T>{enBrefSecteur(s)}</T>
                </p>
              </div>
              <div className="sc-act">
                <BoutonPlein depuis={`secteur-${s.slug}`} />
                <a className="lien-fl" href="#taches">
                  Voir les tâches ↓
                </a>
              </div>
              <Micro />
            </div>
            <figure className="sc-ph">
              <PhotoSecteur
                slug={s.slug}
                taille={1200}
                sizes="(max-width:899px) 100vw, 560px"
                alt={s.alt}
                haute
              />
              <figcaption>
                Photo d’illustration :{" "}
                <a href={s.credit.url} rel="nofollow noopener" target="_blank">
                  {s.credit.nom}, Unsplash
                </a>
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="band" id="taches" aria-labelledby="t-t">
          <div className="in">
            <H2 id="t-t" avant="Ce que vous ne refaites plus " accent="de zéro" />
            <ul className="sc-tk q5 sc-car" aria-label="Tâches préparées par l’IA pour ce secteur">
              {s.taches.map((t, i) => (
                <CarteTache
                  key={t.titre}
                  rang={i}
                  icone={t.icone}
                  numero={i + 1}
                  titre={t.titre}
                  avant={t.avant}
                  apres={t.apres}
                />
              ))}
            </ul>
            <div className="m-v" aria-hidden="true">
              Faites défiler →
            </div>
          </div>
        </section>

        <section className="band sable" id="avant-apres" aria-labelledby="t-ap">
          <div className="in">
            {titres ? (
              <H2
                id="t-ap"
                avant={titres.apresAvant[0]}
                accent={titres.apresAvant[1]}
                apres={titres.apresAvant[2]}
              />
            ) : (
              <H2 id="t-ap" avant="Ce qui change, en un coup d’" accent="œil" />
            )}
            <div className="sc-ap">
              <div className="pn av">
                <em>Aujourd’hui</em>
                <p>
                  <T>{s.avant}</T>
                </p>
                <SvgAvant />
              </div>
              <div className="fl" aria-hidden="true">
                <Fleche />
              </div>
              <div className="pn ap">
                <em>Avec l’IA</em>
                <p>
                  <T>{s.apres}</T>
                </p>
                <SvgApres />
              </div>
            </div>
          </div>
        </section>

        <section className="band sc-2c" id="vos-mots" aria-labelledby="t-l">
          <div className="in">
            <H2
              id="t-l"
              avant={titres ? titres.mots[0] : `Le vocabulaire ${artMots}`}
              accent={titres ? titres.mots[1] : motsAccent}
              apres={titres ? titres.mots[2] : ", tel quel"}
            />
            <ul className="sc-lex">
              {s.lexique.map((m) => (
                <li key={m}>
                  <T>{m}</T>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="band peche" id="offre" aria-labelledby="t-o">
          <div className="in">
            <H2 id="t-o" avant="La Journée IA, chez " accent="vous" />
            <div className="sc-of">
              <div className="prix">
                <b>{prix}</b>
                <span>la journée, dans vos locaux, partout en France</span>
              </div>
              <div className="reg">
                <p className="f">
                  Au moins {seuil} de gains identifiés par an. Sinon, la journée est remboursée
                  intégralement.
                </p>
                <div className="cond">
                  <p className="c">{ponctuation(REGLE_REMBOURSEMENT.condition)}</p>
                  <p>
                    <Link
                      className="cg"
                      href="/fr/conditions-generales#article-47"
                      prefetch={false}
                    >
                      Voir les conditions (CGV, article 47)
                    </Link>
                  </p>
                </div>
                <p>
                  <Link className="btn-p" href="/fr/journee-ia" prefetch={false}>
                    Voir la Journée IA <Fleche />
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="band mocha" id="bras-droit" aria-labelledby="t-b">
          <div className="in">
            <div className="sc-bd">
              <div>
                <H2 id="t-b" avant="Après la journée, le temps gagné " accent="continue" />
                <details className="sc-plus sans-lib" data-m>
                  <summary>Le Bras droit IA</summary>
                  <p data-bd>
                    <T>{ponctuation(BRAS_DROIT_IA.ligne)}</T>
                  </p>
                  <p>De nouveaux outils s’ajoutent au fil du temps.</p>
                </details>
              </div>
              <div className="vis">
                <SvgBrasDroit />
              </div>
            </div>
          </div>
        </section>

        <section className="band mocha sc-2c" id="faq" aria-labelledby="t-f">
          <div className="in">
            <H2 id="t-f" avant="Vos " accent="questions" apres={` sur l’IA dans ${s.dans}`} />
            <BullesFaq />
            <div className="sc-r">
              <QuestionsReponses questions={s.faq} />
            </div>
          </div>
        </section>

        <section className="band sable serre sc-2c" id="autres" aria-labelledby="t-a">
          <div className="in">
            <H2 id="t-a" avant="L’IA dans les autres " accent="secteurs" />
            <div className="sc-r">
              <ul className="sc-pills">
                {autres.map((o) => (
                  <li key={o.slug}>
                    <Link href={urlSecteur(o.slug)} prefetch={false}>
                      <Vignette slug={o.slug} />
                      <span>
                        <T>{o.label}</T>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="sc-nul">
                <Link className="lien-fl" href="/fr/secteurs" prefetch={false}>
                  Voir les {SECTEURS_2027.length} secteurs <Fleche />
                </Link>
              </p>
              <Prod />
              <Credits secteurs={[s]} />
            </div>
          </div>
        </section>

        <AppelNuit depuis={`secteur-${s.slug}-final`} />
        <BarreCollee depuis={`secteur-${s.slug}-collee`} />
      </div>
      <JsonLd graphe={jsonLdSecteur(s)} />
    </CadrePage2027>
  );
}

function SvgAvant() {
  return (
    <svg className="v" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
      <g transform="rotate(-8 60 50)">
        <rect x="14" y="20" width="76" height="62" rx="8" fill="var(--color-pep-safran)" />
        <rect x="26" y="38" width="46" height="7" rx="3.5" fill="var(--color-ink)" opacity=".5" />
        <rect x="26" y="52" width="32" height="7" rx="3.5" fill="var(--color-ink)" opacity=".3" />
      </g>
      <g transform="rotate(6 130 60)">
        <rect x="96" y="40" width="70" height="58" rx="8" fill="var(--color-terracotta-on-mocha)" />
        <rect x="108" y="58" width="44" height="7" rx="3.5" fill="var(--color-ink)" opacity=".5" />
      </g>
      <g transform="rotate(-3 90 110)">
        <rect x="40" y="86" width="84" height="48" rx="8" fill="var(--color-mocha-fg)" />
        <rect x="52" y="104" width="52" height="7" rx="3.5" fill="var(--color-ink)" opacity=".4" />
      </g>
    </svg>
  );
}

function SvgApres() {
  return (
    <svg className="v" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
      <rect x="24" y="24" width="152" height="104" rx="14" fill="var(--color-mocha-fg)" />
      <rect x="40" y="44" width="120" height="12" rx="6" fill="var(--color-terracotta)" />
      <rect x="40" y="68" width="92" height="12" rx="6" fill="var(--color-sand-deep)" />
      <rect x="40" y="92" width="104" height="12" rx="6" fill="var(--color-sand-deep)" />
      <circle cx="160" cy="112" r="22" fill="var(--color-hm-corail-clair)" />
      <path
        d="m150 112 7 7 13-15"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SvgBrasDroit() {
  return (
    <svg viewBox="0 0 320 300" role="presentation" aria-hidden="true" focusable="false">
      <rect x="30" y="224" width="260" height="46" rx="10" fill="var(--color-pep-safran)" />
      <rect x="48" y="238" width="90" height="10" rx="5" fill="var(--color-ink)" opacity=".5" />
      <rect x="52" y="160" width="100" height="56" rx="10" fill="var(--color-mocha-fg)" />
      <rect
        x="168"
        y="160"
        width="100"
        height="56"
        rx="10"
        fill="var(--color-terracotta-on-mocha)"
      />
      <rect x="100" y="96" width="100" height="56" rx="10" fill="var(--color-hm-corail-clair)" />
      <g transform="rotate(8 236 56)">
        <rect
          x="196"
          y="28"
          width="90"
          height="52"
          rx="10"
          fill="none"
          stroke="var(--color-pep-safran)"
          strokeWidth="4"
          strokeDasharray="8 8"
        />
      </g>
      <path
        d="M236 20v16M228 28h16"
        stroke="var(--color-pep-safran)"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
