/**
 * Tarifs, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("tarifs", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Six prestations à égalité : même carte, même taille, même corps pour le prix. Le montant de la Journée IA et la
 * règle de remboursement sont lus dans `pricing.ts` et `journee-ia-commun.ts` (voir `contenu-2027.ts`).
 * CSS : `public/refonte/pages/tarifs.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 */
import {
  ArrowRight,
  CalendarDays,
  GraduationCap,
  Globe,
  Search,
  UserRound,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  CONDITION_GARANTIE,
  REGLE_REMBOURSEMENT,
  SEUIL_REMBOURSEMENT_EUR,
} from "@/content/journee-ia-commun";
import { formatAmount } from "@/content/pricing";

import {
  APPEL_FINAL,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  ETAPES,
  FAQ,
  FAQ_TITRE,
  FIL,
  H1,
  LIEN_CGV,
  NOTE_HT,
  PRESTATIONS,
  TITRE_ETAPES,
  TITRE_PRESTATIONS,
  type IconePrestation,
} from "./contenu-2027";
import { jsonLdTarifs2027 } from "./jsonld-2027";

const ICONES: Record<IconePrestation, ReactNode> = {
  journee: <CalendarDays aria-hidden="true" focusable="false" />,
  formations: <GraduationCap aria-hidden="true" focusable="false" />,
  audit: <Search aria-hidden="true" focusable="false" />,
  coaching: <UserRound aria-hidden="true" focusable="false" />,
  "mise-en-place": <Workflow aria-hidden="true" focusable="false" />,
  "sites-web": <Globe aria-hidden="true" focusable="false" />,
};

/** « 10 000 € HT » : le seuil de la règle, calculé (jamais tapé). */
const SEUIL_HT = `${formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true })}`;

export function CorpsTarifs2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[...jsonLdTarifs2027()]} />

      {/* 1. Héros : titre, appui, appel, « En bref », puis les six pictogrammes (ancres vers les cartes) */}
      <Section etiquette="hero-heading">
        <div className="tar-hero">
          <div className="tar-hero-t">
            <FilAriane items={[...FIL]} />
            <Titre niveau={1} id="hero-heading" large texte={H1} />
            <p className="tar-appui">Six prestations, un prix affiché, des devis écrits.</p>
            <div className="tar-act">
              <BoutonAppel depuis="tarifs-hero" micro />
            </div>
            <details className="tar-bref">
              <summary>En bref</summary>
              <p data-en-bref>{EN_BREF}</p>
            </details>
          </div>
          <ul className="tar-six" aria-label="Les six prestations">
            {PRESTATIONS.map((p) => (
              <li key={p.id}>
                <a className="tar-pic" href={`#c-${p.id}`} aria-label={p.nom}>
                  {ICONES[p.icone]}
                </a>
                <span className="tar-lb">{p.nom}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* 2. Les six cartes, identiques : prix du code pour la Journée IA, « Sur devis » pour les autres */}
      <Section fond="sable" id="prestations" etiquette="t-prest">
        <Titre niveau={2} id="t-prest" texte={TITRE_PRESTATIONS} />
        <ul className="tar-liste">
          {PRESTATIONS.map((p) => (
            <li key={p.id} id={`c-${p.id}`} className="tar-carte">
              <Link className="tar-a" href={`/fr${p.href}`} prefetch={false}>
                <span className="tar-pic" aria-hidden="true">
                  {ICONES[p.icone]}
                </span>
                <h3 className="tar-nm">{p.nom}</h3>
                <span className="tar-px">{p.prix}</span>
                <span className="tar-mo">{p.mode}</span>
                <span className="tar-bn">{p.benefice}</span>
                <span className="tar-go">
                  {p.lien} <ArrowRight aria-hidden="true" focusable="false" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="tar-note">{NOTE_HT}</p>
        <p className="tar-note tar-regle">
          <strong>La règle des {SEUIL_HT} HT.</strong> {REGLE_REMBOURSEMENT.phrase}{" "}
          {CONDITION_GARANTIE}{" "}
          <Link href={`/fr${LIEN_CGV.href}`} prefetch={false}>
            {LIEN_CGV.texte}
          </Link>
          .
        </p>
      </Section>

      {/* 3. Du premier échange au devis : trois étapes, aucun délai */}
      <Section fond="peche" id="devis-etapes" etiquette="t-etapes">
        <Titre niveau={2} id="t-etapes" texte={TITRE_ETAPES} />
        <ol className="tar-etapes">
          {ETAPES.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
      </Section>

      {/* 4. Questions sur les tarifs : texte visible = FAQPage */}
      <Section id="faq" etiquette="t-faq">
        <div className="tar-faq">
          <div className="tar-faq-t">
            <Titre niveau={2} id="t-faq" large texte={FAQ_TITRE} />
            <p className="tar-maj">
              Mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
            </p>
          </div>
          <Faq id="faq-tarifs" questions={FAQ} />
        </div>
      </Section>

      {/* 5. Appel final */}
      <Section fond="mocha" id="appel-final" etiquette="t-final">
        <Titre niveau={2} id="t-final" texte={APPEL_FINAL.titre} />
        <div className="tar-fin-act">
          <BoutonAppel depuis="tarifs-fin" />
          <Link className="tar-lien" href={`/fr${APPEL_FINAL.ecrire.href}`} prefetch={false}>
            {APPEL_FINAL.ecrire.libelle}
          </Link>
        </div>
      </Section>
    </CadrePage2027>
  );
}
