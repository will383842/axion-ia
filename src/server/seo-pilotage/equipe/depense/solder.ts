/**
 * Solde d'une réservation au coût réel (L6). `UPDATE … WHERE etat = 'reservee'` : une seule écriture
 * gagne ; un solde rejoué rend la ligne déjà soldée ; un solde de MONTANT DIFFÉRENT sur une ligne
 * soldée est refusé — on ne réécrit jamais l'argent.
 */
import type { PrismaClient } from "../../../../../prisma/generated/client";
import { coutRetenu, lireSortieCli, recalculer, type Grille } from "./decider";

export type ClientSolde = Pick<PrismaClient, "seoEquipeDepense">;

export type ResultatSolde =
  | { ok: true; coutUsd: number; depassement: boolean; alerte: string | null; rejoue: boolean }
  | { ok: false; refus: "reservation_inconnue" | "deja_soldee_montant_different" };

const MAX_DECIMAL = 999_999.9999; // DECIMAL(10,4)
const arrondi4 = (n: number) => Math.min(MAX_DECIMAL, Math.round(n * 10_000) / 10_000);

export async function solder(
  prisma: ClientSolde,
  e: { id: string; sortie: unknown; maintenant?: Date },
  grille: () => Promise<Grille>,
): Promise<ResultatSolde> {
  const ligne = await prisma.seoEquipeDepense.findUnique({ where: { id: e.id } });
  if (!ligne) return { ok: false, refus: "reservation_inconnue" };

  const reserve = Number(ligne.reserveUsd);
  const sortie = lireSortieCli(e.sortie);
  let retenu: { cout: number; depassement: boolean; alerte: string | null };
  let recalcule: number | null = null;
  if (ligne.compte === "forfait") {
    retenu = { cout: 0, depassement: false, alerte: null };
  } else {
    const modeles = Object.keys(sortie.modeles).length > 0;
    const r = modeles ? recalculer(sortie.modeles, await grille()) : { usd: null, sansPrix: false };
    recalcule = r.usd;
    retenu = coutRetenu({
      declare: sortie.declare,
      recalcule: r.usd,
      reserve,
      modeleSansPrix: r.sansPrix,
    });
  }
  const plafonne = retenu.cout > MAX_DECIMAL || (sortie.declare ?? 0) > MAX_DECIMAL;
  if (plafonne) retenu = { ...retenu, alerte: "cout_plafonne" };
  const cout = arrondi4(retenu.cout);
  const depassement = cout > reserve;

  const rendre = async (): Promise<ResultatSolde> => {
    const l = await prisma.seoEquipeDepense.findUnique({ where: { id: e.id } });
    if (!l || l.coutUsd === null) return { ok: false, refus: "reservation_inconnue" };
    const stocke = Number(l.coutUsd);
    if (Math.abs(stocke - cout) > 0.0001)
      return { ok: false, refus: "deja_soldee_montant_different" };
    return {
      ok: true,
      coutUsd: stocke,
      depassement: l.depassement,
      alerte: l.alerte,
      rejoue: true,
    };
  };
  if (ligne.etat !== "reservee") return rendre();

  const r = await prisma.seoEquipeDepense.updateMany({
    where: { id: e.id, etat: "reservee" },
    data: {
      etat: "soldee",
      coutUsd: cout,
      coutDeclareUsd: sortie.declare === null ? null : arrondi4(sortie.declare),
      coutRecalculeUsd: recalcule === null ? null : arrondi4(recalcule),
      jetonsEntree: BigInt(Math.round(sortie.totaux.e)),
      jetonsSortie: BigInt(Math.round(sortie.totaux.s)),
      jetonsCacheEcriture: BigInt(Math.round(sortie.totaux.ce)),
      jetonsCacheLecture: BigInt(Math.round(sortie.totaux.cl)),
      ...(Object.keys(sortie.modeles).length > 0 ? { parModele: sortie.modeles as never } : {}),
      depassement,
      alerte: retenu.alerte,
      soldeLe: e.maintenant ?? new Date(),
    },
  });
  if (r.count === 0) return rendre(); // un autre solde a gagné entre la lecture et l'écriture
  return { ok: true, coutUsd: cout, depassement, alerte: retenu.alerte, rejoue: false };
}
