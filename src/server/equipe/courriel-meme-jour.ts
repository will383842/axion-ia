import "server-only";

/**
 * Un seul e-mail par jour à une même personne pour sa page : « photo à refaire » (#3) et « précisions » (#4)
 * ne partent jamais le même jour (B6b). Le second est différé au lendemain 9 h, heure de Paris.
 */
import { prisma } from "@/lib/prisma";

const FORMAT_PARIS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function champsParis(instant: Date): Record<string, number> {
  const p: Record<string, number> = {};
  for (const part of FORMAT_PARIS.formatToParts(instant)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return p;
}

/** Décalage de Paris par rapport à UTC à cet instant (ms). */
function decalageParis(instant: Date): number {
  const p = champsParis(instant);
  const enUtc = Date.UTC(
    p["year"]!,
    p["month"]! - 1,
    p["day"]!,
    p["hour"]!,
    p["minute"]!,
    p["second"]!,
  );
  return enUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Minuit (heure de Paris) du jour de `maintenant` + `jours`, à `heure` h. */
function instantParis(maintenant: Date, jours: number, heure: number): Date {
  const p = champsParis(maintenant);
  const naif = Date.UTC(p["year"]!, p["month"]! - 1, p["day"]! + jours, heure, 0, 0);
  // Deux passes : le décalage se lit à l'instant visé (changement d'heure).
  let instant = new Date(naif - decalageParis(new Date(naif)));
  instant = new Date(naif - decalageParis(instant));
  return instant;
}

export function debutDuJourParis(maintenant: Date = new Date()): Date {
  return instantParis(maintenant, 0, 0);
}

/** Délai (ms, toujours > 0) jusqu'au lendemain 9 h, heure de Paris. */
export function delaiJusquaDemain9h(maintenant: Date = new Date()): number {
  return Math.max(1, instantParis(maintenant, 1, 9).getTime() - maintenant.getTime());
}

/** « AAAAMMJJ » du jour de Paris : fait partie de la clé d'idempotence du #4. */
export function jourParisCompact(maintenant: Date = new Date()): string {
  const p = champsParis(maintenant);
  const d = (n: number, l: number) => String(n).padStart(l, "0");
  return `${d(p["year"]!, 4)}${d(p["month"]!, 2)}${d(p["day"]!, 2)}`;
}

/** Un e-mail de ce gabarit a-t-il été enfilé aujourd'hui (heure de Paris) pour cet apporteur ? */
export async function emailDejaEnfileAujourdhui(
  apporteurId: string,
  gabarit: "apporteur-photo-a-refaire" | "apporteur-page-precisions",
  maintenant: Date = new Date(),
): Promise<boolean> {
  const ligne = await prisma.emailLog.findFirst({
    where: {
      template: gabarit,
      entityType: "ApporteurReseau",
      entityId: apporteurId,
      createdAt: { gte: debutDuJourParis(maintenant) },
    },
    select: { id: true },
  });
  return ligne !== null;
}
