// « Mes absences » (lot L6) : l'apporteur donne ses dates ; pendant ce temps ses demandes vont à Axion-IA.com, sans
// commission. `/apporteur/dossier/<id>/<jeton>/absences`. Lien faux, dossier non signé, mode restreint, ou interrupteur
// `equipe.indisponibilites` éteint → 404 neutre (rien n'existe encore).
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { absencesAllumees, lireAbsencesAVenir } from "../demandes/garde-lecture";
import { EspaceCadre } from "../EspaceCadre";
import { VueAbsences } from "./VueAbsences";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes absences — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function AbsencesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ r?: string | string[] }>;
}) {
  const { id, jeton } = await params;
  const r = (await searchParams)?.r;
  const resultat = r === "ok" || r === "invalide" || r === "echec" ? r : null;
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!(await absencesAllumees())) notFound();
  const absences = await lireAbsencesAVenir(dossier.id, new Date());
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  return (
    <EspaceCadre
      actif="entreprises"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre="Mes absences"
    >
      <VueAbsences
        id={dossier.id}
        jeton={jeton}
        base={base}
        absences={absences}
        resultat={resultat}
      />
    </EspaceCadre>
  );
}
