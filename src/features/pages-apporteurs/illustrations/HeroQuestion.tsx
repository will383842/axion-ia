/**
 * Héros « Question » : un dessin par idée, posé sur le même disque clair. Aucun texte dans le dessin (les mots de la
 * page sont en HTML, dessous) et aucune couleur ici : les classes `aa-b1-q-*` la donnent (`pages-apporteurs-b1.css`).
 */
import type { ReactElement } from "react";

const f = (teinte: "clair" | "sable" | "peche" | "safran" | "terre" | "mocha"): string =>
  `aa-b1-q-${teinte}`;
const TRAIT = "aa-b1-q-trait";
const TRAIT_FONCE = "aa-b1-q-trait aa-b1-q-trait--fonce";

function Tour({ x, y, l, etages }: { x: number; y: number; l: number; etages: number }) {
  const h = etages * 26 + 14;
  return (
    <g transform={`translate(${x} ${y - h})`}>
      <rect className={f("sable")} width={l} height={h} rx="8" />
      {Array.from({ length: etages * 2 }, (_, i) => (
        <rect
          key={i}
          className={f(i % 3 === 1 ? "safran" : "mocha")}
          x={10 + (i % 2) * (l / 2 - 4)}
          y={12 + Math.floor(i / 2) * 26}
          width={l / 2 - 16}
          height="14"
          rx="3"
        />
      ))}
    </g>
  );
}

function Tete({ x, y, fonce = false }: { x: number; y: number; fonce?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className={f("mocha")} r="22" />
      <path className={f(fonce ? "mocha" : "terre")} d="M-40 84c0-34 16-54 40-54s40 20 40 54z" />
    </g>
  );
}

