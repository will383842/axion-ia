// « Mes échanges » (lot 10-F4), ÉTEINT : annuaire éteint, lien faux, dossier non signé, mode restreint
// ou nouvel espace fermé à cet apporteur → 404 neutre, rien n'est lu.

import type { Metadata } from "next";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { annuaireOuvert } from "@/features/apporteurs-reseau/annuaire/ouverture";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { annuaireActif } from "@/features/apporteurs-reseau/interrupteur-annuaire";

import { accesAnnuaire } from "../../_v10/annuaire/acces";
import { pageFermee, pageFermeeParLien } from "../../_v10/dernieres/PageFermee";
import { VueEchanges } from "../../_v10/annuaire/VueEchanges";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes échanges — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function EchangesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ afficher?: string }>;
}) {
  const { id, jeton } = await params;
  if (!annuaireActif()) return pageFermeeParLien(id, jeton, "entreprises");
  const vise = await lireDossierOuAccueil(id, jeton);
  // Lien bon mais « Trouver » fermé pour lui : on le dit ; `accesAnnuaire` garde la règle.
  if (!vise || !(await annuaireOuvert(vise)) || !espaceV10Pour(vise.id))
    return pageFermee(jeton, vise, "entreprises");
  const dossier = await accesAnnuaire(vise);
  return await VueEchanges({
    dossier,
    jeton,
    afficher: (await searchParams)?.afficher,
    contexte: {
      mode: "apporteur",
      id: dossier.id,
      jeton,
      base: `/apporteur/dossier/${dossier.id}/${jeton}`,
    },
  });
}
