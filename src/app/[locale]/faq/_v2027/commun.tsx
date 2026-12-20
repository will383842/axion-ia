/**
 * Éléments communs aux corps FAQ et AI Act v2027 : composants SERVEUR, aucun JavaScript client.
 * Les adresses sont écrites SANS préfixe de locale ; `adresse()` pose `/fr` (une seule locale, jamais de 301 par clic).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { MENTION_IA } from "./contenu-2027";

export const CLE_FEUILLE = "faq";

export const adresse = (href: string): string => `/fr${href === "/" ? "" : href}`;

export function Fleche() {
  return (
    <svg className="fq-fl" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 12h13m-5-6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Feuille() {
  return <FeuillePage2027 cle={CLE_FEUILLE} />;
}

export function LienFleche({
  href,
  children,
  etiquette,
}: {
  href: string;
  children: ReactNode;
  etiquette?: string;
}) {
  return (
    <Link href={adresse(href)} prefetch={false} className="fq-lien" aria-label={etiquette}>
      {children}
      <Fleche />
    </Link>
  );
}

/** Dernier écran : appel (premier contact lu de `PREMIER_CONTACT`) et lien « Nous écrire ». */
export const FINALE_FAQ: TexteAccent = {
  avant: "Des heures rendues ",
  accent: "chaque semaine",
  apres: " ? Parlons-en.",
};
const IMG = "/refonte/pages/faq";

export function AppelFinal({
  depuis,
  titre = FINALE_FAQ,
  appui = "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  visuel = true,
}: {
  depuis: string;
  titre?: TexteAccent;
  appui?: string;
  /** Image de nuit sous le bloc (maquette 24-faq) ; absente de la page AI Act. */
  visuel?: boolean;
}) {
  return (
    <Section fond="mocha" id="appel-final" etiquette="titre-final">
      <div className="fq-final">
        <Titre niveau={2} texte={titre} id="titre-final" />
        <p className="fq-appui">{appui}</p>
        <div className="fq-actions">
          <div>
            <BoutonAppel depuis={depuis} micro />
          </div>
          <Link href={adresse("/contact")} prefetch={false}>
            Une question ? Nous écrire
          </Link>
        </div>
      </div>
      {visuel ? (
        <picture className="fq-nuit">
          <source media="(max-width:767px)" srcSet={`${IMG}/nuit-m.svg`} width="390" height="180" />
          <img
            src={`${IMG}/nuit-d.svg`}
            alt=""
            width="1440"
            height="300"
            loading="lazy"
            decoding="async"
          />
        </picture>
      ) : null}
    </Section>
  );
}

/** Mention « contenu rédigé avec l'aide de l'IA » (article 50 du règlement européen), lien vers la Transparence IA. */
export function MentionIA() {
  return (
    <p className="fq-ia">
      <strong>Contenu rédigé avec l’aide de l’IA</strong>
      {MENTION_IA}{" "}
      <Link href={adresse("/transparence")} prefetch={false}>
        Transparence IA
      </Link>
    </p>
  );
}

export function DateMaj({ iso, lisible }: { iso: string; lisible: string }) {
  return (
    <p className="fq-maj">
      Mis à jour le <time dateTime={iso}>{lisible}</time>
    </p>
  );
}
