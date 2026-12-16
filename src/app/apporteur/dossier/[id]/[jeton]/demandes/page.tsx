// « Demandes reçues » : les demandes écrites depuis la page de la personne, et ce qu'Axion-IA.com
// en fait. `/apporteur/dossier/<id>/<jeton>/demandes` : même lien personnel que l'espace.
//
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · interrupteur `equipe.fenetre_rappel` éteint → 404 neutre (rien n'existe encore) ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { LIBELLE_REFUS_SUIVI } from "@/features/apporteurs-reseau/suivi-demande-page";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { VueDemandesV10 } from "../_v10/VueDemandesV10";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";
import { fenetreRappelAllumee, lireDemandesPourEspace } from "./lecture";
import { COOKIE_SAISIE_SUIVI, lireSaisieSuivi } from "./saisie-suivi";
import { TEXTES_DEMANDES } from "./textes-demandes";
import type { DemandeEspace } from "./types";
import { VueDemandes } from "./VueDemandes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Demandes reçues — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function DemandesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ suivi?: string | string[]; d?: string | string[] }>;
}) {
  const { id, jeton } = await params;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte={TEXTES.exemplePastille}
          titre={TEXTES.exempleTitre}
          ligne={TEXTES.exempleLigne}
        />
      </Coquille>
    );
  }
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!(await fenetreRappelAllumee())) notFound();

  const maintenant = new Date();
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  let demandes: DemandeEspace[] | null = null;
  try {
    demandes = await lireDemandesPourEspace(dossier.id, maintenant);
  } catch {
    demandes = null;
  }
  // Refus du formulaire de suivi : un code de la liste fermée et l'identifiant de la demande, jamais du texte libre.
  const q = (await searchParams) ?? {};
  const code = Array.isArray(q.suivi) ? q.suivi[0] : q.suivi;
  const cible = Array.isArray(q.d) ? q.d[0] : q.d;
  const phrase = code && Object.hasOwn(LIBELLE_REFUS_SUIVI, code) ? code : null;
  if (demandes && phrase && cible) {
    // La saisie refusée est rendue (cookie court posé par le formulaire) : une erreur n'efface pas la note.
    let saisie: ReturnType<typeof lireSaisieSuivi> = null;
    try {
      saisie = lireSaisieSuivi((await cookies()).get(COOKIE_SAISIE_SUIVI)?.value, cible);
    } catch {
      saisie = null;
    }
    demandes = demandes.map((x) =>
      x.id === cible ? { ...x, refusSuivi: phrase, saisieSuivi: saisie } : x,
    );
  }

  if (espaceV10Pour(dossier.id))
    return (
      <VueDemandesV10
        dossier={dossier}
        demandes={demandes}
        maintenant={maintenant}
        contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
      />
    ); // V10 : interrupteur éteint = ce fichier tel quel

  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={TEXTES_DEMANDES.titre}
    >
      <div className="mt-4">
        {demandes === null ? (
          <p className="bg-paper border-border rounded-2xl border p-4 text-[17px]">
            {TEXTES_DEMANDES.erreur}
          </p>
        ) : (
          <VueDemandes
            demandes={demandes}
            maintenant={maintenant}
            id={dossier.id}
            jeton={jeton}
            base={base}
          />
        )}
        <p className="mt-6 text-[17px] font-bold">
          <a
            href={base}
            className="text-terracotta-deep inline-flex min-h-[48px] items-center underline underline-offset-4"
          >
            {TEXTES_DEMANDES.retour}
          </a>
        </p>
      </div>
    </EspaceCadre>
  );
}
