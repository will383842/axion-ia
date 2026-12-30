/** Une année de challenges sur douze colonnes. Composant SERVEUR, aucune donnée d'apporteur. */
import Link from "next/link";

import { Carte } from "@/components/admin/ui/console";

import { periodeCourte } from "./mots";

export type EtatBarre = "en_ligne" | "a_venir" | "suspendu" | "programme" | "brouillon" | "termine";

export interface BarreCalendrier {
  id: string;
  titre: string;
  debutLe: string;
  finLe: string;
  etat: EtatBarre;
}

const INITIALES = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;
const STYLES: Record<EtatBarre, { mot: string; classe: string }> = {
  en_ligne: { mot: "En ligne", classe: "bg-[color:var(--cd-vert)]" },
  a_venir: {
    mot: "À venir",
    classe: "border-2 border-[color:var(--cd-vert)] bg-white",
  },
  suspendu: { mot: "Suspendu", classe: "bg-[color:var(--cd-brique)]" },
  programme: { mot: "Programmé", classe: "bg-[color:var(--cd-ambre)]" },
  brouillon: {
    mot: "Brouillon",
    classe: "border-2 border-dashed border-[color:var(--cd-controle)] bg-white",
  },
  termine: { mot: "Terminé", classe: "bg-[color:var(--cd-controle)]" },
};

const instant = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Les challenges qui touchent l'année, du plus tôt au plus tard. */
export function barresDe(barres: readonly BarreCalendrier[], annee: number): BarreCalendrier[] {
  return barres
    .filter((b) => b.debutLe <= `${annee}-12-31` && b.finLe >= `${annee}-01-01`)
    .sort((a, b) => a.debutLe.localeCompare(b.debutLe) || a.finLe.localeCompare(b.finLe));
}

export function CalendrierDessin({
  barres,
  annee,
  base,
  adresse,
}: {
  barres: readonly BarreCalendrier[];
  annee: number;
  /** Adresse des challenges (fiches). */
  base: string;
  /** Adresse du calendrier (changement d'année). */
  adresse: string;
}): React.ReactElement {
  const debut = instant(`${annee}-01-01`);
  const total = instant(`${annee + 1}-01-01`) - debut;
  const part = (t: number) => Math.min(1, Math.max(0, (t - debut) / total));
  const lignes = barresDe(barres, annee);
  return (
    <Carte aria-label={`Calendrier ${annee}`} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`${adresse}?annee=${annee - 1}`}
          className="admin-button-secondary min-h-[44px]"
        >
          ← {annee - 1}
        </Link>
        <h2>{annee}</h2>
        <Link
          href={`${adresse}?annee=${annee + 1}`}
          className="admin-button-secondary min-h-[44px]"
        >
          {annee + 1} →
        </Link>
      </div>
      <div aria-hidden="true" className="grid grid-cols-12 text-center text-[14px] font-bold">
        {INITIALES.map((m, i) => (
          <span key={i} className="border-b border-[color:var(--cd-trait)] pb-1">
            {m}
          </span>
        ))}
      </div>
      {lignes.length === 0 ? <p>Aucun challenge cette année-là.</p> : null}
      <ul className="flex flex-col gap-3">
        {lignes.map((b) => {
          const gauche = part(instant(b.debutLe));
          const droite = part(instant(b.finLe) + 86_400_000);
          return (
            <li key={b.id}>
              <Link href={`${base}/${b.id}`} className="block min-h-[44px]">
                <span className="block text-[15px] font-semibold [overflow-wrap:anywhere]">
                  {b.titre}
                  <span className="sr-only">
                    , {STYLES[b.etat].mot}, {periodeCourte(b.debutLe, b.finLe)}
                  </span>
                </span>
                <span aria-hidden="true" className="relative block h-[22px]">
                  <span
                    className={`absolute inset-y-0 min-w-[8px] rounded-[6px] ${STYLES[b.etat].classe}`}
                    style={{ left: `${gauche * 100}%`, width: `${(droite - gauche) * 100}%` }}
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <ul aria-label="Légende" className="flex flex-wrap gap-4 text-[15px]">
        {Object.values(STYLES).map((s) => (
          <li key={s.mot} className="flex items-center gap-2">
            <span aria-hidden="true" className={`h-4 w-4 rounded-[4px] ${s.classe}`} />
            {s.mot}
          </li>
        ))}
      </ul>
    </Carte>
  );
}
