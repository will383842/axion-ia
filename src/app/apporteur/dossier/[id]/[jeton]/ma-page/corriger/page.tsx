// « Corriger un texte » de l'aperçu (B2c2) : une zone par texte, section par section. Jamais indexable.
// Lien faux, dossier non signé, mode restreint, fiche hors aperçu : retour à « Ma page web » ou page neutre.
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { accordDe } from "@/lib/equipe/depuis-membre";
import { prisma } from "@/lib/prisma";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";

import { Coquille, EcranInvalide } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { FormulaireCorriger } from "../FormulaireCorriger";
import { TEXTES_MA_PAGE_V2 as T } from "../textes-v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Corriger un texte — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function CorrigerMaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ corriger?: string }>;
}) {
  const { id, jeton } = await params;
  const { corriger } = await searchParams;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  if (
    !dossier ||
    etatDeLaPage(dossier.statut) !== "signe" ||
    dossier.restreint ||
    !(await pageEquipeDemandable(dossier))
  ) {
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  if (!(await maPageV2Active())) redirect(`${base}/ma-page`);
  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossier.id },
    select: { id: true, status: true, categoryAnswers: true },
  });
  if (!fiche || fiche.status !== "en_apercu") redirect(`${base}/ma-page`);
  const vigueur = await lireTextesEnVigueur(fiche.id);
  const textes = Object.fromEntries(Object.entries(vigueur).map(([q, t]) => [q, t.texte]));

  const formulaire = (
    <FormulaireCorriger
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      accord={accordDe({ categoryAnswers: fiche.categoryAnswers } as never)}
      textes={textes}
      trop_long={corriger === "trop_long"}
      limite={corriger === "limite"}
    />
  );
  // Nouvel espace : le même formulaire dans le cadre, ses textes à 18 px.
  if (espaceV10Pour(dossier.id))
    return (
      <EspaceCadre
        actif="mapage"
        base={base}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={T.corriger}
      >
        <div className="sb-plancher mt-5 max-w-[760px]">{formulaire}</div>
      </EspaceCadre>
    );
  return <main className="mx-auto w-full max-w-[760px] px-4 py-6">{formulaire}</main>;
}
