/**
 * Gagnants et récompenses (lot 5-G2) : export tableur de la liste affichée, mêmes filtres.
 *
 * Administrateurs seulement. Ni adresse de livraison, ni preuve de remise, ni motif. Les cellules
 * qu'un tableur lirait comme une formule sont neutralisées. Inscrit au journal avant l'envoi.
 */
import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/auth";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesNatureActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import { fluxCsvEnStream, type ColonneCsv } from "@/lib/admin/export-csv-flux";
import { prisma } from "@/lib/prisma";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutEngager } from "@/server/auth/habilitations";

import {
  LIBELLE_STATUT,
  LIBELLE_TYPE,
  lireFiltres,
  lireRecompenses,
  type LigneRecompense,
} from "../donnees";

export const dynamic = "force-dynamic";

type Ligne = LigneRecompense & { rang: number };

const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const date = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");

const COLONNES: readonly ColonneCsv<Ligne>[] = [
  { entete: "Apporteur", valeur: (l) => l.nom },
  { entete: "Challenge", valeur: (l) => l.challenge },
  { entete: "Niveau", valeur: (l) => l.niveau ?? "" },
  { entete: "Journées", valeur: (l) => l.nbJournees },
  { entete: "Seuil atteint le", valeur: (l) => date(l.atteintLe) },
  { entete: "Type", valeur: (l) => LIBELLE_TYPE[l.type] ?? l.type },
  { entete: "Récompense", valeur: (l) => l.libelle },
  { entete: "Montant HT (euros)", valeur: (l) => euros(l.montantHtCents) },
  { entete: "Statut", valeur: (l) => LIBELLE_STATUT[l.statut] ?? l.statut },
  { entete: "Statut de la prime", valeur: (l) => LIBELLE_STATUT[l.statutPrime] ?? l.statutPrime },
  { entete: "Choisi le", valeur: (l) => date(l.choisiLe) },
  { entete: "Commandé le", valeur: (l) => date(l.commandeLe) },
  { entete: "Remis le", valeur: (l) => date(l.remisLe) },
  { entete: "Fournisseur", valeur: (l) => l.fournisseur ?? "" },
  { entete: "Facture fournisseur", valeur: (l) => l.factureNumero ?? "" },
  {
    entete: "Coût réel (euros)",
    valeur: (l) => (l.coutReelCents === null ? "" : euros(l.coutReelCents)),
  },
];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ locale: string; adminPrefix: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return new NextResponse("Non connecté.", { status: 401 });
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "facturer")) return new NextResponse("Accès refusé.", { status: 403 });
  if (!challengesNatureActifs() || !challengesConsoleActifs())
    return new NextResponse("Introuvable.", { status: 404 });

  const filtres = lireFiltres(Object.fromEntries(req.nextUrl.searchParams));
  const lecture = await lireRecompenses(filtres, { adresses: false });
  const lignes: Ligne[] = lecture.lignes.map((l, rang) => ({ ...l, rang }));

  // Avant l'envoi : sans trace, pas de fichier.
  await prisma.activityLog.create({
    data: {
      adminUserId: session.user.id,
      action: "challenge_lot.liste_exportee",
      targetType: "challenge_lot",
      changes: { lignes: lignes.length, ...filtres },
    },
  });

  const flux = fluxCsvEnStream<Ligne>({
    colonnes: COLONNES,
    lireLot: async (apres, taille) => {
      const debut = apres ? Number(apres.cle) + 1 : 0;
      return lignes.slice(debut, debut + taille);
    },
    position: (l) => ({ cle: l.rang, id: l.id }),
  });
  return new NextResponse(flux, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="gagnants-et-recompenses.csv"',
      "cache-control": "private, no-store",
    },
  });
}
