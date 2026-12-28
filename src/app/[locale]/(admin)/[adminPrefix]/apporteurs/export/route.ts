/**
 * Console V10, liste des apporteurs : export tableur (CSV) de la liste affichée, toutes pages.
 *
 *   /apporteurs/export?onglet=actifs&…   (mêmes critères que l'adresse de la liste)
 *
 * Administrateurs seulement. Uniquement les colonnes de la liste : aucun compte bancaire, aucune
 * pièce, aucune coordonnée. Les cellules qu'un tableur lirait comme une formule sont neutralisées.
 * Chaque export est inscrit au journal avant que le fichier ne parte.
 */

import { libelleStatutApporteur } from "@/features/apporteurs-reseau/mots-reseau";
import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/auth";
import { lireCriteres, type CleColonne } from "@/components/admin/apporteurs/v10/criteres-liste";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import {
  LIBELLE_EN_PREAVIS,
  lirePreavisDesApporteurs,
} from "@/features/apporteurs-reseau/preavis-affichage";
import {
  LIBELLE_STATUT_APPORTEUR,
  type LigneApporteur,
} from "@/features/apporteurs-reseau/requetes-console";
import { fluxCsvEnStream, type ColonneCsv } from "@/lib/admin/export-csv-flux";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";

import { lireListeApporteurs } from "../_listes/lecture";

export const dynamic = "force-dynamic";

const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris" });
const montant = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

// Le périmètre de chaque onglet, comme dans la page de la liste (un test compare les deux).
const PERIMETRES = {
  actifs: { statuts: ["signe"] },
  a_verifier: { statuts: ["a_verifier"] },
  en_cours: { statuts: ["dossier_en_cours", "a_verifier", "a_completer"] },
  retires: { retires: true },
  fermes: { statuts: ["refuse", "resilie"] },
} as const;

type Ligne = LigneApporteur & { rang: number; etat: string };

/** `cle` : la colonne de l'écran. Sans clé, la colonne est toujours exportée. */
const COLONNES_EXPORT: readonly (ColonneCsv<Ligne> & { cle?: CleColonne })[] = [
  { entete: "Apporteur", valeur: (l) => l.nom },
  { entete: "Dénomination", valeur: (l) => l.denomination },
  { cle: "etat", entete: "État", valeur: (l) => l.etat },
  { cle: "pieces", entete: "Pièces à juger", valeur: (l) => l.piecesAJuger },
  { cle: "entreprises", entete: "Entreprises", valeur: (l) => l.entreprises },
  { cle: "a_verser", entete: "À verser (euros)", valeur: (l) => montant(l.commissionsDuesCents) },
  { cle: "verse", entete: "Versé (euros)", valeur: (l) => montant(l.commissionsVerseesCents) },
  { cle: "entree", entete: "Entrée", valeur: (l) => jour.format(l.creeAt) },
  {
    cle: "contrat",
    entete: "Contrat depuis",
    valeur: (l) => jour.format(l.signeParSocieteAt ?? l.creeAt),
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
  if (!consoleV10Active()) return new NextResponse("Introuvable.", { status: 404 });
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "facturer")) return new NextResponse("Accès refusé.", { status: 403 });

  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const demande = sp["onglet"] ?? "";
  const onglet = (
    Object.hasOwn(PERIMETRES, demande) ? demande : "actifs"
  ) as keyof typeof PERIMETRES;
  const criteres = lireCriteres(sp);
  const lecture = await lireListeApporteurs({
    ...PERIMETRES[onglet],
    criteres,
    identiteSeulement: false,
    page: 1,
    tout: true,
  });
  const preavis =
    onglet === "actifs"
      ? await lirePreavisDesApporteurs(lecture.lignes.map((l) => l.id))
      : ({} as Record<string, string>);
  const lignes: Ligne[] = lecture.lignes.map((l, rang) => ({
    ...l,
    rang,
    etat: preavis[l.id]
      ? LIBELLE_EN_PREAVIS
      : libelleStatutApporteur(LIBELLE_STATUT_APPORTEUR[l.statut], l.statut, true),
  }));

  // Avant l'envoi : sans trace, pas de fichier. Ni le texte cherché ni les valeurs des filtres.
  await prisma.activityLog.create({
    data: {
      adminUserId: session.user.id,
      action: "apporteur.liste_exportee",
      targetType: "apporteur_reseau",
      changes: {
        onglet,
        lignes: lignes.length,
        recherche: criteres.q !== "",
        filtres: (["ville", "tva", "parrain", "du", "au"] as const).filter((c) => criteres[c]),
      },
    },
  });

  const flux = fluxCsvEnStream<Ligne>({
    colonnes: COLONNES_EXPORT.filter((c) => !c.cle || criteres.colonnes.includes(c.cle)),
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
      "content-disposition": `attachment; filename="apporteurs-${onglet}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
