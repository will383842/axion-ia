/**
 * Écrans à jeton du rendez-vous v2027 (`/fr/appel/annuler` et `/fr/appel/reporter`) : habillage SEULEMENT.
 * Composants SERVEUR, aucun `"use client"`, aucun script : le geste reste un `<form method="post">` (jamais un lien :
 * les messageries préchargent les liens), les pages gardent toute leur logique (lecture du jeton, états, actions).
 * Structure et textes : maquettes 51-pages-isolees-2 (`maquette-appel-annuler.html`, `maquette-appel-reporter.html`).
 * Feuille : `public/refonte/pages/appel-jeton.css` (statique, sous `.p27 .jt`). Visuels : `visuels-jeton.tsx`.
 */
import type { ComponentProps, ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Link } from "@/i18n/navigation";
import type { PageRefonte } from "@/lib/refonte/pages";

type Href = ComponentProps<typeof Link>["href"];

export const FEUILLE_JETON = "appel-jeton";
export const COURRIEL_CONTACT = "contact@axion-ia.com";
export const NOTE_PAGE_PERSONNELLE =
  "Page personnelle : le lien reçu par e-mail est le seul accès.";

type Picto = "calendrier-barre" | "calendrier-horloge" | "coche" | "alerte";

const SVG = { viewBox: "0 0 24 24", "aria-hidden": true, focusable: "false" } as const;

