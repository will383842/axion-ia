// Tour France IA — les illustrations de la landing, en SVG serveur (aucun JS).
//
// Toutes originales, dessinées ici : aucune photo de banque d'images, aucune
// génération externe. Dimensions fixes (`width`/`height` + `viewBox`) : la place
// est réservée avant le rendu, CLS nul. Les animations sont en CSS
// (`tour.module.css`) et s'éteignent sous `prefers-reduced-motion`.
//
// 🔑 Aucun texte visible dans ces dessins : le texte vit dans `contenu.ts`, seul
// fichier relu par le test des mots interdits. La carte ne nomme AUCUNE ville et
// n'affiche aucun chiffre : ses points sont des villes POSSIBLES, et le seul
// point qui se remplit illustre le principe (5 entreprises, la ville se déclenche).
//
// Refonte visuelle du 2026-10-27 : la page dit presque tout par ces dessins. Chaque
// bloc en porte un (frise du héros, carte, pictogrammes des gains, des ambassadeurs
// et des étapes). Les pictogrammes du Tour (`PictoTour`) ne sont pas animés.

import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";

import styles from "../tour.module.css";

type PropsSvg = { className?: string };

const DECORATIF = { "aria-hidden": true, focusable: false } as const;

/** La jauge : cinq points qui se remplissent, puis la coche. `echelle` agrandit le dessin entier. */
export function Jauge({ className = "", echelle = 1 }: PropsSvg & { echelle?: number }) {
  return (
    <svg
      className={`${styles.jauge} ${className}`}
      width={132 * echelle}
      height={24 * echelle}
      viewBox="0 0 132 24"
      {...DECORATIF}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={10 + i * 20} cy="12" r="7" className={styles.jaugePoint} />
      ))}
      {/* Décalage et animation sur deux <g> : l'animation CSS écraserait l'attribut `transform`. */}
      <g transform="translate(108 0)">
        <g className={styles.jaugeCoche}>
          <circle cx="12" cy="12" r="11" />
          <path d="M7 12.5l3.2 3.2 6.6-7" />
        </g>
      </g>
    </svg>
  );
}

// Le fond de la carte est celui du site entier : `FOND_FRANCE_PATH` (IGN, Licence Ouverte), le même que la page
// apporteurs (`CarteFranceUnique`), le hub équipe et la fiche collaborateur. Le Tour y pose son itinéraire par-dessus ;
// les coordonnées ci-dessous sont dans le repère partagé (`LARGEUR_CARTE` × `HAUTEUR_CARTE`, cf. `projeter()`).

/**
 * Repères POSSIBLES, sans nom : un semis régulier à l'intérieur du contour,
 * volontairement hors des grandes villes. Aucun ne désigne une ville reconnaissable
 * et aucun n'est annoncé (cf. la légende).
 */
const POINTS = [
  { x: 419, y: 166 },
  { x: 362, y: 261 },
  { x: 682, y: 273 },
  { x: 785, y: 346 },
  { x: 559, y: 415 },
  { x: 362, y: 510 },
  { x: 451, y: 603 },
  { x: 709, y: 624 },
];
/** Le point qui illustre le principe : ses 5 entreprises se confirment, puis l'étape se tient. */
const DEMO = { x: 559, y: 627 };
/** Le tracé en pointillé qui relie les repères (passe par le point de démonstration). */
const TRACE =
  "M419 166 C397 205 330 220 362 261 C380 292 650 240 682 273 C735 315 800 300 785 346 C770 395 600 380 559 415 C470 450 362 480 362 510 C362 560 410 580 451 603 C480 620 535 627 559 627 C600 630 690 624 709 624";

/** La carte de France stylisée. `titreId` : l'id du texte alternatif (`<title>`). */
export function CarteFrance({
  className = "",
  titre,
  titreId,
  surSombre = false,
}: PropsSvg & { titre: string; titreId: string; surSombre?: boolean }) {
  return (
    <svg
      className={`${styles.carte} ${surSombre ? styles.carteSombre : ""} ${className}`}
      width="430"
      height={Math.round((430 * HAUTEUR_CARTE) / LARGEUR_CARTE)}
      viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
      role="img"
      aria-labelledby={titreId}
    >
      <title id={titreId}>{titre}</title>
      <g className={styles.carteFond}>
        <path d={FOND_FRANCE_PATH} />
      </g>
      <path className={styles.carteTrace} d={TRACE} />
      {POINTS.map((p) => (
        <circle key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r="14" className={styles.cartePoint} />
      ))}
      <g transform={`translate(${DEMO.x} ${DEMO.y})`}>
        <circle r="62" className={styles.carteHalo} />
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (-90 + i * 72) * (Math.PI / 180);
          return (
            <circle
              key={i}
              cx={Math.round(Math.cos(a) * 41 * 10) / 10}
              cy={Math.round(Math.sin(a) * 41 * 10) / 10}
              r="11"
              className={styles.carteEntreprise}
            />
          );
        })}
        <circle r="19" className={styles.carteVille} />
      </g>
    </svg>
  );
}

