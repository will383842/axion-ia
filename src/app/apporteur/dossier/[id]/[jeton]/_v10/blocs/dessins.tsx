/**
 * Les dessins du style B : tracés en ligne, couleurs de la charte par jetons, tous décoratifs
 * (`aria-hidden` ; le sens est toujours écrit à côté). Serveur.
 */
type Props = { className?: string };

const C = {
  mocha: "var(--color-mocha)",
  clair: "var(--color-mocha-fg)",
  brique: "var(--color-terracotta)",
  briqueFonce: "var(--color-terracotta-deep)",
  corail: "var(--color-terracotta-on-mocha)",
  safran: "var(--color-pep-safran)",
  jaune: "var(--color-pep-jaune-clair)",
  vertClair: "var(--color-pep-vert-light)",
} as const;

const cadre = (viewBox: string, className: string) => ({
  viewBox,
  className: `sb-decor ${className}`.trim(),
  "aria-hidden": true,
  focusable: false,
});

function Pile({ x, n, dessus, flanc }: { x: number; n: number; dessus: string; flanc: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, k) => {
        const y = 250 - k * 30;
        return (
          <g key={k}>
            <path d={`M${x - 62} ${y}v18a62 20 0 0 0 124 0v-18z`} fill={flanc} />
            <ellipse cx={x} cy={y} rx="62" ry="20" fill={dessus} />
          </g>
        );
      })}
      <ellipse
        cx={x}
        cy={250 - (n - 1) * 30}
        rx="42"
        ry="12"
        fill="none"
        stroke={flanc}
        strokeWidth="5"
      />
    </>
  );
}

/** Deux piles de pièces et une étincelle. */
export function Pieces({ className = "sb-decor-pieces" }: Props) {
  return (
    <svg {...cadre("0 0 300 300", className)}>
      <Pile x={84} n={4} dessus={C.jaune} flanc={C.brique} />
      <Pile x={214} n={7} dessus={C.safran} flanc={C.briqueFonce} />
      <path d="M96 60l7 17 17 7-17 7-7 17-7-17-17-7 17-7z" fill={C.clair} />
    </svg>
  );
}

/** La coupe d'un challenge ; `etoile` contraste avec la coupe. */
export function Trophee({
  className = "sb-decor-trophee",
  coupe = C.mocha,
  etoile = C.safran,
}: Props & { coupe?: string; etoile?: string }) {
  return (
    <svg {...cadre("0 0 200 200", className)}>
      <path d="M54 30h92v44c0 30-20 50-46 50S54 104 54 74z" fill={coupe} />
      <path
        d="M54 44H28c0 30 10 44 32 46M146 44h26c0 30-10 44-32 46"
        fill="none"
        stroke={coupe}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path d="M92 122h16v28H92zM64 150h72v22H64z" fill={coupe} />
      <path
        d="M100 52l7.5 15 16.5 2.4-12 11.7 2.8 16.4-14.8-7.8-14.8 7.8 2.8-16.4-12-11.7 16.5-2.4z"
        fill={etoile}
      />
    </svg>
  );
}

/** La vitrine d'une entreprise : auvent rayé, porte, devanture. */
export function Vitrine({ className = "sb-decor-vitrine" }: Props) {
  return (
    <svg {...cadre("0 0 320 220", className)}>
      <path d="M30 92h260v128H30z" fill={C.mocha} />
      <path d="M52 128h96v92H52z" fill={C.jaune} />
      <path d="M178 128h86v58h-86z" fill={C.clair} />
      <path d="M100 128v92" stroke={C.mocha} strokeWidth="5" />
      <circle cx="90" cy="178" r="5" fill={C.mocha} />
      <circle cx="111" cy="178" r="5" fill={C.mocha} />
      <path
        d="M190 172c10-16 20-16 30 0s20 16 32 0"
        fill="none"
        stroke={C.brique}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M14 44h292v44a24.3 24.3 0 0 1-48.6 0a24.3 24.3 0 0 1-48.7 0a24.3 24.3 0 0 1-48.7 0a24.3 24.3 0 0 1-48.6 0a24.3 24.3 0 0 1-48.7 0a24.3 24.3 0 0 1-48.7 0z"
        fill={C.clair}
      />
      <path
        d="M14 44h48.7v44a24.3 24.3 0 0 1-48.7 0zM111.3 44h48.7v44a24.3 24.3 0 0 1-48.7 0zM208.7 44h48.7v44a24.3 24.3 0 0 1-48.7 0z"
        fill={C.brique}
      />
    </svg>
  );
}

