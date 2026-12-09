// VUE « MES DOCUMENTS » (plan ACCES-ESPACE-APPORTEUR, lot 5) : le corps de la page, partagé
// entre l'espace de l'apporteur et la vue administrateur (lecture seule).
//
// Mode `apporteur` : rendu STRICTEMENT identique à l'ancienne page (liens de l'espace, lien signé
// du PDF de l'avenant). Mode `console` : AUCUN appel à `getSignedUrlR2`, aucun lien à jeton ;
// chaque document devient un `LienInerte`, sauf le contrat signé et le PDF de l'avenant, qui
// passent par les routes de la console déjà gardées (session NextAuth + rôle, côté serveur).
// Composant SERVEUR.

import { CONSULTATION } from "@/lib/content-disposition";
import { getSignedUrlR2, isR2Configured } from "@/lib/r2-storage";

import { avenantActif } from "@/features/apporteurs-reseau/avenant/depot";
import {
  avenant28Affiche,
  DOCUMENTS_INTRO,
  DOCUMENTS_NON_SIGNE,
  documentsRemis,
} from "@/features/apporteurs-reseau/documents-remis";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { lireLivret } from "@/features/apporteurs-reseau/documents-prives";
import { dateFrancaise } from "@/features/apporteurs-reseau/signature-regles";

import { estConsole, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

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

/** Route console du parent : `/fr/<prefixe>/apporteurs/<id>` (la base finit par `/espace`). */
function fiche(ctx: ContexteEspace): string {
  return ctx.base.replace(/\/espace$/, "");
}

/**
 * Où mène un document en vue administrateur : `null` = texte inerte. Seules deux routes de la
 * console existent et sont gardées côté serveur (session + rôle) : le contrat signé et le PDF
 * de l'avenant. Aucune ne porte de jeton.
 */
function lienCibleConsole(ctx: ContexteEspace, cle: string): string | null {
  if (cle === "contrat") return `${fiche(ctx)}/contrat?quel=signe`;
  return null;
}

/** Lien du PDF de l'avenant : signé (R2) pour l'apporteur ; route console gardée sinon. */
async function lienPdfDeLAvenant(
  ctx: ContexteEspace,
  pdfCle: string | null,
): Promise<string | null> {
  if (estConsole(ctx)) return pdfCle ? `${fiche(ctx)}/avenant/pdf` : null;
  return lienPdfAvenant(pdfCle);
}

export interface PropsVueDocuments {
  readonly ctx: ContexteEspace;
  readonly dossierId: string;
  /** Dossier signé, hors mode restreint (`etatDeLaPage(statut) === "signe"`). */
  readonly sousContrat: boolean;
  readonly aContratSigne: boolean;
}

export async function VueDocuments({
  ctx,
  dossierId,
  sousContrat,
  aContratSigne,
}: PropsVueDocuments): Promise<React.JSX.Element> {
  const espace = ctx.base;
  // L'avenant n'existe que pour un dossier signé ; la lecture est faite pour CE dossier,
  // résolu par le jeton (ou, en console, par l'identifiant de la fiche), jamais par un autre.
  const avenant = sousContrat ? await avenantActif(dossierId) : null;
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
          lienPdf: avenantAccepte ? await lienPdfDeLAvenant(ctx, avenant.pdfCle) : null,
        },
      )
    : null;
  const enConsole = estConsole(ctx);
  const documents = documentsRemis({
    espace,
    sousContrat,
    contratSigneDisponible: aContratSigne,
    livretDisponible: (await lireLivret()) !== null,
    versionSignee: avenant && avenantAccepte ? avenant.versionDepart : null,
  });

  return (
    <>
      <p className="text-fg-soft mt-3 text-[16px] leading-relaxed">{DOCUMENTS_INTRO}</p>

      {vueAvenant?.statut === "propose" ? (
        <section className="border-border bg-paper mt-6 rounded-2xl border p-5">
          <h2 className="font-serif text-[22px] font-medium">{vueAvenant.titre}</h2>
          <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">{vueAvenant.description}</p>
          {vueAvenant.href && vueAvenant.action ? (
            enConsole ? (
              <p className="text-fg-soft mt-1 text-[16px]">
                <LienInerte texte={vueAvenant.action} />
              </p>
            ) : (
              <a href={vueAvenant.href} className={`${LIEN} mt-1`}>
                {vueAvenant.action} →
              </a>
            )
          ) : null}
        </section>
      ) : null}

      <ul className="mt-6 grid gap-4">
        {documents.map((d) => (
          <li key={d.cle} className="border-border bg-paper rounded-2xl border p-5">
            <h2 className="font-serif text-[22px] font-medium">{d.titre}</h2>
            <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">{d.description}</p>
            {lienCibleConsole(ctx, d.cle) === null && enConsole ? (
              <p className="text-fg-soft mt-1 text-[16px]">
                <LienInerte texte={d.action} />
              </p>
            ) : (
              <a
                href={enConsole ? (lienCibleConsole(ctx, d.cle) as string) : d.href}
                className={`${LIEN} mt-1`}
                {...(d.nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
              >
                {d.nouvelOnglet ? "↓" : null} {d.action}
                {d.nouvelOnglet ? null : " →"}
              </a>
            )}
            {d.telechargement && !enConsole ? (
              <a href={d.telechargement} download className={`${LIEN} mt-1 ml-6`}>
                ↓ {d.actionTelechargement}
              </a>
            ) : null}
          </li>
        ))}
        {sousContrat && carteVisiteActive() ? (
          <li className="border-border bg-paper rounded-2xl border p-5" data-document="supports">
            <h2 className="font-serif text-[22px] font-medium">Ma carte de visite</h2>
            <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">
              Votre carte de visite Axion-IA.com, prête à imprimer.
            </p>
            {enConsole ? (
              <p className="text-fg-soft mt-1 text-[16px]">
                <LienInerte texte="Voir ma carte" />
              </p>
            ) : (
              <a href={`${espace}/supports`} className={`${LIEN} mt-1`}>
                Voir ma carte →
              </a>
            )}
          </li>
        ) : null}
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

      {enConsole ? null : (
        <a href={espace} className={`${LIEN} mt-8`}>
          ← Retour à mon espace
        </a>
      )}
    </>
  );
}
