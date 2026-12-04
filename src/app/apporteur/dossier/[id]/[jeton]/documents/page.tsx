// MES DOCUMENTS (2026-11-25).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/documents` : tout ce qui a été remis à l'apporteur,
// au même endroit — son contrat signé, son guide de démarrage, la fiche des commissions, le livret d'accueil, la charte
// de marque, ses outils de communication. Une ligne et une phrase simple par document.
//
// Même contrôle que son espace (`lireDossierParLien` : jeton et version du lien) ; AUCUN
// contrôle d'accès écrit ici, et chaque adresse listée refait le sien. Sinon — lien invalide,
// fiche retirée, dossier refusé ou résilié, lien d'exemple — un message sobre, sans 404 brutal,
// comme la grille de référence et les outils.
//
// La liste vient du registre `documents-remis.ts` (pur). Seule chose constatée ici, côté
// serveur : la présence du livret (`lireLivret() !== null`) — sa ligne n'apparaît que si le
// fichier est livré.
//
// Composant SERVEUR : aucun JavaScript envoyé au navigateur.

import type { Metadata } from "next";

import { CONSULTATION } from "@/lib/content-disposition";
import { getSignedUrlR2, isR2Configured } from "@/lib/r2-storage";

import { avenantActif } from "@/features/apporteurs-reseau/avenant/depot";
import {
  avenant28Affiche,
  DOCUMENTS_INTRO,
  DOCUMENTS_NON_SIGNE,
  DOCUMENTS_RESERVES,
  DOCUMENTS_TITRE,
  documentsRemis,
} from "@/features/apporteurs-reseau/documents-remis";
import { lireLivret } from "@/features/apporteurs-reseau/documents-prives";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { dateFrancaise, etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Mes documents — Axion-IA" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
}

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

/** Durée du lien signé vers le PDF de l'avenant : le temps de la consultation. */
const VALIDITE_LIEN_AVENANT_S = 15 * 60;

/**
 * Le PDF de l'avenant vit sur le stockage privé, à la clé `pdfCle`. On ne crée aucune route :
 * le lien signé n'est émis qu'après la vérification du lien du dossier, et il expire.
 */
async function lienPdfAvenant(pdfCle: string | null): Promise<string | null> {
  if (!pdfCle || !isR2Configured()) return null;
  try {
    return await getSignedUrlR2(pdfCle, VALIDITE_LIEN_AVENANT_S, {
      fichier: { nom: "Avenant-2.8-Axion-IA.pdf", disposition: CONSULTATION },
    });
  } catch {
    return null;
  }
}