/**
 * Les illustrations des moments (48 × 48, trait) : 0 audit, 1 formation, 2 vendredi
 * soir, 3 étape. `taille` : le côté rendu, en pixels (le dessin garde son viewBox).
 */
export function IllustrationMoment({ index, taille = 48 }: { index: number; taille?: number }) {
  const communs = {
    width: taille,
    height: taille,
    viewBox: "0 0 48 48",
    className: styles.picto,
    ...DECORATIF,
  };
  if (index === 0) {
    // Matin : un soleil qui se lève derrière une loupe (l'audit).
    return (
      <svg {...communs}>
        <path d="M6 34h36" />
        <path d="M12 34a12 12 0 0 1 24 0" className={styles.pictoAccent} />
        <path d="M24 12v-4M10.5 19.5l-2.8-2.8M37.5 19.5l2.8-2.8" />
        <circle cx="30" cy="30" r="6" />
        <path d="M34.5 34.5l5 5" />
      </svg>
    );
  }
  if (index === 1) {
    // Après-midi : un écran et deux personnes (la formation).
    return (
      <svg {...communs}>
        <rect x="10" y="8" width="28" height="18" rx="2" />
        <path d="M16 15h10M16 20h16" className={styles.pictoAccent} />
        <circle cx="16" cy="33" r="3.5" />
        <circle cx="32" cy="33" r="3.5" />
        <path d="M9 42a7 7 0 0 1 14 0M25 42a7 7 0 0 1 14 0" />
      </svg>
    );
  }
  if (index === 3) {
    // L'étape : un repère posé sur une ville, et ses rues.
    return (
      <svg {...communs}>
        <path d="M24 40s-11-10.2-11-19a11 11 0 0 1 22 0c0 8.8-11 19-11 19z" />
        <circle cx="24" cy="21" r="4" className={styles.pictoAccent} />
        <path d="M6 44h36M10 44l4-6M38 44l-4-6" />
      </svg>
    );
  }
  // Vendredi soir : deux verres qui trinquent (le repas réseau).
  return (
    <svg {...communs}>
      <path d="M13 10h10l-1 10a4 4 0 0 1-8 0z" />
      <path d="M25 10h10l-1 10a4 4 0 0 1-8 0z" />
      <path d="M18 24v12M30 24v12M14 36h8M26 36h8" />
      <path d="M24 4v3M18 6l1.5 2.5M30 6l-1.5 2.5" className={styles.pictoAccent} />
    </svg>
  );
}

/**
 * Pictogrammes de secteurs (24 × 24, trait) : la maison (« 4 h chez vous ») dans la
 * frise du héros, et cinq secteurs possibles dans les places en pointillé des
 * ambassadeurs — des secteurs, jamais des logos ni des entreprises réelles.
 */
const SECTEURS: string[] = [
  // Commerce : un sac.
  "M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0",
  // Industrie : une usine.
  "M3 20V10l5 3V10l5 3V6h4v14zM3 20h18M17 6h3v14",
  // Santé : une croix dans un cercle.
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8",
  // Bâtiment : une maison en construction.
  "M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5h4v5",
  // Services : une mallette.
  "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  // Associations : trois personnes.
  "M12 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM5.5 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18.5 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7.5 20a4.5 4.5 0 0 1 9 0M2 18a3.5 3.5 0 0 1 6-2.4M22 18a3.5 3.5 0 0 0-6-2.4",
  // Hôtellerie-restauration : une tasse fumante.
  "M4 10h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3",
  // Transport : un camion.
  "M2 7h11v10H2zM13 10h4l3 3v4h-7M6 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
];

export function PictoSecteur({ index, taille = 24 }: { index: number; taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" className={styles.picto} {...DECORATIF}>
      <path d={SECTEURS[index] ?? SECTEURS[4]} />
    </svg>
  );
}

/** La visio (48 × 48, trait) : un écran, un visage, la caméra. */
export function PictoVisio({ taille = 48 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 48 48" className={styles.picto} {...DECORATIF}>
      <rect x="6" y="9" width="36" height="24" rx="2.5" />
      <circle cx="24" cy="19" r="4" className={styles.pictoAccent} />
      <path d="M16 31a8 8 0 0 1 16 0" className={styles.pictoAccent} />
      <path d="M18 40h12M24 33v7" />
      <circle cx="24" cy="12" r="0.8" />
    </svg>
  );
}

