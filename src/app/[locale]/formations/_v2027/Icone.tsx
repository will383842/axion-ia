import { SpriteAccueil } from "../../_v2027/visuels/Sprite";

/**
 * Pictogrammes de la maquette « Formations » : les symboles à deux traits du sprite de l'accueil (`#t-…`),
 * plus l'étincelle `#t-spark`, propre à ces pages. Aucun JavaScript, aucune image : du SVG en ligne.
 * La pastille d'accent (`.ac`) prend la couleur `--ac` posée par la feuille de la page.
 */
const SYMBOLES: Readonly<Record<string, string>> = {
  etincelle: "t-spark",
  crayon: "t-pen",
  equipe: "t-people",
  eclair: "t-bolt",
  megaphone: "t-megaphone",
  poignee: "t-handshake",
  calcul: "t-calc",
  contrat: "t-contract",
  casque: "t-helmet",
  panier: "t-cart",
  "casque-audio": "t-headset",
  ecran: "t-monitor",
  bouclier: "t-shield",
  batiment: "t-flag",
  cloche: "t-bell",
  camion: "t-truck",
  euro: "t-euro",
  dossier: "t-folder-check",
  courrier: "t-mail",
};

/** Symboles du sprite de l'accueil + l'étincelle de la maquette « Formations ». À poser une fois par page. */
export function SpriteFormations() {
  return (
    <>
      <SpriteAccueil />
      <svg className="sprite" aria-hidden="true" focusable="false" width="0" height="0">
        <symbol id="t-spark" viewBox="0 0 24 24">
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />
          </g>
          <circle className="ac" cx="12" cy="12" r="2" />
        </symbol>
      </svg>
    </>
  );
}

/** Pictogramme décoratif (le libellé est toujours porté par le texte voisin). */
export function Icone({ nom }: { nom: string }) {
  return (
    <svg aria-hidden="true" focusable="false">
      <use href={`#${SYMBOLES[nom] ?? "t-spark"}`} />
    </svg>
  );
}

export function Fleche() {
  return (
    <svg aria-hidden="true" focusable="false">
      <use href="#i-arrow" />
    </svg>
  );
}