const DESSINS = {
  /** Une carte d'activité, son numéro et sa coche. */
  carte: (
    <>
      <rect className={f("mocha")} x="52" y="92" width="216" height="140" rx="20" />
      <circle className={f("peche")} cx="100" cy="146" r="26" />
      <path className={f("terre")} d="M70 204c0-22 12-34 30-34s30 12 30 34z" />
      <rect className={f("safran")} x="152" y="124" width="92" height="14" rx="7" />
      <rect className={f("sable")} x="152" y="152" width="70" height="12" rx="6" />
      <rect className={f("sable")} x="152" y="178" width="84" height="12" rx="6" />
      <circle className={f("terre")} cx="256" cy="226" r="34" />
      <path className={`${TRAIT} aa-b1-q-trait--clair`} d="M241 227l11 11 20-23" />
    </>
  ),
  /** Un document lu à la loupe. */
  loupe: (
    <>
      <rect className={f("sable")} x="74" y="58" width="146" height="190" rx="14" />
      {[88, 116, 144, 172, 200].map((y, i) => (
        <rect
          key={y}
          className={f(i === 2 ? "terre" : "mocha")}
          x="96"
          y={y}
          width={i % 2 ? 74 : 102}
          height="10"
          rx="5"
        />
      ))}
      <path className={TRAIT_FONCE} d="M232 214l40 42" />
      <circle className={f("peche")} cx="200" cy="180" r="46" />
      <circle className={TRAIT} cx="200" cy="180" r="46" />
      <path className={TRAIT_FONCE} d="M180 181l14 14 26-30" />
    </>
  ),
  /** Une porte qu'on ouvre : la personne présente, l'équipe entre. */
  porte: (
    <>
      <rect className={f("mocha")} x="112" y="52" width="132" height="204" rx="10" />
      <rect className={f("safran")} x="126" y="66" width="104" height="190" />
      <path className={f("terre")} d="M126 66l-58 24v190l58-24z" />
      <circle className={f("sable")} cx="112" cy="172" r="7" />
      <path className={f("peche")} d="M126 256h104l34 34H92z" />
      <Tete x={184} y={158} fonce />
    </>
  ),
  /** Deux plateaux en équilibre : une pièce, une part. */
  balance: (
    <>
      <path className={TRAIT_FONCE} d="M160 74v170M112 250h96M68 104h184" />
      <circle className={f("terre")} cx="160" cy="72" r="16" />
      <path
        className={`${TRAIT} aa-b1-q-trait--fin`}
        d="M72 106l-28 70M72 106l28 70M248 106l-28 70M248 106l28 70"
      />
      <path className={f("terre")} d="M28 178h88c0 26-18 42-44 42s-44-16-44-42z" />
      <path className={f("terre")} d="M204 178h88c0 26-18 42-44 42s-44-16-44-42z" />
      <circle className={f("safran")} cx="72" cy="156" r="20" />
      <circle className={f("peche")} cx="248" cy="154" r="22" />
      <path className={f("mocha")} d="M248 154v-22a22 22 0 0 1 22 22z" />
    </>
  ),
  /** Deux cartes côte à côte : deux métiers, deux gestes. */
  "deux-cartes": (
    <>
      <g transform="rotate(-8 110 160)">
        <rect className={f("mocha")} x="48" y="82" width="116" height="156" rx="18" />
        <path className={f("safran")} d="M80 132h52l8 58H72z" />
        <path className={`${TRAIT} aa-b1-q-trait--clair`} d="M92 136c0-26 28-26 28 0" />
      </g>
      <g transform="rotate(8 214 160)">
        <rect className={f("terre")} x="158" y="86" width="116" height="156" rx="18" />
        <circle className={f("peche")} cx="194" cy="150" r="15" />
        <circle className={f("sable")} cx="240" cy="150" r="15" />
        <path className={`${TRAIT} aa-b1-q-trait--clair`} d="M190 194h48M226 182l13 12-13 12" />
      </g>
    </>
  ),
  /** Les mots rangés en tuiles. */
  mosaique: (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <rect
          key={i}
          className={f(
            (
              [
                "terre",
                "sable",
                "safran",
                "mocha",
                "peche",
                "terre",
                "sable",
                "mocha",
                "safran",
              ] as const
            )[i]!,
          )}
          x={64 + (i % 3) * 66}
          y={64 + Math.floor(i / 3) * 66}
          width="58"
          height="58"
          rx={i % 2 ? 29 : 12}
        />
      ))}
    </>
  ),
  /** Une conversation à deux. */
  bulles: (
    <>
      <path
        className={f("terre")}
        d="M58 70h134a18 18 0 0 1 18 18v50a18 18 0 0 1-18 18h-88l-30 28v-28H58a18 18 0 0 1-18-18V88a18 18 0 0 1 18-18z"
      />
      <path
        className={f("mocha")}
        d="M140 172h124a18 18 0 0 1 18 18v44a18 18 0 0 1-18 18h-14v26l-28-26h-82a18 18 0 0 1-18-18v-44a18 18 0 0 1 18-18z"
      />
      <rect className={f("sable")} x="64" y="94" width="118" height="12" rx="6" />
      <rect className={f("safran")} x="64" y="120" width="74" height="12" rx="6" />
      {[168, 202, 236].map((x) => (
        <circle key={x} className={f("peche")} cx={x} cy="212" r="10" />
      ))}
    </>
  ),
  /** Un carnet de contacts ouvert. */
  carnet: (
    <>
      <path className={f("mocha")} d="M42 84h118v164H42zM160 84h118v164H160z" />
      <path className={f("sable")} d="M54 74h100v160H54z" />
      <path className={f("peche")} d="M166 74h100v160H166z" />
      {[98, 146, 194].map((y, i) => (
        <g key={y}>
          <circle className={f(i === 1 ? "terre" : "mocha")} cx="78" cy={y} r="12" />
          <rect className={f("mocha")} x="98" y={y - 5} width="42" height="10" rx="5" />
          <circle className={f(i === 1 ? "mocha" : "terre")} cx="190" cy={y} r="12" />
          <rect className={f("mocha")} x="210" y={y - 5} width="42" height="10" rx="5" />
        </g>
      ))}
      <path className={f("terre")} d="M232 74h18v52l-9-10-9 10z" />
    </>
  ),
  /** Des pièces empilées à côté d'une recommandation. */
  pieces: (
    <>
      <rect className={f("sable")} x="58" y="70" width="118" height="152" rx="14" />
      <circle className={f("mocha")} cx="117" cy="116" r="20" />
      <path className={f("terre")} d="M82 178c0-24 14-38 35-38s35 14 35 38z" />
      <rect className={f("mocha")} x="84" y="194" width="66" height="10" rx="5" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect className={f("terre")} x="176" y={226 - i * 26} width="92" height="24" rx="12" />
          <rect className={f("safran")} x="176" y={222 - i * 26} width="92" height="20" rx="10" />
        </g>
      ))}
    </>
  ),
  /** Plusieurs entreprises, plusieurs tailles. */
  immeubles: (
    <>
      <Tour x={50} y={246} l={68} etages={4} />
      <Tour x={126} y={246} l={74} etages={6} />
      <Tour x={208} y={246} l={64} etages={3} />
      <rect className={f("terre")} x="40" y="246" width="240" height="12" rx="6" />
    </>
  ),
  /** Un repère posé sur une entreprise parmi d'autres. */
  reperes: (
    <>
      <Tour x={44} y={256} l={62} etages={3} />
      <Tour x={124} y={256} l={74} etages={4} />
      <Tour x={216} y={256} l={62} etages={3} />
      <path
        className={f("terre")}
        d="M161 142c-26-30-38-48-38-66a38 38 0 0 1 76 0c0 18-12 36-38 66z"
      />
      <circle className={f("peche")} cx="161" cy="76" r="15" />
    </>
  ),
  /** Un poteau et ses directions : plusieurs activités, chacune la sienne. */
  directions: (
    <>
      <rect className={f("mocha")} x="152" y="54" width="16" height="220" rx="8" />
      <path className={f("terre")} d="M82 76h142l28 24-28 24H82z" />
      <path className={f("safran")} d="M238 138H104l-28 22 28 22h134z" />
      <path className={f("sable")} d="M98 196h116l26 21-26 21H98z" />
      <path className={f("peche")} d="M96 274h128l18 16H78z" />
    </>
  ),
  /** Des marches : on commence par la première. */
  marches: (
    <>
      <path className={f("sable")} d="M54 226h62v34H54z" />
      <path className={f("safran")} d="M116 186h58v74h-58z" />
      <path className={f("peche")} d="M174 146h54v114h-54z" />
      <path className={f("terre")} d="M228 106h44v154h-44z" />
      <Tete x={86} y={142} />
      <path className={`${TRAIT} aa-b1-q-trait--fonce`} d="M150 112l44-42M170 66l26 2 2 26" />
    </>
  ),
  /** Un écran déjà en place, et ce qui vient s'y ajouter. */
  ecran: (
    <>
      <rect className={f("mocha")} x="46" y="76" width="204" height="138" rx="16" />
      <rect className={f("sable")} x="60" y="90" width="176" height="110" rx="6" />
      <path className={f("mocha")} d="M128 214h40l8 34h-56z" />
      <rect className={f("terre")} x="78" y="152" width="22" height="34" rx="4" />
      <rect className={f("safran")} x="110" y="132" width="22" height="54" rx="4" />
      <rect className={f("mocha")} x="142" y="112" width="22" height="74" rx="4" />
      <circle className={f("terre")} cx="244" cy="206" r="42" />
      <path className={`${TRAIT} aa-b1-q-trait--clair`} d="M244 186v40M224 206h40" />
    </>
  ),
  /** Une personne écoutée, un avis qui mène à une entreprise. */
  relais: (
    <>
      <Tete x={92} y={150} />
      <path className={`${TRAIT} aa-b1-q-trait--fonce`} d="M142 164h42M170 148l16 16-16 16" />
      <Tour x={200} y={240} l={74} etages={5} />
      <circle className={f("safran")} cx="92" cy="86" r="16" />
      <rect className={f("terre")} x="46" y="234" width="232" height="12" rx="6" />
    </>
  ),
  /** Un panneau affiché, lisible par tous. */
  affiche: (
    <>
      <path className={TRAIT_FONCE} d="M104 216v56M216 216v56" />
      <rect className={f("mocha")} x="54" y="70" width="212" height="154" rx="16" />
      <rect className={f("sable")} x="68" y="84" width="184" height="126" rx="8" />
      <circle className={f("terre")} cx="116" cy="146" r="32" />
      <path className={`${TRAIT} aa-b1-q-trait--clair`} d="M102 147l10 10 19-22" />
      <rect className={f("mocha")} x="164" y="116" width="70" height="12" rx="6" />
      <rect className={f("safran")} x="164" y="140" width="70" height="12" rx="6" />
      <rect className={f("mocha")} x="164" y="164" width="48" height="12" rx="6" />
    </>
  ),
} as const satisfies Readonly<Record<string, ReactElement>>;

export const DESSINS_QUESTION: ReadonlyArray<string> = Object.keys(DESSINS);

export function HeroQuestion({ nom }: { nom: string }) {
  const retenu = (nom in DESSINS ? nom : "loupe") as keyof typeof DESSINS;
  return (
    <svg
      viewBox="0 0 320 320"
      className="aa-b1-dessin"
      data-dessin={retenu}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="160" cy="160" r="156" className="aa-b1-d-fond" />
      {DESSINS[retenu]}
    </svg>
  );
}
