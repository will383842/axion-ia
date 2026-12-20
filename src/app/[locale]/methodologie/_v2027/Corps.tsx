/**
 * La Méthodologie, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("methodologie", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/methodo-transparence.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 * Tout le texte vient de `contenu-2027.ts` ; aucun prix, aucune durée, aucun montant tapé ici.
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildFaqJsonLd } from "@/lib/seo";

import {
  APPEL_FINAL,
  BRAS_DROIT,
  CALCUL,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  FACON,
  FAQ,
  FIL,
  H1,
  LIEN_JOURNEE,
  MICRO,
  PUBLICS,
  REGLE,
  TEMPS,
} from "./contenu-2027";
import { jsonLdMethodologie2027 } from "./jsonld-2027";
import {
  Fleche,
  ILLUSTRATIONS_TEMPS,
  Icone,
  PiedProduction,
  RouteMethode,
  VisuelBrasDroit,
  type NomIcone,
} from "./visuels";

const FEUILLE = "methodo-transparence";
const ICONES_LIVRE: NomIcone[] = ["sun", "chart", "plug", "target"];
const ICONES_FORMULE: NomIcone[] = ["list", "repeat", "clock", "gauge", "euro"];
const OPERATEURS = ["×", "×", "="] as const;
const ICONES_EXEMPLES: NomIcone[] = ["search", "doc", "euro", "cal", "users", "mail"];
const ICONES_FACON: NomIcone[] = ["compass", "lock", "chart"];
const ARIA_DETAIL = [
  "Voir le détail de la Journée IA",
  "Voir le détail du rapport chiffré",
  "Voir le détail de la mise en place",
  "Voir le détail des gains mesurés",
] as const;

export function CorpsMethodologie2027() {
  return (
    <CadrePage2027 cle="methodologie">
      <FeuillePage2027 cle={FEUILLE} />
      <JsonLd graphe={jsonLdMethodologie2027()} />
      <JsonLd
        graphe={[buildFaqJsonLd({ items: FAQ.map((x) => ({ question: x.q, answer: x.r })) })]}
      />

      {/* 1. Héros : titre, phrase citable, un seul bouton principal ; le visuel suit le texte au téléphone */}
      <section className="hero pg-hero duo" aria-labelledby="hero-heading">
        <div className="in">
          <div className="pg-tx">
            <FilAriane items={FIL} classe="pg-ariane" />
            <h1 className="pg-h1" id="hero-heading">
              {H1.avant}
              <em className="acc">{H1.accent}</em>
            </h1>
            <div className="pg-intro" data-en-bref>
              <p>{EN_BREF}</p>
            </div>
            <div className="pg-act">
              <BoutonAppel depuis="methodologie" classe="btn-p" fleche={<Fleche />} />
            </div>
            <p className="micro pg-micro">{MICRO}</p>
            <details className="pg-more pg-infos">
              <summary>Voir les infos de la page</summary>
              <p className="chip">
                {PUBLICS.map((p, i) => (
                  <span key={p}>
                    {i > 0 ? <i> · </i> : null}
                    {p}
                  </span>
                ))}
              </p>
              <p className="pg-lien-i">
                <Link className="pg-lien" href={LIEN_JOURNEE.href} prefetch={false}>
                  {LIEN_JOURNEE.libelle}
                </Link>
              </p>
            </details>
          </div>
          <figure className="pg-vis">
            <RouteMethode />
            <p className="pg-cachet" aria-hidden="true">
              <span>4 temps</span>
              <small>méthode</small>
            </p>
          </figure>
        </div>
      </section>
      <span id="hero-fin" />

      {/* 2. Les quatre temps */}
      <section className="band peche" id="temps" aria-labelledby="t-temps">
        <div className="in">
          <div className="pg-tete">
            <h2 className="h2 large" id="t-temps">
              Les 4 temps de la <em className="acc">méthode</em>
            </h2>
          </div>
          <div
            className="pg-rail k4"
            data-rail
            role="region"
            tabIndex={0}
            aria-label="Les 4 temps de la méthode, faites défiler de côté"
          >
            {TEMPS.map((t, i) => {
              const Ill = ILLUSTRATIONS_TEMPS[i]!;
              return (
                <article key={t.nom} className="pg-card" aria-labelledby={`et${i}`}>
                  <span className="num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <figure className="ill">
                    <Ill />
                  </figure>
                  <h3 id={`et${i}`}>{t.nom}</h3>
                  <p>{t.appui}</p>
                  <details className="pg-more">
                    <summary aria-label={ARIA_DETAIL[i]}>Le détail</summary>
                    <p>{t.detail}</p>
                  </details>
                  <span className="pg-livre">
                    <Icone nom={ICONES_LIVRE[i] ?? "target"} />
                    {t.livre}
                  </span>
                  {t.lien ? (
                    <Link className="pg-go" href={t.lien.href} prefetch={false}>
                      {t.lien.libelle} <Fleche />
                    </Link>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Chaque gain se calcule */}
      <section className="band encre" id="gain" aria-labelledby="t-gain">
        <div className="in">
          <div className="pg-tete">
            <h2 className="h2" id="t-gain">
              Chaque gain se <em className="acc">calcule</em>
            </h2>
            <p className="pg-sous">{CALCUL.sous}</p>
          </div>
          <ol className="pg-formule" aria-label="Comment un gain est chiffré">
            {CALCUL.maillons.map((m, i) => (
              <Maillon key={m} i={i} libelle={m} dernier={i === CALCUL.maillons.length - 1} />
            ))}
          </ol>
          <p className="pg-p-titre">{CALCUL.titreExemples}</p>
          <ul className="pg-puces" aria-label="Exemples de tâches">
            {CALCUL.exemples.map((e, i) => (
              <li key={e}>
                <Icone nom={ICONES_EXEMPLES[i] ?? "doc"} />
                {e}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. Le Bras droit IA : la phrase validée, aucune fonction */}
      <section className="band safran" id="bras-droit" aria-labelledby="t-bd">
        <div className="in">
          <div className="pg-bd">
            <div>
              <h2 className="h2" id="t-bd">
                {BRAS_DROIT.titre.avant}
                <em className="acc">{BRAS_DROIT.titre.accent}</em>
              </h2>
              <details className="pg-more" style={{ marginTop: 12 }}>
                <summary>Voir le détail du Bras droit IA</summary>
                <blockquote>{BRAS_DROIT.phrase}</blockquote>
                <p className="pg-mini">{BRAS_DROIT.evolue}</p>
              </details>
            </div>
            <figure>
              <VisuelBrasDroit />
            </figure>
          </div>
        </div>
      </section>

      {/* 5. Notre façon de travailler + règle de remboursement */}
      <section className="band brique" id="facon" aria-labelledby="t-facon">
        <div className="in">
          <div className="pg-tete">
            <h2 className="h2" id="t-facon">
              Notre façon de <em className="acc">travailler</em>
            </h2>
          </div>
          <ul className="pg-3">
            {FACON.map((f, i) => (
              <li key={f}>
                <Icone nom={ICONES_FACON[i] ?? "chart"} />
                <div>
                  <h3>{f}</h3>
                </div>
              </li>
            ))}
          </ul>
          <div className="pg-regle">
            <b>{REGLE.phrase}</b>
            <span>{REGLE.suite}</span>
            <span className="micro">
              {REGLE.presence}{" "}
              <Link href={REGLE.cgv.href} prefetch={false}>
                {REGLE.cgv.libelle}
              </Link>
            </span>
          </div>
        </div>
      </section>

      {/* 6. Questions fréquentes (texte visible = FAQPage) */}
      <section className="band pg-faq" aria-labelledby="t-faq">
        <div className="in pg-faq-g">
          <h2 className="h2" id="t-faq">
            Questions sur la méthode
          </h2>
          <div className="pg-faq-l">
            {FAQ.map((x, i) => (
              <details key={x.q} name="faq" open={i === 0 ? true : undefined}>
                <summary data-faq-q>{x.q}</summary>
                <p data-faq-a>{x.r}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Dernier écran : un seul bouton principal */}
      <section className="band encre" aria-labelledby="t-fin">
        <div className="in pg-fin">
          <h2 id="t-fin">
            {APPEL_FINAL.titre.avant}
            <em className="acc">{APPEL_FINAL.titre.accent}</em>
          </h2>
          <BoutonAppel depuis="methodologie" classe="btn-p" fleche={<Fleche />} />
          <p className="micro pg-fin-m">{MICRO}</p>
          <p className="pg-fin-q">
            Une question ?{" "}
            <Link className="pg-lien" href="/fr/contact" prefetch={false}>
              Nous écrire
            </Link>
            .
          </p>
        </div>
      </section>
      <PiedProduction iso={DATE_MAJ_ISO} lisible={DATE_MAJ_LISIBLE} />
    </CadrePage2027>
  );
}

/** Un maillon de la formule, suivi de son opérateur (× × = puis la flèche vers les euros). */
function Maillon({ i, libelle, dernier }: { i: number; libelle: string; dernier: boolean }) {
  return (
    <>
      <li className={dernier ? "pg-fm fin-eur" : "pg-fm"}>
        <Icone nom={ICONES_FORMULE[i] ?? "list"} />
        {libelle}
      </li>
      {i < OPERATEURS.length ? (
        <li className="pg-op" aria-hidden="true">
          {OPERATEURS[i]}
        </li>
      ) : i === OPERATEURS.length ? (
        <li className="pg-op fl" aria-hidden="true">
          <span className="v">↓</span>
          <span className="h">→</span>
        </li>
      ) : null}
    </>
  );
}
