/**
 * Héros « Profil », trois dessins : le carnet d'adresses (la personne au milieu de ses entreprises), la table (elle
 * réunit des dirigeants) et le chemin (elle va d'une entreprise à l'autre). Autant d'éléments que de mots sur la
 * page (de 3 à 6), toujours des entreprises à plusieurs étages : bureaux, sites, équipes.
 */
import { Immeuble, Personne, f, t } from "./Formes";
import { Legende } from "./Legende";
import type { DonneesDessin } from "./types";

export const borner = (n: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, n));

function Carnet({ n }: { n: number }) {
  const places = Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: 240 + Math.cos(angle) * 170, y: 220 + Math.sin(angle) * 150 };
  });
  return (
    <>
      {places.map((p, i) => (
        <line
          key={i}
          className={t("terracotta")}
          x1="240"
          y1="220"
          x2={p.x}
          y2={p.y}
          strokeWidth="4"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
      ))}
      <circle className={f("peche")} cx="240" cy="220" r="82" />
      <rect className={f("paper")} x="190" y="232" width="100" height="44" rx="10" />
      <path className={t("mocha")} d="M240 236v36" strokeWidth="3" />
      <Personne x={240} y={188} taille={1.7} />
      {places.map((p, i) => (
        <g key={i}>
          <circle className={f(i % 2 ? "sable" : "ivoire")} cx={p.x} cy={p.y} r="54" />
          <Immeuble x={p.x - 30} y={p.y + 30} largeur={60} etages={i % 2 ? 2 : 3} />
        </g>
      ))}
    </>
  );
}

/** La salle de réunion : un dirigeant et son dossier par mot de la page, la ville derrière la baie vitrée. */
function Table({ n }: { n: number }) {
  const pas = 400 / n;
  return (
    <>
      <rect className={f("peche")} x="24" y="24" width="432" height="212" rx="18" />
      {[0, 1, 2].map((i) => (
        <Immeuble key={i} x={48 + i * 136} y={236} largeur={112} etages={[5, 7, 4][i]!} />
      ))}
      <path className={t("ivoire")} d="M172 24v212M308 24v212" strokeWidth="8" />
      {Array.from({ length: n }, (_, i) => (
        <Personne
          key={i}
          x={40 + pas * (i + 0.5)}
          y={246}
          taille={1.35}
          corps={i % 2 ? "mocha" : "brique"}
        />
      ))}
      <rect className={f("sable-fonce")} x="24" y="296" width="432" height="86" rx="22" />
      {Array.from({ length: n }, (_, i) => (
        <g key={i}>
          <rect
            className={f("paper")}
            x={40 + pas * (i + 0.5) - 21}
            y="310"
            width="42"
            height="30"
            rx="4"
          />
          <rect
            className={f("terracotta")}
            x={40 + pas * (i + 0.5) - 13}
            y="319"
            width="26"
            height="5"
            rx="2"
          />
        </g>
      ))}
      <Personne x={240} y={372} taille={1.6} />
    </>
  );
}

/** Le chemin : une entreprise par mot de la page, de part et d'autre de la route. */
function Chemin({ n }: { n: number }) {
  const pas = 330 / (n - 1);
  const etapes = Array.from({ length: n }, (_, i) => ({
    x: i % 2 ? 340 : 140,
    y: 396 - i * pas,
  }));
  const route = etapes
    .slice(1)
    .map((p, i) => {
      const milieu = (etapes[i]!.y + p.y) / 2;
      return `C240 ${etapes[i]!.y} 240 ${milieu} 240 ${milieu}S240 ${p.y} ${p.x} ${p.y}`;
    })
    .join("");
  const depart = `M${etapes[0]!.x} ${etapes[0]!.y}${route}`;
  return (
    <>
      <path className={t("sable-fonce")} d={depart} strokeWidth="26" strokeLinecap="round" />
      <path
        className={t("paper")}
        d={depart}
        strokeWidth="4"
        strokeDasharray="10 14"
        strokeLinecap="round"
      />
      {etapes.map((p, i) => (
        <g key={i}>
          <circle className={f("terracotta")} cx={p.x} cy={p.y} r="13" />
          <circle className={f("paper")} cx={p.x} cy={p.y} r="5" />
          <Immeuble
            x={i % 2 ? p.x + 26 : p.x - 110}
            y={p.y + 16}
            largeur={84}
            etages={n > 4 ? 2 : 3}
            mur={i % 2 ? "peche" : "ivoire"}
          />
        </g>
      ))}
      <Personne x={240} y={352} taille={1.7} />
    </>
  );
}

const DESSINS = { carnet: Carnet, table: Table, chemin: Chemin } as const;

export function HeroProfil({ mots, nom }: DonneesDessin & { nom: string }) {
  const retenu = nom in DESSINS ? (nom as keyof typeof DESSINS) : "carnet";
  const Dessin = DESSINS[retenu];
  return (
    <div className="aa-vis aa-vis--carnet" data-dessin={retenu}>
      <svg viewBox="0 0 480 440" aria-hidden="true" focusable="false">
        <Dessin n={borner(mots.length, 3, 6)} />
      </svg>
      <Legende mots={mots} />
    </div>
  );
}
