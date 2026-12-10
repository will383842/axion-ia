/**
 * Console V10, fiche apporteur : la courbe des commissions versées sur douze mois.
 *
 * Composant SERVEUR, zéro JavaScript : une aire en SVG, un point focalisable par mois (info-bulle
 * du navigateur par `<title>`), et le tableau équivalent dans un <details>. Aucun pourcentage,
 * aucune ligne d'objectif, aucune comparaison. Les couleurs sont des jetons de la console.
 *
 * `AdminCourbe` n'est pas réemployée ici : son texte alternatif écrit une variation en pourcentage,
 * ce que la règle du lot interdit, et elle trace une ligne, pas une aire.
 */
import { euros } from "@/features/apporteurs-reseau/regles";

export interface MoisCourbe {
  /** « 2026-12 », mois de Paris. */
  cle: string;
  /** « déc. » */
  libelle: string;
  /** Commissions versées ce mois-là, en centimes ; `null` = avant l'arrivée de la personne. */
  cents: number | null;
}

interface CommissionLue {
  statut: string;
  montantCents: number | null;
  verseeAt: Date | null;
}

const cleMois = (d: Date): string =>
  d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" });

/** Les douze derniers mois (le dernier est le mois courant), commissions versées sommées par mois. */
export function douzeDerniersMois(
  commissions: ReadonlyArray<CommissionLue>,
  arriveeAt: Date | null,
  maintenant: Date,
): MoisCourbe[] {
  const [a, m] = cleMois(maintenant).split("-").map(Number) as [number, number];
  const arrivee = arriveeAt ? cleMois(arriveeAt) : null;
  const somme = new Map<string, number>();
  for (const c of commissions) {
    if (c.statut !== "versee" || !c.verseeAt || c.montantCents === null) continue;
    const k = cleMois(c.verseeAt);
    somme.set(k, (somme.get(k) ?? 0) + c.montantCents);
  }
  const mois: MoisCourbe[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(a, m - 1 - i, 15));
    const cle = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    mois.push({
      cle,
      libelle: d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }),
      cents: arrivee !== null && cle < arrivee ? null : (somme.get(cle) ?? 0),
    });
  }
  return mois;
}

const L = 600;
const H = 180;
const HAUT = 16;
const BAS = 8;

export function CourbeDouzeMois({
  titre,
  mois,
}: {
  titre: string;
  mois: ReadonlyArray<MoisCourbe>;
}): React.ReactElement {
  const valeurs = mois.map((m) => m.cents);
  const max = Math.max(0, ...valeurs.map((v) => v ?? 0));
  if (max === 0) {
    return (
      <p
        role="status"
        className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]"
      >
        Aucune commission versée sur ces douze mois.
      </p>
    );
  }
  const x = (i: number): number => 8 + (i / (mois.length - 1)) * (L - 16);
  const y = (v: number): number => H - BAS - (v / max) * (H - BAS - HAUT);
  const pts = mois.flatMap((m, i) =>
    m.cents === null ? [] : [{ i, m, cx: x(i), cy: y(m.cents) }],
  );
  const ligne = pts
    .map((p, k) => `${k === 0 ? "M" : "L"}${p.cx.toFixed(1)},${p.cy.toFixed(1)}`)
    .join(" ");
  const premier = pts[0];
  const dernier = pts[pts.length - 1];
  const aire =
    premier && dernier
      ? `${ligne} L${dernier.cx.toFixed(1)},${H - BAS} L${premier.cx.toFixed(1)},${H - BAS} Z`
      : "";
  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <svg
        viewBox={`0 0 ${L} ${H}`}
        role="img"
        aria-label={`${titre}, ${mois.length} mois`}
        className="block h-auto w-full max-w-[720px]"
      >
        <defs>
          <linearGradient id="courbe-fiche-aire" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-admin-accent)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--color-admin-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1="8"
          x2={L - 8}
          y1={H - BAS}
          y2={H - BAS}
          stroke="var(--color-admin-border-strong)"
          strokeWidth="1"
        />
        <path d={aire} fill="url(#courbe-fiche-aire)" />
        <path
          d={ligne}
          fill="none"
          stroke="var(--color-admin-accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pts.map((p) => (
          <circle
            key={p.m.cle}
            cx={p.cx}
            cy={p.cy}
            r="5"
            tabIndex={0}
            fill="var(--color-admin-paper)"
            stroke="var(--color-admin-accent)"
            strokeWidth="2.5"
          >
            <title>{`${p.m.libelle} : ${euros(p.m.cents ?? 0)} HT`}</title>
          </circle>
        ))}
      </svg>
      <ol
        aria-hidden="true"
        className="flex justify-between text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]"
      >
        {mois.map((m, i) => (
          <li key={m.cle} className={i % 3 === 2 || i === 0 ? "" : "hidden md:list-item"}>
            {m.libelle}
          </li>
        ))}
      </ol>
      <details>
        <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-[length:var(--text-admin-md)] font-medium underline">
          Voir les chiffres en tableau
        </summary>
        <table className="mt-2 w-full text-left text-[length:var(--text-admin-md)]">
          <caption className="sr-only">{titre}</caption>
          <thead>
            <tr className="text-[color:var(--color-admin-fg-muted)]">
              <th scope="col" className="py-2 pr-3">
                Mois
              </th>
              <th scope="col" className="py-2">
                Commissions versées
              </th>
            </tr>
          </thead>
          <tbody>
            {mois.map((m) => (
              <tr key={m.cle} className="border-t border-[color:var(--color-admin-border)]">
                <th scope="row" className="py-2 pr-3 font-normal">
                  {m.libelle}
                </th>
                <td className="py-2">{m.cents === null ? "—" : `${euros(m.cents)} HT`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
