// « Trouver des entreprises » (lot 10-F3), ÉTEINT : annuaire éteint, lien faux, dossier non signé,
// mode restreint ou nouvel espace fermé à cet apporteur → 404 neutre, rien n'est lu.
//
// La recherche et le SIRET de la fiche viennent de cookies courts posés par les actions : aucune
// adresse de page ne les porte (seul `?vue=fiche` y figure).

import type { Metadata } from "next";
import { cookies } from "next/headers";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { carnetOuvertPour } from "@/features/apporteurs-reseau/carnet/ouverture";
import { annuaireOuvert } from "@/features/apporteurs-reseau/annuaire/ouverture";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { annuaireActif } from "@/features/apporteurs-reseau/interrupteur-annuaire";

import { accesAnnuaire } from "../../_v10/annuaire/acces";
import { pageFermee, pageFermeeParLien } from "../../_v10/dernieres/PageFermee";
import { COOKIE_FICHE, COOKIE_RECHERCHE, lireRecherche } from "../../_v10/annuaire/demande";
import { BoutonCarnet } from "../../_v10/annuaire/BoutonCarnet";
import { VueTrouver } from "../../_v10/annuaire/VueTrouver";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trouver des entreprises — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function TrouverPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ vue?: string; refus?: string }>;
}) {
  const { id, jeton } = await params;
  if (!annuaireActif()) return pageFermeeParLien(id, jeton, "entreprises");
  const vise = await lireDossierOuAccueil(id, jeton);
  // Lien bon mais « Trouver » fermé pour lui : on le dit ; `accesAnnuaire` garde la règle.
  if (!vise || !(await annuaireOuvert(vise)) || !espaceV10Pour(vise.id))
    return pageFermee(jeton, vise, "entreprises");
  const dossier = await accesAnnuaire(vise);
  const bocal = await cookies();
  const lu = await searchParams;
  const fiche = lu?.vue === "fiche";
  const avecCarnet = jeton !== JETON_EMPRUNT && (await carnetOuvertPour(dossier.id));
  return await VueTrouver({
    dossier,
    jeton,
    refusEmprunt: lu?.refus === "emprunt",
    contexte: {
      mode: "apporteur",
      id: dossier.id,
      jeton,
      base: `/apporteur/dossier/${dossier.id}/${jeton}`,
    },
    recherche: lireRecherche(bocal.get(COOKIE_RECHERCHE)?.value),
    fiche: fiche ? (bocal.get(COOKIE_FICHE)?.value ?? null) : null,
    ...(avecCarnet && {
      carnet: (e) => <BoutonCarnet id={dossier.id} jeton={jeton} entreprise={e} />,
    }),
  });
}
