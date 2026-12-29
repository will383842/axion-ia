/** Les petits personnages dessinés du bloc « ambiance ». Pur décor : ni photo, ni nom, aucune personne réelle. */
const PEAUX = {
  claire: "var(--color-pep-peche)",
  mate: "color-mix(in srgb, var(--color-terracotta-on-mocha) 60%, var(--color-pep-peche))",
  foncee: "color-mix(in srgb, var(--color-mocha) 55%, var(--color-terracotta-on-mocha))",
} as const;

const GRIS = "color-mix(in srgb, var(--color-mocha) 25%, var(--color-paper))";
const MOCHA = "var(--color-mocha)";
const ROUX = "var(--color-terracotta-deep)";

type Coupe = "long" | "court" | "chignon" | "boucles";

interface Dessin {
  fond: string;
  peau: keyof typeof PEAUX;
  cheveux: string;
  coupe: Coupe;
  habit: string;
  lunettes?: boolean;
}

/** Six personnages : âges, coiffures et teints variés. */
const DESSINS: readonly Dessin[] = [
  {
    fond: "var(--color-pep-jaune-clair)",
    peau: "claire",
    cheveux: MOCHA,
    coupe: "long",
    habit: "var(--color-terracotta)",
  },
  {
    fond: "var(--color-pep-vert-soft)",
    peau: "foncee",
    cheveux: MOCHA,
    coupe: "court",
    habit: "var(--color-pep-vert)",
  },
  {
    fond: "var(--color-pep-peche)",
    peau: "mate",
    cheveux: GRIS,
    coupe: "chignon",
    habit: MOCHA,
    lunettes: true,
  },
  {
    fond: "var(--color-pep-vert-soft)",
    peau: "claire",
    cheveux: GRIS,
    coupe: "court",
    habit: "var(--color-terracotta)",
    lunettes: true,
  },
  {
    fond: "var(--color-pep-jaune-clair)",
    peau: "foncee",
    cheveux: MOCHA,
    coupe: "boucles",
    habit: "var(--color-pep-vert)",
  },
  {
    fond: "var(--color-pep-vert-soft)",
    peau: "claire",
    cheveux: ROUX,
    coupe: "chignon",
    habit: "var(--color-pep-safran)",
  },
];

export const NOMBRE_DE_PERSONNAGES = DESSINS.length;

function Derriere({ coupe, couleur }: { coupe: Coupe; couleur: string }) {
  if (coupe === "long")
    return <path d="M35 58c0-22 11-34 25-34s25 12 25 34v34H35z" fill={couleur} />;
  if (coupe === "chignon") return <circle cx="60" cy="21" r="11" fill={couleur} />;
  if (coupe === "boucles")
    return (
      <g fill={couleur}>
        <circle cx="42" cy="42" r="13" />
        <circle cx="60" cy="33" r="15" />
        <circle cx="78" cy="42" r="13" />
        <circle cx="38" cy="58" r="10" />
        <circle cx="82" cy="58" r="10" />
      </g>
    );
  return null;
}

export function Personnage({ rang }: { rang: number }) {
  const d = DESSINS[rang % DESSINS.length]!;
  return (
    <svg className="aa-amb-p" viewBox="0 0 120 130" aria-hidden="true" focusable="false">
      <path d="M8 130V60a52 52 0 0 1 104 0v70z" fill={d.fond} />
      <Derriere coupe={d.coupe} couleur={d.cheveux} />
      <path d="M20 130c0-22 16-34 40-34s40 12 40 34z" fill={d.habit} />
      <path d="M51 78h18v18a9 9 0 0 1-18 0z" fill={PEAUX[d.peau]} />
      <ellipse cx="60" cy="58" rx="20" ry="24" fill={PEAUX[d.peau]} />
      <path
        d="M39 56c0-20 9-28 21-28s21 8 21 28c-5-6-9-11-12-15-7 6-19 9-30 15z"
        fill={d.cheveux}
      />
      <g fill="none" stroke={MOCHA} strokeWidth="2.4" strokeLinecap="round">
        <path d="M49 60q3-3 6 0M65 60q3-3 6 0M52 70q8 8 16 0" />
        {d.lunettes ? (
          <path d="M58 60h4M52 66a6 6 0 1 1 .1 0zM68 66a6 6 0 1 1 .1 0z" strokeWidth="1.8" />
        ) : null}
      </g>
    </svg>
  );
}
