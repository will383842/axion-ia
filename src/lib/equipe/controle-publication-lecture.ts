// PUB-3 : la ligne « Contrôle de la page publique » de la fiche en console (dernière ligne de `team_page_controles`).
import { pointsEnEchec } from "./controle-publication";
import { prisma } from "@/lib/prisma";

function p2(n: number): string {
  return String(n).padStart(2, "0");
}
function quand(d: Date): string {
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)} à ${p2(d.getUTCHours())}h${p2(d.getUTCMinutes())}`;
}

export interface LigneLue {
  resultat: string;
  controleLe: Date;
  statutHttp: number | null;
  robotsOk: boolean;
  canoniqueOk: boolean;
  planDuSiteOk: boolean;
  attenduIndexable: boolean;
}

export function phraseControle(l: LigneLue | null): string {
  if (!l) return "Contrôle de la page publique : pas encore fait.";
  if (l.resultat === "ok")
    return `Contrôle de la page publique : réussi le ${quand(l.controleLe)}.`;
  const points = pointsEnEchec(l);
  return `Contrôle de la page publique : en échec le ${quand(l.controleLe)} (${
    points.length > 0 ? points.join(" ; ") : "la photo de la page n'est pas servie normalement"
  }).`;
}

export async function lireControle(memberId: string): Promise<string> {
  try {
    const l = await prisma.teamPageControle.findFirst({
      where: { memberId, resultat: { not: "indisponible" } },
      orderBy: { controleLe: "desc" },
    });
    return phraseControle(l);
  } catch {
    // Table absente (P2021) ou base indisponible : on ne bloque pas la fiche.
    return phraseControle(null);
  }
}
