import { Pli } from "./Replis";
import { TEXTES_JOURNEE_IA as T } from "./textes";

// La journée en trois panneaux (maquette du style B). Dessins décoratifs : le sens est écrit à côté.

const CADRE = {
  viewBox: "0 0 360 230",
  className: "h-auto w-full min-[1100px]:mt-auto",
  "aria-hidden": true,
  focusable: false,
} as const;

function Audit() {
  return (
    <svg {...CADRE}>
      <circle cx="76" cy="176" r="62" fill="var(--color-pep-jaune-clair)" />
      <path d="M0 176h360v54H0z" fill="var(--color-terracotta-deep)" />
      <path d="M150 72h150v104H150z" fill="var(--color-mocha-fg)" />
      <path
        d="M168 92h50v14h-50zM168 118h80v10h-80zM168 138h62v10h-62z"
        fill="var(--color-pep-peche)"
      />
      <circle cx="262" cy="116" r="38" fill="none" stroke="var(--color-mocha)" strokeWidth="12" />
      <path d="M289 143l34 34" stroke="var(--color-mocha)" strokeWidth="16" strokeLinecap="round" />
      <path
        d="M246 118l12 12 20-24"
        fill="none"
        stroke="var(--color-terracotta)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Formation() {
  return (
    <svg {...CADRE}>
      <circle cx="300" cy="52" r="40" fill="var(--color-terracotta)" />
      <path d="M60 38h150v96H60z" fill="var(--color-mocha)" />
      <path
        d="M82 110l28-32 24 18 38-38"
        fill="none"
        stroke="var(--color-pep-jaune-clair)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M0 206h360v24H0z" fill="var(--color-mocha)" />
      <g fill="var(--color-terracotta-deep)">
        <circle cx="70" cy="154" r="20" />
        <path d="M34 230c0-32 14-50 36-50s36 18 36 50z" />
      </g>
      <g fill="var(--color-terracotta)">
        <circle cx="150" cy="148" r="20" />
        <path d="M114 230c0-36 14-56 36-56s36 20 36 56z" />
      </g>
      <g fill="var(--color-mocha)">
        <circle cx="230" cy="154" r="20" />
        <path d="M194 230c0-32 14-50 36-50s36 18 36 50z" />
      </g>
      <g fill="var(--color-terracotta-deep)">
        <circle cx="306" cy="146" r="20" />
        <path d="M270 230c0-38 14-58 36-58s36 20 36 58z" />
      </g>
    </svg>
  );
}

function Rapport() {
  return (
    <svg {...CADRE}>
      <path d="M0 206h360v24H0z" fill="var(--color-ink)" />
      <path d="M300 34a34 34 0 1 0 22 60a40 40 0 0 1-22-60z" fill="var(--color-pep-jaune-clair)" />
      <g transform="rotate(-5 170 130)">
        <path d="M104 34h132v176H104z" fill="var(--color-mocha-fg)" />
        <path d="M104 34h132v44H104z" fill="var(--color-pep-safran)" />
        <path
          d="M124 180v-30h20v30zM154 180v-48h20v48zM184 180v-70h20v70z"
          fill="var(--color-terracotta)"
        />
        <path d="M124 92h70v9h-70z" fill="var(--color-sand-deep)" />
      </g>
      <circle cx="246" cy="172" r="32" fill="var(--color-pep-vert-light)" />
      <path
        d="M231 173l11 11 20-23"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const PANNEAUX = [
  { fond: "bg-terracotta text-paper", Dessin: Audit },
  { fond: "text-ink bg-[var(--color-pep-safran)]", Dessin: Formation },
  { fond: "bg-mocha text-mocha-fg", Dessin: Rapport },
];

export function Moments() {
  return (
    <section className="flex flex-col gap-3">
      <p className="leading-relaxed font-semibold">{T.bref.ou}</p>
      <ol className="grid grid-cols-1 overflow-hidden rounded-3xl min-[1100px]:grid-cols-3">
        {PANNEAUX.map(({ fond, Dessin }, i) => (
          <li
            key={T.moments[i]!.quoi}
            className={`grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-end max-[299px]:grid-cols-1 min-[1100px]:flex min-[1100px]:min-h-[260px] min-[1100px]:flex-col min-[1100px]:items-stretch ${fond}`}
          >
            <p className="self-center p-4 leading-tight [overflow-wrap:anywhere] min-[1100px]:self-start">
              <span className="block font-bold">{T.moments[i]!.quand}</span>
              <span className="mt-1 block text-[length:var(--sb-carte)] font-extrabold">
                {T.moments[i]!.quoi}
              </span>
            </p>
            <Dessin />
          </li>
        ))}
      </ol>
      <Pli titre={T.bref.detail}>
        <p className="leading-relaxed">{T.bref.deroule}</p>
      </Pli>
    </section>
  );
}