function Pic({ nom }: { nom: Picto }) {
  switch (nom) {
    case "calendrier-barre":
      return (
        <svg {...SVG}>
          <rect
            x="3.5"
            y="5"
            width="17"
            height="15"
            rx="3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M3.5 10h17M8 3v4M16 3v4M10 13.5l4 4M14 13.5l-4 4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case "calendrier-horloge":
      return (
        <svg {...SVG}>
          <rect
            x="3.5"
            y="5"
            width="17"
            height="15"
            rx="3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M3.5 10h17M8 3v4M16 3v4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="12" cy="15" r="2.6" fill="currentColor" />
        </svg>
      );
    case "coche":
      return (
        <svg {...SVG}>
          <path
            d="M5 12.5l4.5 4.5L19 7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "alerte":
      return (
        <svg {...SVG}>
          <path
            d="M12 3.5l9.5 16.5h-19z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M12 10v4.5M12 17.2h.01"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

function PicHorloge() {
  return (
    <svg {...SVG}>
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 7.5V12l3 2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PicFormat({ format }: { format: Format }) {
  if (format === "telephone")
    return (
      <svg {...SVG}>
        <path
          d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15.500 15.500 0 0 1 4.500 5.500a2 2 0 0 1 2-2z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  if (format === "sur_place")
    return (
      <svg {...SVG}>
        <path
          d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="10" r="2.300" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  return (
    <svg {...SVG}>
      <rect
        x="3"
        y="6"
        width="12"
        height="12"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M15 10.5l6-3v9l-6-3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export type Format = "visio" | "telephone" | "sur_place" | null;

/**
 * Cadre commun : socle, feuille de la page, premier écran en DEUX ZONES (texte et geste d'un côté, visuel propre à
 * l'écran de l'autre). Au téléphone, l'ordre est recomposé : titre, visuel, puis geste (grille nommée de la feuille).
 * La balise `<main>` est celle du gabarit du site.
 */
export function CadreJeton({
  cle,
  tete,
  visuel,
  children,
  large = false,
  titre = true,
}: {
  cle: PageRefonte;
  /** Le `<TeteJeton>` de l'écran (absent quand le contenu porte son propre titre). */
  tete?: ReactNode;
  /** Le visuel propre à l'écran : page d'agenda, deux dates reliées, lien coupé. */
  visuel?: ReactNode;
  children?: ReactNode;
  /** Écran qui porte un calendrier : le geste passe sous le premier écran, sur toute la largeur. */
  large?: boolean;
  /** Faux quand le contenu (ancien composant) porte son propre titre. */
  titre?: boolean;
}) {
  return (
    <CadrePage2027 cle={cle}>
      <FeuillePage2027 cle={FEUILLE_JETON} />
      <section className="jt" {...(titre ? { "aria-labelledby": "hero-heading" } : {})}>
        <div className="p27-in">
          <div className={large ? "jt-g jt-g--large" : "jt-g"}>
            {tete ? <div className="jt-z-tete">{tete}</div> : null}
            {visuel ? <div className="jt-z-visuel">{visuel}</div> : null}
            <div className="jt-z-corps">
              {children}
              <p className="jt-note">{NOTE_PAGE_PERSONNELLE}</p>
            </div>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}

/** Pastille d'état, titre (le seul H1 de l'écran) et UNE phrase d'appui. */
export function TeteJeton({
  picto,
  ton,
  titre,
  sous,
}: {
  picto: Picto;
  ton: "base" | "ok" | "att";
  titre: ReactNode;
  sous: string;
}) {
  return (
    <div className="jt-top">
      <span className={`jt-pic${ton === "base" ? "" : ` jt-pic--${ton}`}`}>
        <Pic nom={picto} />
      </span>
      <h1 id="hero-heading" className="p27-h p27-h--2">
        {titre}
      </h1>
      <p>{sous}</p>
    </div>
  );
}

const JOURS_COURTS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "long",
});
const MOIS_COURTS = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", month: "short" });
const JOUR_NUM = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric" });
const HEURE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "numeric",
  minute: "2-digit",
});

/** « 14 h 30 », au format de la maquette (heure de Paris). */
export function heureDeParis(d: Date): string {
  const [h = "", m = "00"] = HEURE.format(d).split(":");
  return `${h}\u00a0h\u00a0${m}`;
}

const LIBELLE_FORMAT: Record<Exclude<Format, null>, string> = {
  visio: "En visioconférence",
  telephone: "Par téléphone",
  sur_place: "Sur place",
};

/**
 * Récapitulatif : date en grand, heure, heure de Paris, format. Sans variante : le créneau posé sur la page d'agenda.
 * `barre` et `nouveau` : les deux feuillets d'éphéméride du déplacement, avec leur étiquette (`titreJour`) ; le mois
 * reste écrit (il manquait quand l'étiquette prenait sa place).
 */
export function RecapJeton({
  debut,
  format,
  variante,
  titreJour,
  libelleAutre,
  lieu,
}: {
  debut: Date | null;
  format: Format;
  variante?: "barre" | "nouveau";
  titreJour?: string;
  /** Libellé du format quand il n'est pas connu (nom du type de rendez-vous). */
  libelleAutre?: string;
  /** Adresse d'un rendez-vous sur place : affichée « Sur place — {lieu} ». */
  lieu?: string;
}) {
  if (!debut) {
    return (
      <div className={`jt-recap${variante ? ` jt-recap--${variante}` : ""}`}>
        <div className="jt-qd">
          {titreJour ? <span className="e">{titreJour}</span> : null}
          <b>Horaire indisponible</b>
        </div>
      </div>
    );
  }
  const classes = `jt-recap${variante ? ` jt-recap--${variante}` : ""}`;
  return (
    <div className={classes}>
      <div className="jt-jour">
        {titreJour ? <span className="e">{titreJour}</span> : null}
        <span className="m">{MOIS_COURTS.format(debut)}</span>
        <span className="n">{JOUR_NUM.format(debut)}</span>
        <span className="j">{JOURS_COURTS.format(debut)}</span>
      </div>
      <div className="jt-qd">
        <b>{heureDeParis(debut)}</b>
        <span className="s">
          <PicHorloge />
          Heure de Paris
        </span>
        <span className="s">
          <PicFormat format={format} />
          {format
            ? format === "sur_place" && lieu
              ? `${LIBELLE_FORMAT[format]} — ${lieu}`
              : LIBELLE_FORMAT[format]
            : (libelleAutre ?? "Rendez-vous")}
        </span>
      </div>
    </div>
  );
}

export function AlerteJeton({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div className="jt-alerte" role="alert" {...(id ? { id } : {})}>
      <Pic nom="alerte" />
      <span>{children}</span>
    </div>
  );
}

export function LienCourriel({ children = COURRIEL_CONTACT }: { children?: ReactNode }) {
  return <a href={`mailto:${COURRIEL_CONTACT}`}>{children}</a>;
}

/** « Ce que vous pouvez faire » : jamais de cul-de-sac. */
export function AideJeton({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="jt-aide">
      <b>{titre}</b>
      <p>{children}</p>
    </div>
  );
}

export function SortiesJeton({
  principale,
  secondaire,
}: {
  principale?: { href: Href; libelle: string };
  secondaire?: { href: Href; libelle: string };
}) {
  return (
    <div className="jt-act">
      {principale ? (
        <Link className="p27-btn" href={principale.href} prefetch={false}>
          {principale.libelle}
        </Link>
      ) : null}
      {secondaire ? (
        <Link className="p27-btn p27-btn--sec btn-p" href={secondaire.href} prefetch={false}>
          {secondaire.libelle}
        </Link>
      ) : null}
    </div>
  );
}

export { Pic as PicJeton };
