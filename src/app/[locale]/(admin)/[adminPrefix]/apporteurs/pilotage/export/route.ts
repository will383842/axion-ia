/**
 * Pilotage du réseau : export tableur (CSV) des chiffres affichés.
 *
 *   /apporteurs/pilotage/export?periode=…&du=…&au=…
 *
 * Des NOMBRES seulement : aucun nom, aucun identifiant, même pour les rôles qui ouvrent les fiches. Chaque
 * export est inscrit au journal avant que le fichier ne parte.
 */
import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/auth";
import { GLOSSAIRE } from "@/features/apporteurs-reseau/console/pilotage/glossaire";
import { pilotageConsoleActif } from "@/features/apporteurs-reseau/console/pilotage/interrupteur";
import {
  lirePilotage,
  type VuePilotage,
} from "@/features/apporteurs-reseau/console/pilotage/lecture";
import {
  lirePeriodePilotage,
  type Periode,
} from "@/features/apporteurs-reseau/console/pilotage/periode";
import { csvEscape } from "@/lib/csv";
import { prisma } from "@/lib/prisma";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

const NON_MESURE = "non mesuré";
const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

function lignes(vue: VuePilotage, periode: Periode): Array<[string, string, string | number]> {
  const sortie: Array<[string, string, string | number]> = [
    ["Période", "Du", periode.du],
    ["Période", "Au", periode.au],
  ];
  const r = vue.recrutement;
  if (r)
    for (const [cle, valeur] of Object.entries(r))
      sortie.push(["Recrutement", GLOSSAIRE[cle as keyof typeof r].mot, valeur]);
  else sortie.push(["Recrutement", "", NON_MESURE]);

  const a = vue.activite;
  const argent = "Ventes et versements (euros HT)";
  const mesuree = (v: number | null, dire: (n: number) => string | number = (n) => n) =>
    v === null ? "trop peu de cas" : dire(v);
  if (a)
    sortie.push(
      [argent, GLOSSAIRE.actifs.mot, a.actifs],
      [argent, GLOSSAIRE.ventes.mot, euros(a.ventesHtCents)],
      [argent, GLOSSAIRE.premiersCa.mot, a.premiersCa],
      [argent, GLOSSAIRE.delai.mot, mesuree(a.delaiJours.valeur)],
      [argent, GLOSSAIRE.venteMoyenne.mot, mesuree(a.venteMoyenneHtCents.valeur, euros)],
      [argent, GLOSSAIRE.versePeriode.mot, euros(a.verseCents)],
      [argent, GLOSSAIRE.verseMoyen.mot, mesuree(a.verseMoyenCents.valeur, euros)],
    );
  else sortie.push([argent, "", NON_MESURE]);

  const parMois = `${GLOSSAIRE.verseMois.mot} (euros HT)`;
  if (vue.courbe) for (const p of vue.courbe) sortie.push([parMois, p.cle, euros(p.cents ?? 0)]);
  else sortie.push([parMois, "", NON_MESURE]);

  const groupes = GLOSSAIRE.cohorte.mot;
  if (vue.cohortes?.length === 0) sortie.push([groupes, "Aucun contrat signé", 0]);
  if (vue.cohortes)
    for (const c of vue.cohortes) {
      sortie.push([groupes, `${c.mois} : personnes`, c.effectif]);
      for (const p of c.points)
        sortie.push([
          groupes,
          `${c.mois} : actifs au mois +${p.rang} (%)`,
          p.etat === "mesure" ? p.pourCent : p.etat === "masque" ? "masqué" : "à venir",
        ]);
    }
  else sortie.push([groupes, "", NON_MESURE]);

  const ecarts = GLOSSAIRE.incoherences.mot;
  if (vue.incoherences?.length === 0) sortie.push([ecarts, "Aucun écart", 0]);
  if (vue.incoherences)
    for (const i of vue.incoherences) sortie.push([ecarts, i.libelle, i.nombre]);
  else sortie.push([ecarts, "", NON_MESURE]);
  return sortie;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ locale: string; adminPrefix: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return new NextResponse("Non connecté.", { status: 401 });
  if (!pilotageConsoleActif()) return new NextResponse("Introuvable.", { status: 404 });
  const role = (session.user as { role?: string }).role;
  if (!peutOuvrirRubriqueApporteurs(role))
    return new NextResponse("Accès refusé.", { status: 403 });

  const maintenant = new Date();
  const periode = lirePeriodePilotage(Object.fromEntries(req.nextUrl.searchParams), maintenant);
  const vue = await lirePilotage(periode, maintenant);

  // Avant l'envoi : sans trace, pas de fichier.
  await prisma.activityLog.create({
    data: {
      adminUserId: session.user.id,
      action: "apporteur.pilotage_exporte",
      targetType: "apporteur_reseau",
      changes: { du: periode.du, au: periode.au },
    },
  });

  const csv = [["Rubrique", "Chiffre", "Valeur"], ...lignes(vue, periode)]
    .map((l) => l.map(csvEscape).join(";"))
    .join("\r\n");
  return new NextResponse(`\uFEFF${csv}\r\n`, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="pilotage-${periode.du}-${periode.au}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
