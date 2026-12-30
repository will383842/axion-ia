// « Retirer ma page web ? » : confirmation avant le retrait (page en ligne, en aperçu ou à valider).
// Serveur, jamais indexée. Le retrait lui-même passe par la fonction unique `retirerPageEquipeDeLApporteur`.

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import {
  lireVuePageEquipe,
  lireVuePageEquipeV2,
} from "@/features/apporteurs-reseau/page-equipe-lecture";
import { pageProvisoireEnLigne } from "@/features/apporteurs-reseau/page-provisoire-espace";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { Coquille, EcranInvalide } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { VueRetraitV10 } from "../../_v10/ma-page/VueRetraitV10";
import { retirerMaPageAction } from "../actions-v2";
import { TEXTES_MA_PAGE_V2 as T } from "../textes-v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Retirer ma page web — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
}

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4";

export default async function RetirerMaPage({ params }: PageProps) {
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  // Lien valable mais rien à faire ici (dossier pas encore signé) : l'accueil, pas « Lien invalide ».
  if (dossier && !dossier.restreint && !["signe", "neutre"].includes(etatDeLaPage(dossier.statut)))
    redirect(`/apporteur/dossier/${dossier.id}/${jeton}`);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // Interrupteur éteint (retour arrière) : la vue v1 sert, le retrait reste possible.
  const vue = (await maPageV2Active())
    ? await lireVuePageEquipeV2(dossier)
    : await lireVuePageEquipe(dossier);
  // Page provisoire en ligne : le même geste, la même fonction unique de retrait (le texte de la case le promet).
  const provisoire = await pageProvisoireEnLigne(dossier.id);
  const retirable =
    provisoire ||
    vue.etat === "en_ligne" ||
    vue.etat === "apercu_pret" ||
    vue.etat === "apercu_repli" ||
    vue.etat === "en_relecture";
  // Aucune page à retirer : « Ma page web » dit où elle en est.
  if (!retirable) redirect(`${base}/ma-page`);
  const R = T.retrait;
  // Page provisoire seule (pas de vraie page en ligne) : pas de photo effacée, pas de demandes dans l'espace.
  const demandeEnCours =
    vue.etat === "apercu_pret" || vue.etat === "apercu_repli" || vue.etat === "en_relecture";
  const texte =
    provisoire && vue.etat !== "en_ligne"
      ? demandeEnCours
        ? `${R.texteProvisoire} ${R.demandeAnnulee}`
        : R.texteProvisoire
      : R.texte;
  const demande = !provisoire && vue.etat !== "en_ligne";
  if (espaceV10Pour(dossier.id))
    return (
      <VueRetraitV10
        dossier={dossier}
        jeton={jeton}
        texte={texte}
        confirmer={demande ? R.oui_demande : R.oui}
      />
    );
  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={R.titre}
      bandeau={{}}
    >
      <p className="mt-5 text-[17px] leading-relaxed">{texte}</p>
      <form action={retirerMaPageAction} className="mt-6">
        <input type="hidden" name="id" value={dossier.id} />
        <input type="hidden" name="jeton" value={jeton} />
        <button
          type="submit"
          className="bg-terracotta min-h-[48px] rounded-xl px-5 text-[17px] font-bold text-white"
        >
          {demande ? R.oui_demande : R.oui}
        </button>
      </form>
      <a href={`${base}/ma-page`} className={`${LIEN} mt-4`}>
        {R.non}
      </a>
    </EspaceCadre>
  );
}
