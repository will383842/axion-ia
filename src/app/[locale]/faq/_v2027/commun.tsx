/**
 * Éléments communs aux corps FAQ et « Former vos équipes » v2027 : composants SERVEUR, aucun JavaScript client.
 * Les adresses sont écrites SANS préfixe de locale ; `adresse()` pose `/fr` (une seule locale, jamais de 301 par clic).
 */
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import Link from "next/link";
import type { ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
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
  apres: "\u202f? Parlons-en.",
};
const IMG = "/refonte/pages/faq";

export function AppelFinal({
  depuis,
  titre = FINALE_FAQ,
  appui = "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  bandeau = true,
}: {
  depuis: string;
  titre?: TexteAccent;
  appui?: string;
  /** Bandeau de fin commun. Faux : ancien bloc, gardé pour la page « Former vos équipes » (hors FAQ). */
  bandeau?: boolean;
}) {
  if (bandeau) {
    return (
      <BandeauNuit etiquette="titre-final" titre={titre} appui={appui}>
        <BoutonAppel depuis={depuis} />
        <Link href={adresse("/contact")} prefetch={false}>
          Une question ? Nous écrire
        </Link>
      </BandeauNuit>
    );
  }
  return (
    <section id="appel-final" aria-labelledby="titre-final" className="fq-fin">
      <div className="p27-in fq-final">
        <Titre niveau={2} texte={titre} id="titre-final" />
        <p className="fq-appui">{appui}</p>
        <div className="fq-actions">
          <BoutonAppel depuis={depuis} classe="fq-btn" fleche={<Fleche />} />
          <Link href={adresse("/contact")} prefetch={false}>
            Une question ? Nous écrire
          </Link>
        </div>
      </div>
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
    </section>
  );
}

/** Mention « contenu rédigé avec l'aide de l'IA », lien vers la Transparence IA. */
export function MentionIA({
  quiSommesNous = false,
  repliable = false,
}: {
  quiSommesNous?: boolean;
  /** Fiche FAQ : repliée au téléphone (`<details>` fermé), affichée de force dès 768 px (CSS). */
  repliable?: boolean;
}) {
  if (repliable) {
    return (
      <details className="fq-repli fq-ia fq-ia--rep">
        <summary>
          <strong>Contenu rédigé avec l’aide de l’IA</strong>
        </summary>
        {MENTION_IA}{" "}
        <Link href={adresse("/transparence")} prefetch={false}>
          Transparence IA
        </Link>
      </details>
    );
  }
  return (
    <p className={quiSommesNous ? "fq-k-ia" : "fq-ia"}>
      <strong>Contenu rédigé avec l’aide de l’IA</strong>
      {MENTION_IA}{" "}
      <Link href={adresse("/transparence")} prefetch={false}>
        Transparence IA
      </Link>
      {quiSommesNous ? (
        <>
          {" · "}
          <Link href={adresse("/a-propos")} prefetch={false}>
            Qui sommes-nous
          </Link>
        </>
      ) : null}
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
