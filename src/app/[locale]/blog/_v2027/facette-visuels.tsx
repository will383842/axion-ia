import type { ReactNode } from "react";
import type { TypeFacette2027 } from "@/content/contenu-2027/blog";

/**
 * Visuels de héros des facettes du blog : un dessin par TYPE de facette (secteur, taille, besoin, thème, auteur),
 * tracé dans la page (aucune requête, CLS 0). Scènes d'ENTREPRISE seulement (brief, priorité 4).
 * Couleurs : classes `bv-*` de `blog-facettes.css`, toutes rattachées à un jeton ; aucun code couleur ici.
 */
function Cadre({ alt, children }: { alt: string; children: ReactNode }) {
  return (
    <svg
      className="bf-ill"
      viewBox="0 0 520 400"
      width="520"
      height="400"
      role="img"
      aria-label={alt}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Secteur : une rue d'activités (atelier, boutique, cabinet, entrepôt), un repère posé sur l'un d'eux. */
function VisuelSecteur() {
  return (
    <Cadre alt="Une rue d’activités : un atelier, une boutique, un cabinet et un entrepôt ; un repère en désigne un.">
      <path
        className="bv-pe"
        d="M30 210C30 100 130 26 262 26s228 74 228 180-104 168-232 168S30 320 30 210z"
      />
      <path className="bv-mo" d="M36 330V214l40-28v28l40-28v28l40-28v144z" />
      <rect className="bv-or" x="56" y="256" width="24" height="24" rx="4" />
      <rect className="bv-pe" x="98" y="256" width="24" height="24" rx="4" />
      <rect className="bv-mo" x="128" y="150" width="18" height="64" rx="4" />
      <rect className="bv-sa bv-t" x="176" y="222" width="104" height="108" />
      <path
        className="bv-br"
        d="M168 206h120l10 30a15 15 0 0 1-30 0 15 15 0 0 1-30 0 15 15 0 0 1-30 0 15 15 0 0 1-30 0 15 15 0 0 1-20 0z"
      />
      <rect className="bv-pa bv-t" x="192" y="262" width="36" height="34" rx="4" />
      <rect className="bv-bd" x="242" y="262" width="26" height="68" rx="4" />
      <rect className="bv-pa bv-t" x="300" y="130" width="84" height="200" rx="6" />
      <g className="bv-sd">
        <rect x="314" y="148" width="22" height="22" rx="3" />
        <rect x="348" y="148" width="22" height="22" rx="3" />
        <rect x="314" y="184" width="22" height="22" rx="3" />
        <rect x="348" y="184" width="22" height="22" rx="3" />
        <rect x="314" y="220" width="22" height="22" rx="3" />
        <rect x="348" y="220" width="22" height="22" rx="3" />
      </g>
      <rect className="bv-mo" x="330" y="282" width="24" height="48" rx="4" />
      <path className="bv-bd" d="M400 330V242l46-26 46 26v88z" />
      <rect className="bv-pe" x="420" y="270" width="52" height="60" rx="4" />
      <path className="bv-l bv-l-bd" d="M420 290h52m-52 20h52" />
      <rect className="bv-mo" x="20" y="328" width="480" height="12" rx="6" />
      <path
        className="bv-br bv-t-iv"
        d="M228 78a44 44 0 0 1 44 44c0 34-44 78-44 78s-44-44-44-78a44 44 0 0 1 44-44z"
      />
      <circle className="bv-pa" cx="228" cy="122" r="16" />
    </Cadre>
  );
}

/** Taille : trois marches, de la personne seule à l'équipe structurée, une flèche qui monte. */
function VisuelTaille() {
  const tete = (x: number, y: number, c: string) => (
    <g key={`${x}-${y}`} className={c}>
      <circle cx={x} cy={y} r="13" />
      <path d={`M${x - 19} ${y + 46}v-12a19 19 0 0 1 38 0v12z`} />
    </g>
  );
  return (
    <Cadre alt="Trois marches : une personne seule, une petite équipe, puis une équipe structurée ; une flèche monte.">
      <path
        className="bv-sa"
        d="M30 206C30 98 132 26 262 26s228 72 228 178-104 170-232 170S30 314 30 206z"
      />
      <rect className="bv-pe" x="44" y="278" width="130" height="76" rx="12" />
      <rect className="bv-or" x="182" y="226" width="150" height="128" rx="12" />
      <rect className="bv-br" x="340" y="164" width="150" height="190" rx="12" />
      {tete(109, 226, "bv-mo")}
      {[226, 258, 290].map((x, i) => tete(x, 174, i === 1 ? "bv-bd" : "bv-mo"))}
      {[370, 402, 434, 466].map((x, i) => tete(x, 112, i % 2 ? "bv-mo" : "bv-bd"))}
      {[386, 418, 450].map((x) => tete(x, 66, "bv-mo"))}
      <path className="bv-l bv-l-br bv-gros" d="M56 150c60-70 130-96 220-104" />
      <path className="bv-l bv-l-br bv-gros" d="M252 28l28 18-22 24" />
      <rect className="bv-mo" x="20" y="352" width="480" height="12" rx="6" />
    </Cadre>
  );
}

/** Besoin : un poteau à trois directions, une seule est en brique. */
function VisuelBesoin() {
  return (
    <Cadre alt="Un poteau indicateur à trois directions : l’une d’elles est mise en avant.">
      <path
        className="bv-pe"
        d="M30 204C30 98 132 26 262 26s228 72 228 178-104 170-232 170S30 312 30 204z"
      />
      <rect className="bv-mo" x="248" y="40" width="22" height="310" rx="11" />
      <g transform="rotate(-4 260 92)">
        <path className="bv-br" d="M270 64h150l34 30-34 30H270z" />
        <rect className="bv-pa" x="290" y="86" width="96" height="14" rx="7" />
      </g>
      <g transform="rotate(3 260 168)">
        <path className="bv-pa bv-t" d="M248 140H104l-34 30 34 30h144z" />
        <rect className="bv-sd" x="118" y="162" width="104" height="14" rx="7" />
      </g>
      <g transform="rotate(-2 260 244)">
        <path className="bv-or bv-t" d="M270 216h124l34 30-34 30H270z" />
        <rect className="bv-mo" x="290" y="238" width="74" height="14" rx="7" />
      </g>
      <rect className="bv-mo" x="150" y="346" width="220" height="14" rx="7" />
      <circle className="bv-bd" cx="259" cy="40" r="14" />
    </Cadre>
  );
}

/** Thème : un grand croisillon et trois étiquettes à œillet qui s'y accrochent. */
function VisuelTheme() {
  return (
    <Cadre alt="Un grand croisillon de mot-clé, avec trois étiquettes à œillet accrochées.">
      <path
        className="bv-sa"
        d="M30 204C30 98 132 26 262 26s228 72 228 178-104 170-232 170S30 312 30 204z"
      />
      <path
        className="bv-l bv-l-br bv-enorme"
        d="M226 70l-30 250M330 70l-30 250M150 150h240M134 240h240"
      />
      <g transform="rotate(-12 110 120)">
        <path className="bv-pa bv-t" d="M40 96h104l30 28-30 28H40z" />
        <circle className="bv-mo" cx="146" cy="124" r="7" />
        <rect className="bv-sd" x="56" y="118" width="64" height="12" rx="6" />
      </g>
      <g transform="rotate(9 410 200)">
        <path className="bv-or bv-t" d="M340 172h110v56H340l-30-28z" />
        <circle className="bv-mo" cx="340" cy="200" r="7" />
        <rect className="bv-mo" x="362" y="194" width="68" height="12" rx="6" />
      </g>
      <g transform="rotate(-6 150 320)">
        <path className="bv-pe bv-t" d="M70 292h120l30 28-30 28H70z" />
        <circle className="bv-mo" cx="192" cy="320" r="7" />
        <rect className="bv-bd" x="88" y="314" width="78" height="12" rx="6" />
      </g>
    </Cadre>
  );
}

/** Auteur : un bureau, des articles en éventail, un stylo et un paraphe. */
function VisuelAuteur() {
  return (
    <Cadre alt="Des articles posés en éventail sur un bureau, un stylo et un paraphe.">
      <path
        className="bv-pe"
        d="M30 204C30 98 132 26 262 26s228 72 228 178-104 170-232 170S30 312 30 204z"
      />
      <g transform="rotate(-14 190 200)">
        <rect className="bv-sa bv-t" x="96" y="70" width="190" height="250" rx="16" />
      </g>
      <g transform="rotate(-4 230 200)">
        <rect className="bv-pa bv-t" x="136" y="62" width="190" height="250" rx="16" />
      </g>
      <g transform="rotate(7 280 200)">
        <rect className="bv-pa bv-t" x="184" y="64" width="196" height="256" rx="16" />
        <rect className="bv-mo" x="208" y="92" width="120" height="16" rx="8" />
        <rect className="bv-bs" x="208" y="124" width="148" height="62" rx="10" />
        <rect className="bv-sd" x="208" y="202" width="148" height="10" rx="5" />
        <rect className="bv-sd" x="208" y="224" width="126" height="10" rx="5" />
        <rect className="bv-sd" x="208" y="246" width="140" height="10" rx="5" />
        <path className="bv-l bv-l-br" d="M214 292c14-22 22 14 36-6s18 12 32-4 20 8 40-6" />
      </g>
      <g transform="rotate(38 420 250)">
        <rect className="bv-br" x="406" y="130" width="28" height="170" rx="8" />
        <rect className="bv-mo" x="406" y="130" width="28" height="36" rx="8" />
        <path className="bv-or" d="M406 300h28l-14 34z" />
      </g>
    </Cadre>
  );
}

const VISUELS: Record<TypeFacette2027, () => ReactNode> = {
  secteur: VisuelSecteur,
  taille: VisuelTaille,
  service: VisuelBesoin,
  tag: VisuelTheme,
  auteur: VisuelAuteur,
};

export function VisuelFacette({ type }: { type: TypeFacette2027 }) {
  const V = VISUELS[type];
  return <V />;
}
