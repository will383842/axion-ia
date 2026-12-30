/**
 * Fiche secteur v2027 (`/fr/secteurs/<slug>`) : composant SERVEUR. Source : maquette 27-secteurs/maquette-secteur.html
 * (exemple BTP, état du 19/12/2026) et fiches/*.html. Ordre : tâches, avant/après, vocabulaire, prix, Bras droit IA,
 * FAQ, autres secteurs. Le prix, la phrase de remboursement, la condition et la phrase du Bras droit IA sont LUS de leurs sources.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";

import {
  AppelNuit,
  AvantApres,
  BarreCollee,
  BullesFaq,
  CarteTache,
  H2,
  OffreJournee,
  Prod,
  QuestionsReponses,
  ponctuation,
  urlSecteur,
} from "./blocs";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { Feuille } from "./commun";
import { HerosSecteur } from "./HerosSecteur";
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

/** Texte citable de la fiche (« En bref »), visible sous le H1 à toutes les largeurs. */
export const enBrefSecteur = (s: Secteur2027): string => s.reponse;

export function CorpsSecteur2027({ slug }: { slug: string }) {
  const s = SECTEURS_2027.find((x) => x.slug === slug);
  if (!s) return null;
  const autres = SECTEURS_2027.filter((x) => x.slug !== s.slug);
  const titres = TITRES_FICHE[s.slug];
  const [artMots, motsAccent] = VOCABULAIRE[s.slug] ?? ["de votre ", "métier"];
  return (
    <CadrePage2027 cle="secteur">
      <Feuille />
      <FeuillePage2027 cle="secteur-fiche" />
      <div className="sc-pg">
        <HerosSecteur s={s} />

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
            <AvantApres avant={s.avant} apres={s.apres} />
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

        <OffreJournee
          lieu={
            s.slug === "collectivites_public" ? "dans votre structure" : "dans votre entreprise"
          }
        />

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
                      <span className="sf-vig" aria-hidden="true">
                        <Icone id={o.pic} />
                      </span>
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
                {s.slug === "collectivites_public" ? (
                  <Link className="lien-fl" href="/fr/pour/administrations" prefetch={false}>
                    L’IA pour les administrations <Fleche />
                  </Link>
                ) : null}
              </p>
              <Prod />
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