export default async function MesDocumentsPage({ params }: PageProps) {
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierParLien(id, jeton);
  const etat = dossier && !dossier.restreint ? etatDeLaPage(dossier.statut) : "neutre";
  if (!dossier || etat === "neutre") {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte="Réservé"
          titre={DOCUMENTS_RESERVES.titre}
          ligne={DOCUMENTS_RESERVES.texte}
        />
      </Coquille>
    );
  }
  const espace = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const sousContrat = etat === "signe";
  // L'avenant n'existe que pour un dossier signé ; la lecture est faite pour CE dossier,
  // résolu par le jeton, jamais par l'identifiant seul.
  const avenant = sousContrat ? await avenantActif(dossier.id) : null;
  const statutAvenant = avenant?.statut;
  const avenantAccepte = statutAvenant === "accepte" || statutAvenant === "enregistre";
  const vueAvenant = avenant
    ? avenant28Affiche(
        {
          statut: avenant.statut,
          accepteAt: avenant.accepteAt,
          enregistreAt: avenant.enregistreAt,
          versionDepart: avenant.versionDepart,
          versionCible: avenant.versionCible,
          preuve: avenant.preuve,
        },
        {
          espace,
          lienPdf: avenantAccepte ? await lienPdfAvenant(avenant.pdfCle) : null,
        },
      )
    : null;
  const documents = documentsRemis({
    espace,
    sousContrat,
    contratSigneDisponible: dossier.aContratSigne,
    livretDisponible: (await lireLivret()) !== null,
    versionSignee: avenant && avenantAccepte ? avenant.versionDepart : null,
  });

  const contenu = (
    <>
      <p className="text-fg-soft mt-3 text-[16px] leading-relaxed">{DOCUMENTS_INTRO}</p>

      {vueAvenant?.statut === "propose" ? (
        <section className="border-border bg-paper mt-6 rounded-2xl border p-5">
          <h2 className="font-serif text-[22px] font-medium">{vueAvenant.titre}</h2>
          <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">{vueAvenant.description}</p>
          {vueAvenant.href && vueAvenant.action ? (
            <a href={vueAvenant.href} className={`${LIEN} mt-1`}>
              {vueAvenant.action} →
            </a>
          ) : null}
        </section>
      ) : null}

      <ul className="mt-6 grid gap-4">
        {documents.map((d) => (
          <li key={d.cle} className="border-border bg-paper rounded-2xl border p-5">
            <h2 className="font-serif text-[22px] font-medium">{d.titre}</h2>
            <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">{d.description}</p>
            <a
              href={d.href}
              className={`${LIEN} mt-1`}
              {...(d.nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
            >
              {d.nouvelOnglet ? "↓" : null} {d.action}
              {d.nouvelOnglet ? null : " →"}
            </a>
            {d.telechargement ? (
              <a href={d.telechargement} download className={`${LIEN} mt-1 ml-6`}>
                ↓ {d.actionTelechargement}
              </a>
            ) : null}
          </li>
        ))}
        {vueAvenant && vueAvenant.statut !== "propose" ? (
          <li className="border-border bg-paper rounded-2xl border p-5">
            <h2 className="font-serif text-[22px] font-medium">{vueAvenant.titre}</h2>
            <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">
              {vueAvenant.description}
            </p>
            {vueAvenant.href && vueAvenant.action ? (
              <a href={vueAvenant.href} target="_blank" rel="noopener" className={`${LIEN} mt-1`}>
                ↓ {vueAvenant.action}
              </a>
            ) : null}
            {vueAvenant.preuve ? (
              <p className="text-fg-soft mt-2 text-[15px] leading-relaxed">
                Preuve d&apos;acceptation : accepté le {dateFrancaise(vueAvenant.preuve.date)},
                empreinte du texte accepté{" "}
                <span className="font-mono">{vueAvenant.preuve.empreinteTexteRempli}</span>.
              </p>
            ) : null}
            {vueAvenant.contratEnVigueur ? (
              <p className="text-fg-soft mt-2 text-[15px] leading-relaxed">
                Votre contrat en vigueur est la version {vueAvenant.contratEnVigueur.version}, à
                partir du {dateFrancaise(vueAvenant.contratEnVigueur.date)}.
              </p>
            ) : null}
          </li>
        ) : null}
      </ul>

      {sousContrat ? null : (
        <p className="text-fg-muted mt-5 text-[14px] leading-relaxed">{DOCUMENTS_NON_SIGNE}</p>
      )}

      <a href={espace} className={`${LIEN} mt-8`}>
        ← Retour à mon espace
      </a>
    </>
  );

  // Le CADRE (menu de l'espace) n'ouvre que la branche SIGNÉE hors mode restreint. Les autres
  // branches gardent la coquille, qui porte alors le titre de la page.
  if (sousContrat) {
    return (
      <EspaceCadre
        actif="documents"
        base={espace}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        titre={DOCUMENTS_TITRE}
      >
        {contenu}
      </EspaceCadre>
    );
  }

  return (
    <Coquille titre={TEXTES.bonjour(dossier.prenom)}>
      <h1 className="mt-6 font-serif text-[28px] leading-tight font-medium">{DOCUMENTS_TITRE}</h1>
      {contenu}
    </Coquille>
  );
}
