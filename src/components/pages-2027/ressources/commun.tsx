import type { ReactNode } from "react";
import Link from "next/link";
import { PREMIER_CONTACT } from "@/content/offre";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { Feuille2027 } from "@/app/[locale]/actualites/_v2027/commun";

/** Feuille propre à la famille « galerie, guides, outils IA, cartographie » : `public/refonte/pages/<clé>.css`. */
export const FEUILLE_RESSOURCES = "galerie-guides-stack";

/**
 * Les deux feuilles de la famille : celle des actualités et connaissances (héros, cartes, article, FAQ) puis celle de
 * ces quatre pages. Posées seulement quand la version v2027 est rendue.
 */
export function Feuilles2027() {
  return (
    <>
      <Feuille2027 />
      <FeuillePage2027 cle={FEUILLE_RESSOURCES} />
    </>
  );
}

/**
 * Dernier écran : bandeau de nuit commun (maquettes), un seul bouton « Réserver un appel » (adresse du registre),
 * jamais de durée. `ligne` : phrase d'appui ; par défaut, le premier échange tel que le registre l'écrit.
 */
export function FinNuit2027({
  titre,
  depuis,
  ligne,
}: {
  titre: TexteAccent;
  depuis: string;
  ligne?: ReactNode;
}) {
  const appui = ligne ?? `Pour commencer : ${PREMIER_CONTACT}.`;
  return (
    <BandeauNuit titre={titre} appui={appui}>
      <BoutonAppel depuis={depuis} />
      <Link href="/fr/journee-ia" prefetch={false}>
        Voir la Journée IA
      </Link>
    </BandeauNuit>
  );
}

/** Pictogrammes en symboles inline (aucun JavaScript, aucune bibliothèque). */
const TRAITS: Record<string, string> = {
  coche: "M5 12l4 4 10-10",
  croix: "M6 6l12 12M18 6L6 18",
  alerte:
    "M12 8v5M12 17h.01M10.3 3.9L2.5 17.5A2 2 0 0 0 4.2 20.5h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  aide: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18h.01",
  balance: "M12 4v16M6 8h12M6 8l-3 7h6l-3-7zm12 0l-3 7h6l-3-7z",
  crayon: "M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 7l3 3",
  loupe: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  etoile: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z",
  immeuble: "M5 21V5l7-2v18M12 9h7v12M5 21h14M8 8h1M8 12h1M8 16h1M15 13h1M15 17h1",
  euro: "M16 6a6 6 0 1 0 0 12M5 10h8M5 14h8",
  panneau: "M3 5h18v10H3zM9 21l3-6 3 6M7 21h10",
  telephone: "M8 3h8v18H8zM11 18h2",
  dossier: "M3 7h6l2 2h10v10H3zM3 7V5h6",
  personnes:
    "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11a2.5 2.5 0 1 0 0-5M18 14c2.2.4 3.5 2.6 3.5 5",
  engrenage:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1",
  telecharger: "M12 4v12M7 11l5 5 5-5M5 20h14",
  copie: "M9 9h11v11H9zM5 15V5h10",
  modifier: "M4 20l4-1L19 8l-3-3L5 16l-1 4z",
  fleche: "M5 12h14M13 6l6 6-6 6",
};

export type Picto = keyof typeof TRAITS;

export function Icone2027({ nom, classe }: { nom: Picto; classe?: string }) {
  return (
    <svg
      className={classe}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRAITS[nom]} />
    </svg>
  );
}

/** Liste de points d'attention (outils écartés, limites, erreurs à éviter) : icône + phrase. */
export function ListePoints2027({
  items,
  icone = "croix",
}: {
  items: ReadonlyArray<string>;
  icone?: Picto;
}) {
  return (
    <ul className="gg-ecarte">
      {items.map((t) => (
        <li key={t}>
          <Icone2027 nom={icone} />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Illustration statique 16/9 (SVG de `public/refonte/pages/ressources/`) dans un cadre réservé (CLS = 0).
 * `prioritaire` : la plus grande image visible au premier écran (pas de chargement différé).
 */
export function Scene2027({
  nom,
  alt,
  prioritaire = false,
}: {
  nom: string;
  alt: string;
  prioritaire?: boolean;
}) {
  return (
    <span className="ac-cadre">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique, dimensions réelles posées */}
      <img
        src={`/refonte/pages/ressources/scene-${nom}.svg`}
        width={1200}
        height={675}
        alt={alt}
        decoding="async"
        {...(prioritaire ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
      />
    </span>
  );
}
