/**
 * Les scènes dessinées des situations types, sans prénom ni visage. L'ordre compte : la première montre toujours
 * une entreprise structurée (siège et atelier), jamais un commerce de quartier (plan 13, F.10 et F.11).
 */
import { Camion, Immeuble, Personne, f, t } from "./Formes";
import { SCENES, type NomScene } from "./types";

/** Sans dessin nommé dans le contenu, on tourne sur les quatre scènes d'entreprise. */
export const sceneDeRang = (i: number): NomScene => SCENES[i % 4]!;

function Coche({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className={f("terracotta")} r="22" />
      <path className="aa-t-s-paper" d="M-9 0l6 7 12-13" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

function Lignes({ x, y, largeurs }: { x: number; y: number; largeurs: ReadonlyArray<number> }) {
  return (
    <>
      {largeurs.map((l, i) => (
        <rect key={i} className={f("mocha")} x={x} y={y + i * 20} width={l} height="8" rx="4" />
      ))}
    </>
  );
}

function Contenu({ nom }: { nom: NomScene }) {
  switch (nom) {
    case "siege":
      return (
        <>
          <Immeuble x={24} y={176} largeur={110} etages={5} />
          <Immeuble x={146} y={176} largeur={80} etages={3} mur="sable" />
          <Personne x={262} y={134} />
          <Personne x={300} y={134} corps="mocha" />
        </>
      );
    case "reunion":
      return (
        <>
          <rect className={f("paper")} x="40" y="20" width="240" height="80" rx="10" />
          <path
            className={t("terracotta")}
            d="M62 80l40-22 34 10 60-32"
            fill="none"
            strokeWidth="6"
          />
          {[62, 132, 202, 262].map((x, i) => (
            <Personne key={x} x={x} y={118} corps={i % 2 ? "mocha" : "terracotta"} />
          ))}
          <rect className={f("mocha")} x="30" y="148" width="270" height="18" rx="9" />
        </>
      );
    case "atelier":
      return (
        <>
          <path className={f("brique")} d="M20 70l60-34v34l60-34v34l60-34v34h100v106H20z" />
          <rect className={f("mocha")} x="50" y="120" width="70" height="56" rx="6" />
          <rect className={f("safran")} x="62" y="132" width="46" height="16" rx="3" />
          <Personne x={170} y={128} corps="mocha" />
          <Personne x={232} y={128} corps="paper" />
        </>
      );
    case "quai":
      return (
        <>
          <rect className={f("brique")} x="20" y="36" width="170" height="140" rx="8" />
          <rect className={f("mocha")} x="48" y="88" width="60" height="88" rx="4" />
          <Camion x={160} y={118} />
          <Personne x={130} y={132} corps="paper" />
        </>
      );
    case "conversation":
      return (
        <>
          <path
            className={f("paper")}
            d="M36 18h112a12 12 0 0 1 12 12v32a12 12 0 0 1-12 12H92L74 92V74H36a12 12 0 0 1-12-12V30a12 12 0 0 1 12-12z"
          />
          <Lignes x={42} y={34} largeurs={[92, 60]} />
          <path
            className={f("safran")}
            d="M196 34h84a12 12 0 0 1 12 12v24a12 12 0 0 1-12 12h-26l-14 16V82h-44a12 12 0 0 1-12-12V46a12 12 0 0 1 12-12z"
          />
          <Lignes x={202} y={54} largeurs={[64]} />
          <Personne x={82} y={122} taille={1.35} />
          <Personne x={238} y={122} taille={1.35} corps="mocha" />
        </>
      );
    case "telephone":
      return (
        <>
          <rect className={f("mocha")} x="40" y="20" width="86" height="150" rx="16" />
          <rect className={f("paper")} x="50" y="36" width="66" height="112" rx="6" />
          <Personne x={83} y={82} />
          <path
            className={t("terracotta")}
            d="M146 66q18 26 0 52M166 50q30 42 0 84"
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <Personne x={250} y={122} taille={1.35} corps="mocha" />
        </>
      );
    case "accord":
      return (
        <>
          <Immeuble x={24} y={176} largeur={96} etages={5} mur="sable" />
          <path
            className={f("paper")}
            d="M154 16h118a12 12 0 0 1 12 12v44a12 12 0 0 1-12 12h-50l-16 18V84h-52a12 12 0 0 1-12-12V28a12 12 0 0 1 12-12z"
          />
          <Coche x={213} y={50} />
          <Personne x={196} y={122} taille={1.35} corps="mocha" />
        </>
      );
    case "fiche":
      return (
        <>
          <rect className={f("paper")} x="72" y="14" width="150" height="160" rx="12" />
          <rect className={f("terracotta")} x="118" y="6" width="58" height="20" rx="8" />
          {[48, 78, 108].map((y) => (
            <g key={y}>
              <rect className={f("safran")} x="90" y={y} width="16" height="16" rx="4" />
              <rect
                className={f("mocha")}
                x="116"
                y={y + 4}
                width={y === 78 ? 60 : 84}
                height="8"
                rx="4"
              />
            </g>
          ))}
          <Coche x={214} y={146} />
        </>
      );
    case "ecran":
      return (
        <>
          <rect className={f("mocha")} x="60" y="20" width="200" height="124" rx="12" />
          <rect className={f("paper")} x="72" y="32" width="176" height="100" rx="5" />
          <rect className={f("terracotta")} x="84" y="44" width="70" height="76" rx="6" />
          <Lignes x={166} y={48} largeurs={[68, 52]} />
          <rect className={f("safran")} x="166" y="98" width="56" height="20" rx="10" />
          <path className={f("mocha")} d="M36 152h248l-12 22H48z" />
        </>
      );
    case "relais":
      return (
        <>
          <Personne x={62} y={122} taille={1.35} />
          <path className={f("safran")} d="M104 92h26l8 8h38v48h-72z" />
          <path
            className={t("mocha")}
            d="M118 66q22-20 58-6M164 46l14 14-16 12"
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <Personne x={222} y={122} taille={1.35} corps="mocha" />
          <Personne x={274} y={122} taille={1.35} corps="paper" />
        </>
      );
    case "contrat":
      return (
        <>
          <Personne x={52} y={122} taille={1.35} />
          <rect className={f("paper")} x="98" y="14" width="124" height="160" rx="10" />
          <Lignes x={114} y={34} largeurs={[92, 80, 92, 60]} />
          <path
            className={t("terracotta")}
            d="M116 144q12-24 20-4t18-6 26 4"
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <Personne x={268} y={122} taille={1.35} corps="mocha" />
        </>
      );
    case "message":
      return (
        <>
          <rect className={f("paper")} x="56" y="34" width="190" height="128" rx="12" />
          <path
            className={t("mocha")}
            d="M64 44l87 66 87-66"
            fill="none"
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <Coche x={242} y={146} />
        </>
      );
    case "agenda":
      return (
        <>
          <rect className={f("paper")} x="70" y="26" width="180" height="146" rx="12" />
          <path
            className={f("terracotta")}
            d="M82 26h156a12 12 0 0 1 12 12v22H70V38a12 12 0 0 1 12-12z"
          />
          <path
            className={t("mocha")}
            d="M112 14v24M208 14v24"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {Array.from({ length: 12 }, (_, i) => (
            <rect
              key={i}
              className={f(i === 6 ? "safran" : "sable-fonce")}
              x={86 + (i % 4) * 39}
              y={74 + Math.floor(i / 4) * 32}
              width="30"
              height="22"
              rx="5"
            />
          ))}
        </>
      );
    case "route":
      return (
        <>
          <Immeuble x={16} y={150} largeur={66} etages={4} />
          <Immeuble x={240} y={150} largeur={66} etages={5} mur="sable" />
          <path className={f("terracotta")} d="M100 124l12-4 16-24h54l22 24 14 6v22H100z" />
          <path className={f("paper")} d="M126 118l10-14h18v14zM160 104h18l13 14h-31z" />
          <circle className={f("mocha")} cx="126" cy="150" r="14" />
          <circle className={f("mocha")} cx="192" cy="150" r="14" />
          <path
            className={t("mocha")}
            d="M20 169h36M92 169h36M164 169h36M236 169h36"
            strokeWidth="4"
          />
        </>
      );
    case "table":
      return (
        <>
          <Personne x={90} y={64} corps="mocha" />
          <Personne x={160} y={52} />
          <Personne x={230} y={64} corps="mocha" />
          <ellipse className={f("brique")} cx="160" cy="124" rx="124" ry="28" />
          <rect className={f("brique")} x="148" y="140" width="24" height="38" />
          <rect className={f("paper")} x="96" y="112" width="34" height="18" rx="3" />
          <rect className={f("safran")} x="146" y="106" width="34" height="18" rx="3" />
          <rect className={f("paper")} x="196" y="112" width="34" height="18" rx="3" />
        </>
      );
  }
}

export function Scene({ rang, dessin }: { rang: number; dessin?: NomScene | undefined }) {
  const nom = dessin ?? sceneDeRang(rang);
  return (
    <svg className="aa-scene-d" viewBox="0 0 320 190" data-scene={nom} aria-hidden="true">
      <Contenu nom={nom} />
      <path className={t("mocha")} d="M6 180h308" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