/** La flèche des boutons (glisse au survol, CSS seul). */
export function Fleche() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className={styles.fleche} {...DECORATIF}>
      <path d="M4 10h11M11 5.5l4.5 4.5-4.5 4.5" />
    </svg>
  );
}

/** Les pictogrammes du Tour (48 × 48, trait, couleur héritée), un par nom. */
export type NomPictoTour = "heures" | "automatisation" | "equipe" | "site" | "micro" | "calendrier";

/**
 * Les pictogrammes du Tour : `heures` (une horloge et une loupe — l'audit),
 * `automatisation` (une prise et un éclair), `equipe` (deux personnes et un livre
 * ouvert — la formation), `site` (une fenêtre de navigateur — la page sur le
 * site), `micro` (le podcast), `calendrier` (le jour fixé). Les verres du dîner
 * sont ceux d'`IllustrationMoment` (index 2), jamais redessinés.
 */
export function PictoTour({ nom, taille = 48 }: { nom: NomPictoTour; taille?: number }) {
  const communs = {
    width: taille,
    height: taille,
    viewBox: "0 0 48 48",
    className: styles.picto,
    ...DECORATIF,
  };
  if (nom === "heures") {
    return (
      <svg {...communs}>
        <circle cx="19" cy="19" r="12" />
        <path d="M19 12v7l5 3" />
        <circle cx="32" cy="32" r="7" className={styles.pictoAccent} />
        <path d="M37 37l6 6" className={styles.pictoAccent} />
      </svg>
    );
  }
  if (nom === "automatisation") {
    return (
      <svg {...communs}>
        <path d="M17 6v9M31 6v9" />
        <path d="M11 15h26v8a13 13 0 0 1-26 0z" />
        <path d="M24 36v7" />
        <path d="M26 18l-5 8h6l-5 8" className={styles.pictoAccent} />
      </svg>
    );
  }
  if (nom === "equipe") {
    return (
      <svg {...communs}>
        <circle cx="13" cy="11" r="4" />
        <circle cx="35" cy="11" r="4" />
        <path d="M6 25a7 7 0 0 1 14 0M28 25a7 7 0 0 1 14 0" />
        <path
          d="M7 31c6-1.5 12-1 17 2c5-3 11-3.5 17-2v11c-6-1.5-12-1-17 2c-5-3-11-3.5-17-2z"
          className={styles.pictoAccent}
        />
        <path d="M24 33v11" className={styles.pictoAccent} />
      </svg>
    );
  }
  if (nom === "site") {
    return (
      <svg {...communs}>
        <rect x="6" y="9" width="36" height="30" rx="3" />
        <path d="M6 17h36" />
        <path d="M11 13h.01M15 13h.01M19 13h.01" />
        <path d="M13 25h14M13 31h9" className={styles.pictoAccent} />
        <path d="M31 30l4-4M30.5 26.5h4.5v4.5" className={styles.pictoAccent} />
      </svg>
    );
  }
  if (nom === "micro") {
    return (
      <svg {...communs}>
        <rect x="18" y="5" width="12" height="21" rx="6" />
        <path d="M11 21a13 13 0 0 0 26 0" />
        <path d="M24 34v8M17 42h14" />
        <path d="M6 16v6M42 16v6" className={styles.pictoAccent} />
      </svg>
    );
  }
  // Le calendrier, et la coche du jour fixé.
  return (
    <svg {...communs}>
      <rect x="7" y="10" width="34" height="31" rx="3" />
      <path d="M7 18h34M16 6v8M32 6v8" />
      <path d="M17 29l5 5 9-10" className={styles.pictoAccent} />
    </svg>
  );
}

/**
 * La vague qui ouvre ou ferme une section pleine couleur (1440 × 48, étirée en
 * largeur). Sa couleur est `currentColor` : la section qu'elle annonce la donne
 * (`text-terracotta`…). `retournee` : la vague du bas, tête en bas.
 */
export function Vague({ className = "", retournee = false }: PropsSvg & { retournee?: boolean }) {
  return (
    <svg
      className={`${styles.vague} ${className}`}
      width="1440"
      height="48"
      viewBox="0 0 1440 48"
      preserveAspectRatio="none"
      {...DECORATIF}
    >
      <path
        d={
          retournee
            ? "M0 0h1440v14c-180 22-360 34-720 20S180 8 0 30z"
            : "M0 48h1440V34c-180-22-360-34-720-20S180 40 0 18z"
        }
      />
    </svg>
  );
}
