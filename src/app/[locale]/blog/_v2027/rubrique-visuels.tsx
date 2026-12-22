import type { ReactNode } from "react";

/**
 * Visuels de héros des rubriques du blog : un dessin par rubrique, tracé dans la page (aucune requête, CLS 0).
 * Scènes d'ENTREPRISE seulement (brief, priorité 4) : comptes, salle de réunion, outils reliés, bureau, vitrine.
 * Couleurs : classes `bv-*` de `blog-rubrique.css`, toutes rattachées à un jeton ; aucun code couleur ici.
 * Aucun chiffre dans les dessins : des barres et des courbes sans valeur (aucun gain inventé).
 */
function Cadre({ alt, children }: { alt: string; children: ReactNode }) {
  return (
    <svg
      className="br-ill"
      viewBox="0 0 520 440"
      width="520"
      height="440"
      role="img"
      aria-label={alt}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Audit IA : un compte de résultat sous la loupe, la ligne qui pèse en brique. */
function VisuelAudit() {
  return (
    <Cadre alt="Un tableau de charges et de produits sous une loupe : une ligne ressort en brique.">
      <path
        className="bv-pe"
        d="M52 228C52 112 150 30 276 30s204 74 204 186-92 196-218 196S52 344 52 228z"
      />
      <g transform="rotate(-5 240 220)">
        <rect className="bv-pa bv-t" x="112" y="52" width="250" height="330" rx="20" />
        <rect className="bv-mo" x="140" y="84" width="118" height="14" rx="7" />
        <rect className="bv-sd" x="140" y="126" width="92" height="12" rx="6" />
        <rect className="bv-sd" x="286" y="126" width="48" height="12" rx="6" />
        <rect className="bv-bs" x="128" y="154" width="218" height="36" rx="10" />
        <rect className="bv-br" x="140" y="166" width="104" height="12" rx="6" />
        <rect className="bv-br" x="270" y="166" width="64" height="12" rx="6" />
        <rect className="bv-sd" x="140" y="206" width="76" height="12" rx="6" />
        <rect className="bv-sd" x="298" y="206" width="36" height="12" rx="6" />
        <rect className="bv-sd" x="140" y="238" width="110" height="12" rx="6" />
        <rect className="bv-sd" x="280" y="238" width="54" height="12" rx="6" />
        <path className="bv-l bv-l-mo" d="M140 274h194" />
        <rect className="bv-sd" x="150" y="318" width="26" height="36" rx="6" />
        <rect className="bv-sd" x="188" y="300" width="26" height="54" rx="6" />
        <rect className="bv-or" x="226" y="308" width="26" height="46" rx="6" />
        <rect className="bv-br" x="264" y="286" width="26" height="68" rx="6" />
      </g>
      <circle className="bv-iv bv-t-br" cx="352" cy="252" r="72" />
      <rect className="bv-bs" x="302" y="232" width="100" height="40" rx="12" />
      <rect className="bv-br" x="314" y="246" width="50" height="12" rx="6" />
      <path className="bv-l bv-l-br" d="M378 262v-22m-9 9 9-9 9 9" />
      <path className="bv-manche" d="M405 305l52 52" />
    </Cadre>
  );
}

/** Formations IA : une salle de réunion, l'équipe face à l'écran, une personne qui montre. */
function VisuelFormations() {
  return (
    <Cadre alt="Une équipe en salle de réunion devant un écran qui affiche une courbe ; une personne la montre.">
      <path
        className="bv-sa"
        d="M40 236C40 118 132 36 262 36s218 70 218 184-98 192-226 192S40 352 40 236z"
      />
      <g transform="rotate(-3 250 140)">
        <rect className="bv-mo" x="92" y="46" width="300" height="176" rx="16" />
        <path className="bv-l bv-l-pe bv-gros" d="M122 186l56-30 44 14 56-56 62-22" />
        <circle className="bv-br" cx="340" cy="92" r="11" />
        <rect className="bv-or" x="124" y="72" width="72" height="12" rx="6" />
        <rect className="bv-ms" x="124" y="94" width="46" height="10" rx="5" />
      </g>
      <circle className="bv-br" cx="446" cy="150" r="24" />
      <path className="bv-br" d="M410 300v-74a36 36 0 0 1 72 0v74z" />
      <path className="bv-l bv-l-br bv-gros" d="M420 214l-40-46" />
      <g>
        <circle className="bv-mo" cx="120" cy="262" r="22" />
        <path className="bv-mo" d="M86 344v-30a34 34 0 0 1 68 0v30z" />
        <circle className="bv-or" cx="202" cy="254" r="22" />
        <path className="bv-or" d="M168 344v-38a34 34 0 0 1 68 0v38z" />
        <circle className="bv-bd" cx="284" cy="262" r="22" />
        <path className="bv-bd" d="M250 344v-30a34 34 0 0 1 68 0v30z" />
        <circle className="bv-pe bv-t" cx="360" cy="258" r="21" />
        <path className="bv-pe bv-t" d="M328 344v-34a32 32 0 0 1 64 0v34z" />
      </g>
      <rect className="bv-bd" x="56" y="328" width="408" height="58" rx="29" />
      <rect className="bv-pa bv-t" x="176" y="312" width="62" height="38" rx="6" />
      <rect className="bv-pa bv-t" x="300" y="318" width="52" height="30" rx="6" />
    </Cadre>
  );
}

/** Mise en place : messagerie, tableur et factures reliés à un tableau de bord, coche de contrôle. */
function VisuelMiseEnPlace() {
  return (
    <Cadre alt="Trois outils de l’entreprise, messagerie, tableur et factures, reliés à un tableau de bord vérifié.">
      <path
        className="bv-pe"
        d="M44 214C44 104 140 28 262 28s218 80 218 196-100 188-226 188S44 324 44 214z"
      />
      <path
        className="bv-l bv-l-br bv-tiret"
        d="M132 104c70 0 60 80 138 96M132 220h138M132 336c70 0 60-76 138-92"
      />
      <g>
        <rect className="bv-pa bv-t" x="48" y="62" width="88" height="84" rx="20" />
        <path className="bv-l bv-l-mo" d="M68 90h48v32H68zm0 0 24 18 24-18" />
        <rect className="bv-pa bv-t" x="48" y="178" width="88" height="84" rx="20" />
        <path className="bv-l bv-l-mo" d="M68 202h48v36H68zm0 12h48m-48 12h48m-32-24v36" />
        <rect className="bv-pa bv-t" x="48" y="294" width="88" height="84" rx="20" />
        <path
          className="bv-l bv-l-mo"
          d="M74 312h36v48l-6-5-6 5-6-5-6 5-6-5-6 5zm8 12h20m-20 10h14"
        />
      </g>
      <g transform="rotate(4 380 220)">
        <rect className="bv-mo" x="270" y="84" width="208" height="272" rx="22" />
        <path className="bv-l bv-l-ms bv-jauge" d="M316 210a58 58 0 0 1 116 0" />
        <path className="bv-l bv-l-pe bv-jauge" d="M316 210a58 58 0 0 1 86-50" />
        <path className="bv-l bv-l-pa bv-gros" d="M374 210l24-40" />
        <circle className="bv-pa" cx="374" cy="210" r="8" />
        <rect className="bv-ms" x="300" y="246" width="148" height="14" rx="7" />
        <rect className="bv-or" x="300" y="246" width="96" height="14" rx="7" />
        <rect className="bv-ms" x="300" y="276" width="148" height="14" rx="7" />
        <rect className="bv-pe" x="300" y="276" width="124" height="14" rx="7" />
        <rect className="bv-ms" x="300" y="306" width="84" height="14" rx="7" />
      </g>
      <circle className="bv-br bv-t-iv" cx="452" cy="104" r="34" />
      <path className="bv-l bv-l-pa bv-gros" d="M436 104l11 12 22-24" />
    </Cadre>
  );
}

/** Coaching IA : un dirigeant et un expert au bureau, une feuille de route à jalons qui monte. */
function VisuelCoaching() {
  return (
    <Cadre alt="Un dirigeant et un expert à un bureau, devant une feuille de route à trois jalons qui monte.">
      <path
        className="bv-sa"
        d="M36 226C36 110 138 32 266 32s216 76 216 190-98 190-224 190S36 342 36 226z"
      />
      <path className="bv-l bv-l-br bv-tiret" d="M120 220c40-70 96-20 140-70s76-76 130-92" />
      <circle className="bv-or bv-t" cx="150" cy="186" r="13" />
      <circle className="bv-pe bv-t" cx="262" cy="148" r="13" />
      <circle className="bv-br bv-t" cx="338" cy="84" r="13" />
      <path className="bv-l bv-l-mo bv-gros" d="M392 96V34" />
      <path className="bv-br" d="M392 34h54l-14 18 14 18h-54z" />
      <g>
        <circle className="bv-mo" cx="128" cy="258" r="25" />
        <path className="bv-mo" d="M88 352v-34a40 40 0 0 1 80 0v34z" />
        <circle className="bv-br" cx="394" cy="254" r="25" />
        <path className="bv-br" d="M354 352v-38a40 40 0 0 1 80 0v38z" />
      </g>
      <rect className="bv-bd" x="52" y="336" width="416" height="26" rx="13" />
      <rect className="bv-bd" x="96" y="360" width="20" height="46" rx="8" />
      <rect className="bv-bd" x="404" y="360" width="20" height="46" rx="8" />
      <g transform="rotate(-4 260 300)">
        <rect className="bv-pa bv-t" x="196" y="262" width="128" height="78" rx="12" />
        <rect className="bv-sd" x="214" y="306" width="16" height="20" rx="4" />
        <rect className="bv-or" x="238" y="294" width="16" height="32" rx="4" />
        <rect className="bv-pe" x="262" y="300" width="16" height="26" rx="4" />
        <rect className="bv-br" x="286" y="280" width="16" height="46" rx="4" />
      </g>
    </Cadre>
  );
}

/** Sites web IA : une vitrine de boutique dans une fenêtre de navigateur, une réponse qui part. */
function VisuelSitesWeb() {
  return (
    <Cadre alt="La vitrine d’une boutique dans une fenêtre de navigateur ; une bulle répond à un visiteur.">
      <path
        className="bv-pe"
        d="M40 220C40 108 138 30 264 30s216 78 216 192-98 190-226 190S40 332 40 220z"
      />
      <g transform="rotate(-3 250 210)">
        <rect className="bv-pa bv-t" x="62" y="56" width="372" height="292" rx="20" />
        <path className="bv-mo" d="M62 76a20 20 0 0 1 20-20h332a20 20 0 0 1 20 20v22H62z" />
        <circle className="bv-pe" cx="88" cy="77" r="6" />
        <circle className="bv-or" cx="108" cy="77" r="6" />
        <circle className="bv-ms" cx="128" cy="77" r="6" />
        <rect className="bv-ms" x="160" y="69" width="180" height="16" rx="8" />
        <rect className="bv-mo" x="150" y="122" width="196" height="30" rx="8" />
        <rect className="bv-pe" x="176" y="132" width="144" height="10" rx="5" />
        <path
          className="bv-br"
          d="M118 160h260l18 44a22 22 0 0 1-43 4 22 22 0 0 1-43 0 22 22 0 0 1-44 0 22 22 0 0 1-43 0 22 22 0 0 1-43 0 22 22 0 0 1-43-4z"
        />
        <rect className="bv-sa bv-t" x="132" y="226" width="232" height="122" />
        <rect className="bv-pe bv-t" x="150" y="244" width="96" height="72" rx="6" />
        <rect className="bv-bd" x="282" y="244" width="60" height="104" rx="6" />
        <circle className="bv-or" cx="296" cy="298" r="5" />
      </g>
      <g transform="rotate(5 410 300)">
        <path
          className="bv-br bv-t-iv"
          d="M336 262a22 22 0 0 1 22-22h100a22 22 0 0 1 22 22v44a22 22 0 0 1-22 22h-64l-30 26v-26h-6a22 22 0 0 1-22-22z"
        />
        <circle className="bv-pa" cx="376" cy="284" r="8" />
        <circle className="bv-pa" cx="408" cy="284" r="8" />
        <circle className="bv-pa" cx="440" cy="284" r="8" />
      </g>
      <g transform="rotate(-6 96 330)">
        <rect className="bv-pa bv-t" x="34" y="304" width="134" height="58" rx="16" />
        <circle className="bv-or" cx="62" cy="333" r="14" />
        <path className="bv-l bv-l-mo" d="M55 333l5 6 10-12" />
        <rect className="bv-sd" x="86" y="322" width="64" height="9" rx="4.5" />
        <rect className="bv-sd" x="86" y="338" width="42" height="9" rx="4.5" />
      </g>
    </Cadre>
  );
}

const VISUELS: Record<string, () => ReactNode> = {
  "blog-audits-ia": VisuelAudit,
  "blog-formations-ia": VisuelFormations,
  "blog-implementations-ia": VisuelMiseEnPlace,
  "blog-coaching-1-to-1": VisuelCoaching,
  "blog-sites-web-augmentes": VisuelSitesWeb,
};

/** Dessin du héros d'une rubrique ; une rubrique sans dessin propre reçoit celui de la mise en pratique. */
export function VisuelRubrique({ slug }: { slug: string }) {
  const V = VISUELS[slug] ?? VisuelMiseEnPlace;
  return <V />;
}

export function rubriqueAUnVisuel(slug: string): boolean {
  return slug in VISUELS;
}
