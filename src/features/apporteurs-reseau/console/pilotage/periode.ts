/**
 * La période commune du pilotage (module pur), à l'heure de Paris : semaine (du lundi), mois, année ou dates
 * libres. `fin` est exclue. Les jours sont des chaînes « AAAA-MM-JJ ».
 */
import { minuitParisEnUtc } from "@/features/console-contenus/dates-paris";

export const TYPES_PERIODE = ["semaine", "mois", "annee", "libre"] as const;
export type TypePeriode = (typeof TYPES_PERIODE)[number];

export interface Periode {
  type: TypePeriode;
  /** Premier et dernier jour, inclus. */
  du: string;
  au: string;
  debut: Date;
  /** Instant exclu : 00:00 à Paris le lendemain de `au`. */
  fin: Date;
  /** Dates libres illisibles ou à l'envers : le mois courant est montré à la place. */
  refusee: boolean;
}

const jourDe = (d: Date): string => d.toISOString().slice(0, 10);

/** Jour calendaire (UTC) : sert seulement à compter des jours, jamais à dater un instant. */
function jour(a: number, m: number, j: number): string {
  return jourDe(new Date(Date.UTC(a, m - 1, j)));
}

function jourValide(v: string | undefined): v is string {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && jourDe(d) === v && v >= "2020-01-01" && v <= "2100-12-31";
}

export function lirePeriodePilotage(
  p: { periode?: string | undefined; du?: string | undefined; au?: string | undefined },
  maintenant: Date,
): Periode {
  const aujourdhui = new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(maintenant);
  const [a, m, j] = aujourdhui.split("-").map(Number) as [number, number, number];
  const demande = TYPES_PERIODE.find((t) => t === p.periode) ?? "mois";
  const libreValide = jourValide(p.du) && jourValide(p.au) && p.du <= p.au;
  const refusee = demande === "libre" && !libreValide;
  const type: TypePeriode = refusee ? "mois" : demande;

  let du: string;
  let au: string;
  if (type === "libre") {
    du = p.du as string;
    au = p.au as string;
  } else if (type === "semaine") {
    const rang = (new Date(Date.UTC(a, m - 1, j)).getUTCDay() + 6) % 7; // lundi = 0
    du = jour(a, m, j - rang);
    au = jour(a, m, j - rang + 6);
  } else if (type === "annee") {
    du = jour(a, 1, 1);
    au = jour(a, 12, 31);
  } else {
    du = jour(a, m, 1);
    au = jour(a, m + 1, 0);
  }
  const [fa, fm, fj] = au.split("-").map(Number) as [number, number, number];
  return {
    type,
    du,
    au,
    debut: minuitParisEnUtc(du),
    fin: minuitParisEnUtc(jour(fa, fm, fj + 1)),
    refusee,
  };
}

export const dansLaPeriode = (d: Date | null, p: Pick<Periode, "debut" | "fin">): boolean =>
  d !== null && d >= p.debut && d < p.fin;
