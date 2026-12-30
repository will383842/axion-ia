/**
 * La Méthodologie, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("methodologie", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/methodo-transparence.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 * Tout le texte vient de `contenu-2027.ts` ; aucun prix, aucune durée, aucun montant tapé ici.
 */
import Link from "next/link";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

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
  PUBLICS,
  REGLE,
  TEMPS,
} from "./contenu-2027";
import { FAQ_RETROUVEE_METHODE, SUJET_FAQ_RETROUVEE_METHODE } from "./faq-retrouvee-2027";
import { jsonLdMethodologie2027 } from "./jsonld-2027";
import {
  EspaceBrasDroit,
  Picto,
  PiedProduction,
  SceneTemps,
  SchemaMethode,
  type NomPicto,
} from "./visuels";

const FEUILLE = "methodo-transparence";

/** Décor de la maquette, dans l'ordre des listes du contenu. */
const PICTOS_LIVRE: readonly NomPicto[] = ["soleil", "courbe", "prise", "cible"];
const PICTOS_MAILLON: readonly NomPicto[] = ["liste", "repetition", "horloge", "jauge", "euro"];
const OPERATEURS = ["×", "×", "=", "→"] as const;
const PICTOS_EXEMPLE: readonly NomPicto[] = [
  "recherche",
  "document",
  "euro",
  "calendrier",
  "equipe",
  "courrier",
];
const PICTOS_FACON: readonly NomPicto[] = ["boussole", "cadenas", "courbe"];

export function CorpsMethodologie2027() {
  return (
    <CadrePage2027 cle="methodologie">
      <FeuillePage2027 cle={FEUILLE} />
      <JsonLd graphe={jsonLdMethodologie2027()} />

      {/* 1. Héros : titre, phrase citable, un seul bouton principal */}
      <section className="mt-hero" aria-labelledby="hero-heading">
        <div className="p27-in mt-hero-in">
          <div className="mt-tx">
            <FilAriane items={FIL} />
            <Titre niveau={1} id="hero-heading" texte={H1} />
            <p className="mt-intro" data-en-bref>
              {EN_BREF}
            </p>
            <div className="mt-actions">
              <BoutonAppel depuis="methodologie" micro />
            </div>
            <p className="mt-chip">{PUBLICS.join(" · ")}</p>
            <Link className="mt-lien" href={LIEN_JOURNEE.href} prefetch={false}>
              {LIEN_JOURNEE.libelle}
            </Link>
            <p className="mt-date">
              Dernière révision : <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <figure className="mt-vis">
            <SchemaMethode />
            <p className="mt-cachet" aria-hidden="true">
              <span>4 temps</span>
              <small>méthode</small>
            </p>
          </figure>
        </div>
      </section>

      {/* 2. Les quatre temps (texte visible = HowTo du JSON-LD) */}
      <Section fond="peche" id="temps" etiquette="t-temps">
        <Titre
          niveau={2}
          id="t-temps"
          large
          texte={{ avant: "Les 4 temps de la ", accent: "méthode" }}
        />
        <ol className="mt-cartes">
          {TEMPS.map((t, i) => (
            <li key={t.nom} id={`temps-${i + 1}`}>
              <article aria-labelledby={`et-${i + 1}`}>
                <span className="mt-num" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="mt-ill">
                  <SceneTemps rang={i} />
                </div>
                <h3 id={`et-${i + 1}`}>{t.nom}</h3>
                <p className="mt-appui">{t.appui}</p>
                <details className="mt-plus">
                  <summary>Le détail</summary>
                  <p>{t.detail}</p>
                </details>
                <p className="mt-livre">
                  <Picto nom={PICTOS_LIVRE[i]!} />
                  {t.livre}
                </p>
                {t.lien ? (
                  <Link className="mt-lien" href={t.lien.href} prefetch={false}>
                    {t.lien.libelle}
                  </Link>
                ) : null}
              </article>
            </li>
          ))}
        </ol>
      </Section>

      {/* 3. Chaque gain se calcule */}
      <Section fond="encre" id="gain" etiquette="t-gain">
        <Titre niveau={2} id="t-gain" texte={{ avant: "Chaque gain se ", accent: "calcule" }} />
        <p className="mt-sous">{CALCUL.sous}</p>
        <ol className="mt-formule" aria-label="Comment un gain est chiffré">
          {CALCUL.maillons.map((m, i) => (
            <li key={m} className={i === CALCUL.maillons.length - 1 ? "mt-fin" : undefined}>
              <Picto nom={PICTOS_MAILLON[i]!} />
              <span>{m}</span>
              {OPERATEURS[i] ? (
                <span className="mt-op" aria-hidden="true">
                  {OPERATEURS[i]}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
        <p className="mt-sous">{CALCUL.titreExemples}</p>
        <ul className="mt-puces" aria-label="Exemples de tâches">
          {CALCUL.exemples.map((e, i) => (
            <li key={e}>
              <Picto nom={PICTOS_EXEMPLE[i]!} />
              {e}
            </li>
          ))}
        </ul>
      </Section>

      {/* 4. Le Bras droit IA : la phrase validée, aucune fonction */}
      <Section fond="safran" id="bras-droit" etiquette="t-bd">
        <div className="mt-bd">
          <div>
            <Titre niveau={2} id="t-bd" large texte={BRAS_DROIT.titre} />
            <details className="mt-detail" open>
              <summary className="mt-lien">Voir le détail du Bras droit IA</summary>
              <blockquote className="mt-cite">{BRAS_DROIT.phrase}</blockquote>
              <p className="mt-sous">{BRAS_DROIT.evolue}</p>
            </details>
          </div>
          <div className="mt-bd-vis">
            <EspaceBrasDroit />
          </div>
        </div>
      </Section>

      {/* 5. Notre façon de travailler + règle de remboursement */}
      <Section fond="brique" id="facon" etiquette="t-facon">
        <Titre niveau={2} id="t-facon" texte={{ avant: "Notre façon de ", accent: "travailler" }} />
        <ul className="mt-trois">
          {FACON.map((f, i) => (
            <li key={f.titre}>
              <Picto nom={PICTOS_FACON[i]!} />
              <div>
                <h3>{f.titre}</h3>
                <p>{f.texte}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-regle">
          <p>
            <b>{REGLE.phrase}</b> {REGLE.suite}
          </p>
          <p className="mt-cond">{REGLE.presence}</p>
          <p className="mt-cond">
            {REGLE.condition}{" "}
            <Link href={REGLE.cgv.href} prefetch={false}>
              {REGLE.cgv.libelle}
            </Link>
          </p>
        </div>
      </Section>

      {/* 6. Questions fréquentes (texte visible = FAQPage) */}
      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" large texte="Questions sur la méthode" />
        <Faq id="faq-methodologie" questions={FAQ} enPlus={FAQ_RETROUVEE_METHODE} />
      </Section>

      {/* 7. Dernier écran : le bandeau de nuit commun, un seul bouton principal */}
      <BandeauNuit titre={APPEL_FINAL.titre}>
        <BoutonAppel depuis="methodologie" micro />
        <p className="mt-fin-q">
          Une question ?{" "}
          <Link className="mt-lien" href="/fr/contact" prefetch={false}>
            Nous écrire
          </Link>
          .
        </p>
      </BandeauNuit>
      <PiedProduction iso={DATE_MAJ_ISO} lisible={DATE_MAJ_LISIBLE} />
      <FaqRetrouvee sujet={SUJET_FAQ_RETROUVEE_METHODE} questions={FAQ_RETROUVEE_METHODE} />
    </CadrePage2027>
  );
}
