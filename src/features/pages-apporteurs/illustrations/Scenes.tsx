/**
 * Les scènes dessinées des situations types, sans prénom ni visage. L'ordre compte : la première montre toujours
 * une entreprise structurée (siège et atelier), jamais un commerce de quartier (plan 13, F.10 et F.11).
 */
import { Camion, Immeuble, Personne, f, t } from "./Formes";

export const SCENES = ["siege", "reunion", "atelier", "quai"] as const;
export type NomScene = (typeof SCENES)[number];

export const sceneDeRang = (i: number): NomScene => SCENES[i % SCENES.length]!;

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
  }
}

export function Scene({ rang }: { rang: number }) {
  const nom = sceneDeRang(rang);
  return (
    <svg className="aa-scene-d" viewBox="0 0 320 190" data-scene={nom} aria-hidden="true">
      <Contenu nom={nom} />
      <path className={t("mocha")} d="M6 180h308" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
