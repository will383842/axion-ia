/**
 * Visuels des écrans à jeton v2027, un par geste (aucun n'est repris ailleurs sur le site) :
 * - annuler : une PAGE D'AGENDA dont le créneau se détache, puis se libère ;
 * - déplacer : DEUX FEUILLETS de date reliés par une flèche tracée à la main ;
 * - lien refusé : le LIEN de l'e-mail, coupé en deux par un retour à la ligne.
 * Composants SERVEUR, sans JavaScript. Aucune couleur écrite ici : chaque forme porte une classe `jt-*` dont la
 * couleur est un jeton (`public/refonte/pages/appel-jeton.css`). Le décor est `aria-hidden` ; la date, elle, est du
 * vrai texte (le récapitulatif passé en enfant).
 */
import type { ReactNode } from "react";

const SVG = { "aria-hidden": true, focusable: "false" } as const;

/** Lignes d'une journée d'agenda : un repère d'heure, un trait, parfois un autre rendez-vous (barre sable). */
function Lignes({
  blocs,
  bas = false,
}: {
  blocs: ReadonlyArray<"court" | "long" | "">;
  bas?: boolean;
}) {
  return (
    <div className={bas ? "jt-ag-l jt-ag-l--bas" : "jt-ag-l"} aria-hidden="true">
      {blocs.map((bloc, i) => (
        <span key={i} className="jt-ag-r">
          <i />
          {bloc ? <b className={bloc} /> : <u />}
        </span>
      ))}
    </div>
  );
}

/**
 * La page d'agenda. `reserve` : le créneau (enfant) est posé de travers sur son emplacement, prêt à se détacher.
 * `libere` : l'emplacement est vide, avec sa pastille « Libre ». `vide` : l'emplacement seul.
 */
export function PageAgenda({
  etat,
  children,
}: {
  etat: "reserve" | "libere" | "vide";
  children?: ReactNode;
}) {
  return (
    <div className="jt-ag" data-etat={etat}>
      <div className="jt-ag-an" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <i key={n} />
        ))}
      </div>
      <Lignes blocs={["court", ""]} />
      <div className="jt-ag-c">
        <span className="jt-ag-vide" aria-hidden="true" />
        {children ? <div className="jt-ag-carte">{children}</div> : null}
        {etat === "libere" ? (
          <span className="jt-ag-lib" aria-hidden="true">
            <svg viewBox="0 0 24 24" {...SVG}>
              <path
                d="M5 12.500l4.500 4.500L19 7.500"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Libre
          </span>
        ) : null}
      </div>
      <Lignes blocs={["", "long", ""]} bas />
    </div>
  );
}

/** Flèche tracée à la main, de l'ancien feuillet vers le nouveau. */
function Fleche() {
  return (
    <svg className="jt-dd-f" viewBox="0 0 120 64" {...SVG}>
      <path
        d="M6 46 C 30 10, 74 6, 108 30"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M90 16 L110 31 L86 40"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Feuillet sans date : « ? » (créneau à choisir), coche (déplacement fait) ou vide (ancien créneau libéré). */
function FeuilletDecor({ signe }: { signe: "question" | "coche" | "vide" }) {
  return (
    <div
      className={`jt-recap jt-recap--${signe === "vide" ? "barre" : "nouveau"} jt-recap--decor`}
      aria-hidden="true"
    >
      <div className="jt-jour">
        {signe === "question" ? <span className="n">?</span> : null}
        {signe === "coche" ? (
          <svg viewBox="0 0 24 24" {...SVG}>
            <path
              d="M5 12.500l4.500 4.500L19 7.500"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}
      </div>
      <div className="jt-qd">
        <i />
        <i />
      </div>
    </div>
  );
}

/** Deux dates reliées par une flèche : l'ancienne à gauche (barrée), la nouvelle à droite, un cran plus bas. */
export function DeuxDates({
  ancien,
  nouveau,
  attente = "question",
}: {
  ancien?: ReactNode;
  nouveau?: ReactNode;
  /** Ce que montre le feuillet de droite quand la nouvelle date n'est pas connue. */
  attente?: "question" | "coche";
}) {
  return (
    <div className="jt-dd">
      <div className="jt-dd-a">{ancien ?? <FeuilletDecor signe="vide" />}</div>
      <Fleche />
      <div className="jt-dd-n">{nouveau ?? <FeuilletDecor signe={attente} />}</div>
    </div>
  );
}

/**
 * Le lien de l'e-mail. `coupe` : la seconde moitié est tombée à la ligne (ce que fait une messagerie) ;
 * `expire` : lien entier, barré, avec une horloge ; `autre` : lien entier, avec un point d'attention.
 */
export function LienCoupe({
  geste,
  motif,
}: {
  geste: "annuler" | "reporter";
  motif: "coupe" | "expire" | "autre";
}) {
  return (
    <div className="jt-lc" data-motif={motif} aria-hidden="true">
      <div className="jt-lc-mail">
        <span className="jt-lc-o" />
        <span className="jt-lc-t jt-lc-t--1" />
        <span className="jt-lc-t jt-lc-t--2" />
        <span className="jt-lc-u jt-lc-u--1">axion-ia.com/fr/appel/{geste}?t=x7Kp</span>
        <svg className="jt-lc-z" viewBox="0 0 240 14" preserveAspectRatio="none" {...SVG}>
          <path
            d="M2 7 L22 2 L42 12 L62 2 L82 12 L102 2 L122 12 L142 2 L162 12 L182 2 L202 12 L222 2 L238 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="jt-lc-u jt-lc-u--2">Qm2vR9d…</span>
        <span className="jt-lc-t jt-lc-t--3" />
      </div>
      <span className="jt-lc-b">
        {motif === "expire" ? (
          <svg viewBox="0 0 24 24" {...SVG}>
            <circle
              cx="12"
              cy="12"
              r="8.500"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.400"
            />
            <path
              d="M12 7.500V12l3 2"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.400"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" {...SVG}>
            <path
              d="M12 6v7.500M12 17.500h.010"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
    </div>
  );
}
