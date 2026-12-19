/**
 * Tarifs, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("tarifs", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Six prestations à égalité : même carte, même taille, même corps pour le prix. Le montant de la Journée IA et la
 * règle de remboursement sont lus dans `pricing.ts` et `journee-ia-commun.ts` (voir `contenu-2027.ts`).
 * CSS : `public/refonte/pages/tarifs.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 *
 * Page modèle (19/12/2026) : héros en deux colonnes sur un dégradé pêche, six tuiles de couleur (ancres), « En bref »
 * visible (grille A1), cartes à pastille colorée, règle de remboursement à côté du tampon, étapes sur une « feuille »,
 * FAQ à la première question ouverte (A3), bandeau de nuit commun (`BandeauNuit`).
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
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CONDITION_GARANTIE, REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";

import {
  APPEL_FINAL,
  APPUI,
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
  TITRE_REGLE,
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

export function CorpsTarifs2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[...jsonLdTarifs2027()]} />

      {/* 1. Héros : titre, appui, appel, « En bref » visible ; à droite, les six tuiles (ancres vers les cartes) */}
      <section className="tar-hero" aria-labelledby="hero-heading">
        <div className="p27-in tar-hero-g">
          <div className="tar-hero-t">
            <FilAriane items={[...FIL]} />
            <Titre niveau={1} id="hero-heading" large texte={H1} />
            <p className="tar-appui">{APPUI}</p>
            <div className="tar-act">
              <BoutonAppel depuis="tarifs-hero" micro />
            </div>
            <p className="tar-bref" data-en-bref>
              {EN_BREF}
            </p>
          </div>
          <ul className="tar-six" aria-label="Les six prestations">
            {PRESTATIONS.map((p) => (
              <li key={p.id}>
                <a className="tar-tuile" href={`#c-${p.id}`} aria-label={p.nom}>
                  {ICONES[p.icone]}
                </a>
                <span className="tar-lb" aria-hidden="true">
                  {p.nom}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 2. Les six cartes, identiques : prix du code pour la Journée IA, « Sur devis » pour les autres */}
      <Section fond="sable" id="prestations" etiquette="t-prest">
        <Titre niveau={2} id="t-prest" large texte={TITRE_PRESTATIONS} />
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
                  <span className="tar-go-t">{p.lien}</span>{" "}
                  <ArrowRight aria-hidden="true" focusable="false" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="tar-note">{NOTE_HT}</p>

        {/* La règle, mot pour mot, avec sa condition et le lien CGV, dans le même bloc que le tampon (A21, V8) */}
        <div className="tar-regle">
          <Image
            className="tar-tampon"
            src="/refonte/pages/journee-ia/tampon.svg"
            alt=""
            width={140}
            height={140}
            unoptimized
            loading="lazy"
          />
          <div>
            <Titre niveau={2} id="t-regle" texte={TITRE_REGLE} />
            <p>
              {REGLE_REMBOURSEMENT.phrase} {CONDITION_GARANTIE}{" "}
              <Link href={`/fr${LIEN_CGV.href}`} prefetch={false}>
                {LIEN_CGV.texte}
              </Link>
              .
            </p>
          </div>
        </div>
      </Section>

      {/* 3. Du premier échange au devis : trois étapes sur une feuille, aucun délai */}
      <Section fond="peche" id="devis-etapes" etiquette="t-etapes">
        <div className="tar-etapes-g">
          <Titre niveau={2} id="t-etapes" texte={TITRE_ETAPES} />
          <ol className="tar-papier">
            {ETAPES.map((e) => (
              <li key={e}>
                <i aria-hidden="true" />
                {e}
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {/* 4. Questions sur les tarifs : texte visible = FAQPage, la première ouverte */}
      <Section id="faq" etiquette="t-faq">
        <div className="tar-faq">
          <div className="tar-faq-t">
            <Titre niveau={2} id="t-faq" large texte={FAQ_TITRE} />
            <p className="tar-maj">
              Mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
            </p>
          </div>
          <Faq id="faq-tarifs" questions={FAQ} premiereOuverte />
        </div>
      </Section>

      {/* 5. Appel final : bandeau de nuit commun, calendrier à droite (ordinateur) */}
      <BandeauNuit
        titre={APPEL_FINAL.titre}
        visuel={
          <Image
            src="/refonte/pages/tarifs/calendrier.svg"
            alt=""
            width={360}
            height={240}
            unoptimized
            loading="lazy"
          />
        }
      >
        <BoutonAppel depuis="tarifs-fin" micro />
        <Link className="tar-lien" href={`/fr${APPEL_FINAL.ecrire.href}`} prefetch={false}>
          {APPEL_FINAL.ecrire.libelle}
        </Link>
      </BandeauNuit>
    </CadrePage2027>
  );
}