/** Le carnet de contacts. */
export function Carnet({ className = "sb-decor-carnet" }: Props) {
  return (
    <svg {...cadre("0 0 200 170", className)}>
      <path
        d="M44 16h122a12 12 0 0 1 12 12v130H44a12 12 0 0 1-12-12V28a12 12 0 0 1 12-12z"
        fill={C.brique}
      />
      <path d="M56 16h110a12 12 0 0 1 12 12v130H56z" fill={C.clair} />
      <path d="M178 34h14v26h-14z" fill={C.safran} />
      <path d="M178 66h14v26h-14z" fill={C.corail} />
      <path d="M178 98h14v26h-14z" fill={C.vertClair} />
      <circle cx="116" cy="66" r="20" fill={C.mocha} />
      <path d="M78 126c0-24 16-36 38-36s38 12 38 36z" fill={C.mocha} />
      <path
        d="M22 40h24M22 70h24M22 100h24M22 130h24"
        stroke={C.jaune}
        strokeWidth="8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Un contrat signé et son crayon. Posé dans le bloc, à côté du texte : jamais dessous. */
export function Contrat({ className = "w-20 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 200 180" className={className} aria-hidden focusable={false}>
      <g transform="rotate(-6 84 92)">
        <path d="M24 14h120v156H24z" fill={C.clair} />
        <path d="M24 14h120v32H24z" fill={C.safran} />
        <path
          d="M42 66h84M42 86h84M42 106h56"
          stroke={C.corail}
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M44 146c10-24 20-24 18-6s14 10 20-4 12 8 24 2"
          fill="none"
          stroke={C.briqueFonce}
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      <path d="M176 48l20 14-50 70-20-14z" fill={C.corail} />
      <path d="M126 118l20 14-26 14z" fill={C.jaune} />
    </svg>
  );
}

/** Une lettre qui sort de son enveloppe. Même pose que `Contrat`. */
export function Enveloppe({ className = "w-20 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden focusable={false}>
      <path d="M10 66l90-58 90 58z" fill={C.briqueFonce} />
      <path d="M36 26h128v90H36z" fill={C.clair} />
      <path d="M56 46h88M56 64h60" stroke={C.corail} strokeWidth="9" strokeLinecap="round" />
      <path d="M10 66l90 52 90-52v88H10z" fill={C.safran} />
      <path
        d="M12 152l66-46M188 152l-66-46"
        fill="none"
        stroke={C.brique}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** La façade d'une entreprise : ses initiales sous un auvent. Le nom est écrit à côté. */
export function Facade({
  initiales,
  ton = "brique",
}: {
  initiales: string;
  ton?: "brique" | "vert" | "neutre" | "fonce";
}) {
  return (
    <span className="sb-facade" data-ton={ton} aria-hidden="true">
      {initiales}
    </span>
  );
}

/** Les dessins des bandeaux et des états vides (maquettes B) : une boîte aux lettres. */
export function BoiteAuxLettres({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 160 140" className={className} aria-hidden focusable={false}>
      <path d="M68 86h20v50H68z" fill={C.briqueFonce} />
      <path d="M20 90V58a36 36 0 0 1 36-36h58a28 28 0 0 1 28 28v40z" fill={C.brique} />
      <path d="M20 90V58a36 36 0 0 1 72 0v32z" fill={C.mocha} />
      <path d="M38 56h36v10H38z" fill={C.clair} />
      <path d="M118 8h24v18h-16v28h-8z" fill={C.safran} />
    </svg>
  );
}

/** Deux bulles de conversation. */
export function Bulles({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 180 140" className={className} aria-hidden focusable={false}>
      <path d="M8 12h96v62H44L22 94V74H8z" fill={C.brique} />
      <path d="M64 44h108v70h-18v22l-24-22H64z" fill={C.safran} />
      <path d="M84 66h68M84 88h44" stroke={C.mocha} strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

/** Un téléphone qui sonne. */
export function Telephone({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 180 150" className={className} aria-hidden focusable={false}>
      <rect x="58" y="6" width="64" height="138" rx="12" fill={C.brique} />
      <rect x="66" y="20" width="48" height="104" rx="4" fill={C.clair} />
      <circle cx="90" cy="56" r="13" fill={C.mocha} />
      <path d="M68 100c0-18 10-24 22-24s22 6 22 24z" fill={C.mocha} />
      <path
        d="M40 46c-10 16-10 40 0 56M20 32c-18 26-18 60 0 86M140 46c10 16 10 40 0 56M160 32c18 26 18 60 0 86"
        fill="none"
        stroke={C.safran}
        strokeWidth="8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Une loupe sur une vitrine. */
export function Loupe({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 160 160" className={className} aria-hidden focusable={false}>
      <path d="M100 100l44 44" stroke={C.briqueFonce} strokeWidth="18" strokeLinecap="round" />
      <circle cx="68" cy="68" r="52" fill={C.clair} stroke={C.brique} strokeWidth="14" />
      <path d="M42 62h52v34H42z" fill={C.mocha} />
      <path d="M38 46h60l4 18H34z" fill={C.safran} />
      <path d="M60 72h18v24H60z" fill={C.jaune} />
    </svg>
  );
}

/** La cible de « Versé ». */
export function Cible({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden focusable={false}>
      <circle cx="60" cy="60" r="56" fill="none" stroke={C.safran} strokeWidth="8" />
      <circle cx="60" cy="60" r="36" fill="none" stroke={C.vertClair} strokeWidth="10" />
      <circle cx="60" cy="60" r="14" fill={C.safran} />
    </svg>
  );
}

/** Une porte et sa clé (accès). */
export function Porte({ className = "w-28 shrink-0" }: Props) {
  return (
    <svg {...cadre("0 0 120 120", className)}>
      <circle cx="18" cy="34" r="9" fill={C.corail} />
      <path d="M32 108V36c0-30 46-30 46 0v72z" fill={C.safran} />
      <path d="M40 108V38c0-22 30-22 30 0v70z" fill={C.briqueFonce} />
      <circle cx="62" cy="72" r="4" fill={C.jaune} />
      <circle cx="98" cy="54" r="10" fill="none" stroke={C.jaune} strokeWidth="6" />
      <path d="M98 64v34h10M98 84h8" fill="none" stroke={C.jaune} strokeWidth="6" />
      <path d="M12 108h90" stroke={C.clair} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** Un cadenas (page pas encore ouverte). */
export function Cadenas({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg {...cadre("0 0 100 120", className)}>
      <path d="M28 54V34c0-30 44-30 44 0v20" fill="none" stroke={C.safran} strokeWidth="12" />
      <rect x="10" y="52" width="80" height="62" rx="12" fill={C.safran} />
      <circle cx="50" cy="76" r="9" fill={C.mocha} />
      <path d="M46 80h8v18h-8z" fill={C.mocha} />
    </svg>
  );
}

/** Un bouclier coché (réponse reçue, signature). */
export function Bouclier({ className = "w-28 shrink-0" }: Props) {
  return (
    <svg {...cadre("0 0 140 120", className)}>
      <path d="M10 46l10-8M22 80l-12 6M28 24l4 10" stroke={C.corail} strokeWidth="6" />
      <path d="M84 8l44 16v36c0 30-22 46-44 54-22-8-44-24-44-54V24z" fill={C.safran} />
      <path d="M64 60l15 15 28-30" fill="none" stroke={C.mocha} strokeWidth="11" />
    </svg>
  );
}

/** Une boîte (souci technique). */
export function Boite({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg {...cadre("0 0 120 100", className)}>
      <path d="M60 8l52 22-52 22L8 30z" fill={C.jaune} />
      <path d="M8 30l52 22v42L8 72z" fill={C.safran} />
      <path d="M112 30L60 52v42l52-22z" fill={C.brique} />
    </svg>
  );
}

/** Un combiné (option d'appel). */
export function Combine({ className = "w-24 shrink-0" }: Props) {
  return (
    <svg {...cadre("0 0 110 110", className)}>
      <path
        d="M24 10c6-4 12-2 15 4l8 17c2 5 1 9-3 12l-7 5c5 12 14 21 26 26l5-7c3-4 7-5 12-3l17 8c6 3 8 9 4 15l-6 9c-4 6-11 8-19 6C40 92 18 70 10 35c-2-8 0-15 6-19z"
        fill={C.safran}
      />
      <path
        d="M62 14c18 2 32 16 34 34M62 30c10 1 17 8 18 18"
        fill="none"
        stroke={C.corail}
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
