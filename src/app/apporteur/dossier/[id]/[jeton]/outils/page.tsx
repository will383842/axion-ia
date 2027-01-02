// MES OUTILS DE COMMUNICATION (décision de Will, 2026-10-09).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/outils` : des pièces prêtes à l'emploi pour parler
// d'Axion-IA — bannière LinkedIn et couverture Facebook à son nom, signature d'e-mail, visuels de
// publication, story, textes, logo. Le contrat (art. 22 bis) autorise la communication de
// l'apporteur dans le respect de la charte : ces pièces la respectent d'office.
//
// Réservé à un apporteur SOUS CONTRAT SIGNÉ, par son lien personnel (même contrôle que son
// espace). Sinon — lien invalide, dossier pas encore signé, fiche retirée, lien d'exemple — un
// message sobre, sans 404 brutal, comme la grille de référence.

import type { Metadata } from "next";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import {
  OUTILS_RESERVES,
  textePageEnLigne,
} from "@/features/apporteurs-reseau/outils-communication";
import {
  lireAccordPage,
  lireVuePageEquipe,
} from "@/features/apporteurs-reseau/page-equipe-lecture";
import { SITE_URL } from "@/lib/site-url";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { outilsUnifiesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-outils-communication";
import { lireCouleurs } from "@/features/apporteurs-reseau/supports/reseaux/couleurs";

import { VueOutilsUnifiesV10 } from "../_v10/VueOutilsUnifiesV10";
import { SUPPORTS_RESERVE } from "../_vues/textes-supports";
import { EcranReserve } from "../_v10/dernieres/EcranReserve";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";

import { VueOutilsV10 } from "../_v10/VueOutilsV10";
import { TEXTES_CADRE } from "../_v10/textes-v10/cadre";

import { OutilsCommunication } from "./OutilsCommunication";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  // Nouvel espace : le nom du menu. Éteint : le titre d'aujourd'hui.
  const nom = espaceV10Pour((await params).id)
    ? TEXTES_CADRE.outils
    : "Mes outils de communication";
  return {
    title: { absolute: `${nom} — Axion-IA.com` },
    robots: { index: false, follow: false, nocache: true },
    referrer: "same-origin",
  };
}

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ [cle: string]: string | string[] | undefined }>;
}

export default async function OutilsCommunicationPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
    if (espaceV10Actif())
      return (
        <EcranReserve
          id={id}
          jeton={jeton}
          pastille="Réservé"
          titre={dossier?.restreint ? TEXTES_CADRE.outils : OUTILS_RESERVES.titre}
          // Contrat terminé ou accès limité : « une fois votre contrat signé » serait faux.
          ligne={dossier?.restreint ? SUPPORTS_RESERVE.restreint.texte : OUTILS_RESERVES.texte}
          lienMort={!dossier || (!dossier.restreint && etatDeLaPage(dossier.statut) === "neutre")}
        />
      );
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte="Réservé"
          titre={OUTILS_RESERVES.titre}
          ligne={OUTILS_RESERVES.texte}
        />
      </Coquille>
    );
  }
  const nomComplet = `${dossier.prenom} ${dossier.nom}`.trim();
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // [F2b] Page en ligne : un texte court et facultatif avec son adresse. Lecture jamais bloquante.
  const vuePage = await lireVuePageEquipe(dossier).catch(() => null);
  const textePage =
    vuePage?.etat === "en_ligne" && vuePage.slug
      ? textePageEnLigne(await lireAccordPage(dossier), `${SITE_URL}/fr/equipe/${vuePage.slug}`)
      : null;

  // [11-A1] Un seul moteur : nouvel espace ET interrupteur allumé ; sinon l'écran d'aujourd'hui.
  const unifie = espaceV10Pour(dossier.id) && outilsUnifiesActifs();
  const choix = unifie ? await searchParams : undefined;

  return (
    <EspaceCadre
      actif={espaceV10Pour(dossier.id) ? "supports" : "documents"}
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      surOutils={unifie}
      titre={espaceV10Pour(dossier.id) ? TEXTES_CADRE.outils : "Mes outils de communication"}
      titreDansLaVue={unifie}
      bandeau={{}}
    >
      {unifie ? (
        <VueOutilsUnifiesV10
          base={base}
          nomComplet={nomComplet}
          textePage={textePage}
          accord={choix?.accord === "f" ? "f" : "m"}
          couleurs={lireCouleurs(choix?.couleurs)}
        />
      ) : espaceV10Pour(dossier.id) ? (
        // Nouvel espace : les mêmes pièces, recomposées au style B.
        <VueOutilsV10
          nomComplet={nomComplet}
          lienCharte={`${base}/charte`}
          textePage={textePage}
          lienPage={`${base}/ma-page`}
        />
      ) : (
        <>
          <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">
            Prêtes à l&apos;emploi : téléchargez ou copiez, sans rien retoucher. La mention «
            Collaborateur Axion-IA.com » y figure déjà.
          </p>
          {textePage ? (
            <section
              className="bg-paper border-border mt-5 rounded-2xl border p-4"
              aria-labelledby="page-en-ligne"
            >
              <h2 id="page-en-ligne" className="font-serif text-[20px] font-medium">
                Ma page web
              </h2>
              <p className="mt-1 text-[16px]">
                Un texte prêt à publier, si vous le souhaitez. Vous pouvez le modifier librement.
              </p>
              <textarea
                readOnly
                rows={4}
                value={textePage}
                aria-label="Texte prêt à publier"
                className="border-border bg-sand mt-3 w-full rounded-xl border p-3 text-[16px]"
              />
              <a
                href={`${base}/ma-page`}
                className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4"
              >
                Mon QR code et ma page web
              </a>
            </section>
          ) : null}
          <OutilsCommunication nomComplet={nomComplet} lienCharte={`${base}/charte`} />
          <a
            href={base}
            className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4"
          >
            ← Retour à mon espace
          </a>
        </>
      )}
    </EspaceCadre>
  );
}
