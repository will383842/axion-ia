// « Demander une modification » d'une page web EN LIGNE (lot 7). Serveur, jamais indexée. Interrupteur
// `equipe.modification_page` éteint, lien faux, dossier non signé, mode restreint, page pas en ligne : retour à « Ma page ».
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";
import { questionsEnvoyeesAuModele } from "@/server/content-gen/pages-collaborateurs/questions-envoyees";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  DEMANDE_MAX_CARACTERES,
  LIBELLES_NATURE,
  NATURES_MODIFICATION,
} from "@/server/equipe/modification/bornes";

import { Coquille, EcranInvalide } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { demanderModificationAction } from "../actions-modifier";
import { TEXTES_MA_PAGE_V2 as T } from "../textes-v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Demander une modification — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const BOUTON =
  "bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto";
const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";
const CHOIX = "flex min-h-[48px] items-center gap-3 text-[18px]";

export default async function DemanderModificationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ modification?: string }>;
}) {
  const { id, jeton } = await params;
  const { modification } = await searchParams;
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
  // Éteint : la page de « Ma page » garde son lien actuel (aide, sujet « page »).
  if (!(await maPageV2Active()) || !(await interrupteurEquipeActif(CLES_EQUIPE.modificationPage))) {
    redirect(`${base}/ma-page`);
  }
  // La fiche est celle du DOSSIER du lien : jamais un identifiant venu de l'adresse.
  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossier.id },
    select: { status: true },
  });
  if (!fiche || fiche.status !== "publie") redirect(`${base}/ma-page`);

  const M = T.modification;
  const message = modification ? M.messages[modification] : undefined;
  const sections = questionsEnvoyeesAuModele();
  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={M.titre}
    >
      <p className="mt-5 text-[18px] leading-relaxed">{M.intro}</p>
      {message ? (
        <p role="status" className="bg-sand mt-5 rounded-2xl p-4 text-[18px] font-bold">
          {message}
        </p>
      ) : null}
      <form action={demanderModificationAction} className="mt-6 space-y-6">
        <input type="hidden" name="id" value={dossier.id} />
        <input type="hidden" name="jeton" value={jeton} />
        <fieldset>
          <legend className="text-[18px] font-bold">{M.natureTitre}</legend>
          {NATURES_MODIFICATION.map((n, i) => (
            <label key={n} className={CHOIX}>
              <input type="radio" name="nature" value={n} defaultChecked={i === 0} />
              {LIBELLES_NATURE[n]}
            </label>
          ))}
          <p className="text-fg-soft mt-2 text-[16px]">{M.photoAide}</p>
        </fieldset>
        <fieldset>
          <legend className="text-[18px] font-bold">{M.sectionsTitre}</legend>
          <p className="text-fg-soft text-[16px]">{M.sectionsAide}</p>
          {sections.map((q) => (
            <label key={q.id} className={CHOIX}>
              <input type="checkbox" name="sections" value={q.id} />
              {q.libelle}
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="demande" className="text-[18px] font-bold">
            {M.demandeTitre}
          </label>
          <textarea
            id="demande"
            name="demande"
            rows={5}
            maxLength={DEMANDE_MAX_CARACTERES}
            className="border-border mt-2 w-full rounded-2xl border p-3 text-[18px]"
          />
          <p className="text-fg-soft mt-1 text-[16px] sm:hidden">{M.demandeAide}</p>
        </div>
        <button type="submit" className={BOUTON}>
          {M.envoyer}
        </button>
      </form>
      <a href={`${base}/ma-page`} className={`${LIEN} mt-6`}>
        {M.retour}
      </a>
    </EspaceCadre>
  );
}
