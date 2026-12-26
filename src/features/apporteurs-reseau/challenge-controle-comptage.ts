/**
 * Challenges d'apporteurs — le contrôle avant validation d'une prime (CH-38).
 *
 * Il ne fait que REFUSER ou RETENIR, et seulement pour les conditions que porte le règlement du
 * challenge : une règle publiée n'est jamais durcie. Une lecture en échec lève (le clic refuse).
 */
import { natureAdresse, domaineDe } from "@/lib/email/nature-adresse";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import type { PreuveJournee } from "./challenge-constat";
import {
  reglementAttendLeRapport,
  reglementExclutLAutoAchat,
  validableAPartirDe,
} from "./challenge-regles";

export type CodeControle = "rapport_non_date" | "attente_rapport" | "lien_client";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/** Minuscules, sans accents ni ponctuation. */
const simple = (v: string | null | undefined): string =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Même domaine d'e-mail professionnel (les messageries grand public ne prouvent rien). */
export function memeDomainePro(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b || natureAdresse(a) !== "pro") return false;
  return domaineDe(a) !== "" && domaineDe(a) === domaineDe(b);
}

/** La rue et le code postal du client se retrouvent tous deux dans l'adresse de l'apporteur. */
export function memeAdresse(
  apporteur: string | null | undefined,
  client: {
    adresseRue?: string | null;
    adresseCodePostal?: string | null;
    adresse?: string | null;
  },
): boolean {
  const a = ` ${simple(apporteur)} `;
  const rue = simple(client.adresseRue);
  const cp = simple(client.adresseCodePostal);
  if (rue && cp) return a.includes(` ${rue} `) && a.includes(` ${cp} `);
  const entiere = simple(client.adresse);
  return entiere !== "" && a.trim() === entiere;
}

/**
 * `null` : rien ne s'oppose à la validation. `aujourdhui` est un jour de Paris « AAAA-MM-JJ ».
 */
export async function controlerComptage(e: {
  reglement: string | undefined;
  apporteurId: string;
  preuves: readonly PreuveJournee[];
  aujourdhui: string;
}): Promise<CodeControle | null> {
  const attendLeRapport = reglementAttendLeRapport(e.reglement);
  const controleLeLien = reglementExclutLAutoAchat(e.reglement);
  if (!attendLeRapport && !controleLeLien) return null;

  const cles = e.preuves.map((p) => [p.factureId, p.factureCleId ?? p.factureId]);
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: [...new Set(cles.flat())] } },
    select: { id: true, devisId: true },
  });
  const devisDe = new Map(factures.map((f) => [f.id, f.devisId]));
  const devisDesPreuves = cles.map(
    ([premiere, cle]) => devisDe.get(cle!) ?? devisDe.get(premiere!),
  );
  if (devisDesPreuves.some((d) => !d))
    throw new Error("contrôle de comptage : commande introuvable");
  const devisIds = [...new Set(devisDesPreuves as string[])];

  if (attendLeRapport) {
    const garanties = await prisma.garantieJourneeIa.findMany({
      where: {
        archiveLe: null,
        OR: [{ devisId: { in: devisIds } }, { factureId: { in: [...new Set(cles.flat())] } }],
      },
      select: { devisId: true, factureId: true, rapportRemisLe: true },
    });
    for (const [i, preuve] of e.preuves.entries()) {
      const siennes = garanties.filter(
        (g) =>
          g.devisId === devisDesPreuves[i] ||
          (g.factureId !== null && cles[i]!.includes(g.factureId)),
      );
      // Sans ligne de garantie, ou une Journée sans date : une personne regarde.
      if (siennes.length === 0 || siennes.some((g) => !g.rapportRemisLe)) return "rapport_non_date";
      const dernier = siennes
        .map((g) => enJour(g.rapportRemisLe!))
        .sort()
        .at(-1)!;
      const payee = preuve.payeeIntegralementLe;
      if (payee === null || e.aujourdhui < validableAPartirDe(payee, dernier))
        return "attente_rapport";
    }
  }

  if (controleLeLien) {
    const devis = await prisma.devis.findMany({
      where: { id: { in: devisIds } },
      select: { clientId: true },
    });
    const clients = await prisma.client.findMany({
      where: { id: { in: [...new Set(devis.map((d) => d.clientId))] } },
      select: {
        contactEmail: true,
        adresse: true,
        adresseRue: true,
        adresseCodePostal: true,
      },
    });
    const apporteur = await prisma.apporteurReseau.findUnique({
      where: { id: e.apporteurId },
      select: { email: true, adresse: true },
    });
    if (!apporteur) throw new Error("contrôle de comptage : apporteur introuvable");
    const email = decryptPii(apporteur.email);
    const adresse = decryptPii(apporteur.adresse);
    // Le même SIREN est déjà écarté du compte (recompte) ; ici les indices à faire relire.
    if (clients.some((c) => memeDomainePro(email, c.contactEmail) || memeAdresse(adresse, c)))
      return "lien_client";
  }
  return null;
}
