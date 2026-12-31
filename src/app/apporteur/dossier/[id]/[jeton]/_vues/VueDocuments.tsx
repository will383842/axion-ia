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

import { avenantActif, avenantsAcceptes } from "@/features/apporteurs-reseau/avenant/depot";
import {
  NOM_FICHE_4_JOINTE,
  cleContratDeLaLigne,
  nomsDesPieces,
} from "@/features/apporteurs-reseau/avenant/noms-pieces";
import { cleFicheDeLaPreuve } from "@/features/apporteurs-reseau/avenant/fiche-acceptee";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import {
  avenantAffiche,
  type Avenant28Affiche,
  DOCUMENTS_INTRO,
  DOCUMENTS_NON_SIGNE,
  documentsRemis,
} from "@/features/apporteurs-reseau/documents-remis";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { lireLivret } from "@/features/apporteurs-reseau/documents-prives";

import { BoutonRetirerPhoto } from "../_communs/BoutonRetirerPhoto";
import { estConsole, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

/** Durée du lien signé vers le PDF de l'avenant : le temps de la consultation. */
const VALIDITE_LIEN_AVENANT_S = 15 * 60;

/**
 * Le PDF de l'avenant vit sur le stockage privé, à la clé `pdfCle`. On ne crée aucune route :
 * le lien signé n'est émis qu'après la vérification du lien du dossier, et il expire.
 */
async function lienPdfAvenant(
  pdfCle: string | null,
  nom = "Avenant-2.8-Axion-IA.pdf",
): Promise<string | null> {
  if (!pdfCle || !isR2Configured()) return null;
  try {
    return await getSignedUrlR2(pdfCle, VALIDITE_LIEN_AVENANT_S, {
      fichier: { nom, disposition: CONSULTATION },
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
  versionCible: string,
): Promise<string | null> {
  if (estConsole(ctx)) return pdfCle ? `${fiche(ctx)}/avenant/pdf` : null;
  // Le nom du fichier suit la version enregistrée sur la ligne, jamais l'état de l'interrupteur.
  return versionCible === "2.11" || versionCible === "2.12" || versionCible === "2.13"
    ? lienPdfAvenant(pdfCle, `Avenant-${versionCible}-Axion-IA.pdf`)
    : lienPdfAvenant(pdfCle);
}

/**
 * Contrat 2.11 allumé : un PDF d'une ligne d'avenant (l'avenant accepté ou le contrat remis). Apporteur : lien signé
 * R2 au nom de fichier de la ligne (n° 1 et n° 2 distincts) ; console : la route gardée, avec la ligne.
 */
async function lienPieceDeLaLigne(
  ctx: ContexteEspace,
  cle: string | null,
  ligneId: string,
  quel: "avenant" | "contrat",
  nom: string,
): Promise<string | null> {
  if (!cle) return null;
  if (estConsole(ctx)) return `${fiche(ctx)}/avenant/pdf?quel=${quel}&ligne=${ligneId}`;
  if (!isR2Configured()) return null;
  try {
    return await getSignedUrlR2(cle, VALIDITE_LIEN_AVENANT_S, {
      fichier: { nom, disposition: CONSULTATION },
    });
  } catch {
    return null;
  }
}

type ItemAvenant = {
  id: string;
  vue: Avenant28Affiche;
  lienContrat: string | null;
  nomContrat: string;
  /** Avenant n° 4 seulement. */
  lienFiche: string | null;
};

/**
 * Avenant n° 4 : la fiche des commissions jointe, celle figée dans la preuve (jamais la version courante).
 */
async function lienFicheAcceptee(ctx: ContexteEspace, l: { id: string; preuve: unknown }) {
  const cle = cleFicheDeLaPreuve(l.preuve);
  if (!cle) return null;
  if (estConsole(ctx)) return `${fiche(ctx)}/avenant/pdf?quel=fiche&ligne=${l.id}`;
  return lienPdfAvenant(cle, NOM_FICHE_4_JOINTE);
}

/** Contrat 2.11 allumé : chaque avenant accepté ou enregistré, avec ses pièces (jamais une seule ligne au hasard). */
async function avenantsRemis(
  ctx: ContexteEspace,
  dossierId: string,
): Promise<{
  items: ItemAvenant[];
  /** La version SIGNÉE (départ du premier avenant accepté), pour la ligne « contrat signé ». */
  versionSignee: string | null;
}> {
  const lignes = await avenantsAcceptes(dossierId);
  const sorties: ItemAvenant[] = [];
  for (const l of lignes) {
    const noms = nomsDesPieces(l.versionCible);
    const lienPdf = await lienPieceDeLaLigne(ctx, l.pdfCle, l.id, "avenant", noms.avenant);
    const vue = avenantAffiche(
      {
        statut: l.statut,
        accepteAt: l.accepteAt,
        enregistreAt: l.enregistreAt,
        versionDepart: l.versionDepart,
        versionCible: l.versionCible,
        preuve: l.preuve,
      },
      { espace: ctx.base, lienPdf },
    );
    if (!vue) continue;
    const lienContrat = await lienPieceDeLaLigne(
      ctx,
      cleContratDeLaLigne(dossierId, l),
      l.id,
      "contrat",
      noms.contrat,
    );
    sorties.push({
      id: l.id,
      vue,
      lienContrat,
      nomContrat: `le contrat ${l.versionCible}`,
      lienFiche: l.versionCible === "2.13" ? await lienFicheAcceptee(ctx, l) : null,
    });
  }
  // « Votre contrat en vigueur » : seulement sur le DERNIER avenant pris d'effet (le n° 2 remplace le n° 1).
  const dernier = sorties.findLastIndex((x) => x.vue.contratEnVigueur !== null);
  const items = sorties.map((x, i) =>
    i === dernier || x.vue.contratEnVigueur === null
      ? x
      : { ...x, vue: { ...x.vue, contratEnVigueur: null } },
  );
  return { items, versionSignee: lignes[0]?.versionDepart ?? null };
}

export interface PropsVueDocuments {
  readonly ctx: ContexteEspace;
  readonly dossierId: string;
  /** Dossier signé, hors mode restreint (`etatDeLaPage(statut) === "signe"`). */
  readonly sousContrat: boolean;
  readonly aContratSigne: boolean;
  /** `?photo=` de l'adresse : un retrait de photo qui n'a pas abouti (liste fermée côté bouton). */
  readonly echecPhoto?: string | undefined;
}

export async function VueDocuments({
  ctx,
  dossierId,
  sousContrat,
  aContratSigne,
  echecPhoto,
}: PropsVueDocuments): Promise<React.JSX.Element> {
  const espace = ctx.base;
  // L'avenant n'existe que pour un dossier signé ; la lecture est faite pour CE dossier,
  // résolu par le jeton (ou, en console, par l'identifiant de la fiche), jamais par un autre.
  const avenant = sousContrat ? await avenantActif(dossierId) : null;
  const statutAvenant = avenant?.statut;
  const avenantAccepte = statutAvenant === "accepte" || statutAvenant === "enregistre";
  const vueAvenant = avenant
    ? avenantAffiche(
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
          lienPdf: avenantAccepte
            ? await lienPdfDeLAvenant(ctx, avenant.pdfCle, avenant.versionCible)
            : null,
        },
      )
    : null;
  const enConsole = estConsole(ctx);
  // Contrat 2.11 allumé : TOUTES les pièces d'avenant remises (n° 1 à 4). Éteint : la ligne unique d'avant.
  const remis =
    sousContrat &&
    (contrat2_11Actif() ||
      avenant?.versionCible === "2.11" ||
      avenant?.versionCible === "2.12" ||
      avenant?.versionCible === "2.13")
      ? await avenantsRemis(ctx, dossierId)
      : null;
  const documents = documentsRemis({
    espace,
    sousContrat,
    contratSigneDisponible: aContratSigne,
    livretDisponible: (await lireLivret()) !== null,
    versionSignee: remis
      ? remis.versionSignee
      : avenant && avenantAccepte
        ? avenant.versionDepart
        : null,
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
        {remis
          ? remis.items.map((r) => (
              <li key={r.id} className="border-border bg-paper rounded-2xl border p-5">
                <h2 className="font-serif text-[22px] font-medium">{r.vue.titre}</h2>
                <p className="text-fg-soft mt-1 text-[16px] leading-relaxed">{r.vue.description}</p>
                {r.vue.href && r.vue.action ? (
                  <a href={r.vue.href} target="_blank" rel="noopener" className={`${LIEN} mt-1`}>
                    ↓ {r.vue.action}
                  </a>
                ) : null}
                {r.lienContrat ? (
                  <a href={r.lienContrat} target="_blank" rel="noopener" className={`${LIEN} mt-1`}>
                    ↓ Ouvrir {r.nomContrat} (PDF)
                  </a>
                ) : null}
                {r.lienFiche ? (
                  <a href={r.lienFiche} target="_blank" rel="noopener" className={`${LIEN} mt-1`}>
                    ↓ Ouvrir la fiche des commissions jointe (PDF)
                  </a>
                ) : null}
                {r.vue.preuve ? (
                  <p className="text-fg-soft mt-2 text-[15px] leading-relaxed">
                    Preuve d&apos;acceptation : accepté le{" "}
                    {jourEnLettres(jourParisDe(r.vue.preuve.date), true)}, empreinte du texte
                    accepté <span className="font-mono">{r.vue.preuve.empreinteTexteRempli}</span>.
                  </p>
                ) : null}
                {r.vue.contratEnVigueur ? (
                  <p className="text-fg-soft mt-2 text-[15px] leading-relaxed">
                    Votre contrat en vigueur est la version {r.vue.contratEnVigueur.version}, à
                    partir du {jourEnLettres(jourParisDe(r.vue.contratEnVigueur.date), true)}.
                  </p>
                ) : null}
              </li>
            ))
          : null}
        {!remis && vueAvenant && vueAvenant.statut !== "propose" ? (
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
                Preuve d&apos;acceptation : accepté le{" "}
                {jourEnLettres(jourParisDe(vueAvenant.preuve.date), true)}, empreinte du texte
                accepté <span className="font-mono">{vueAvenant.preuve.empreinteTexteRempli}</span>.
              </p>
            ) : null}
            {vueAvenant.contratEnVigueur ? (
              <p className="text-fg-soft mt-2 text-[15px] leading-relaxed">
                Votre contrat en vigueur est la version {vueAvenant.contratEnVigueur.version}, à
                partir du {jourEnLettres(jourParisDe(vueAvenant.contratEnVigueur.date), true)}.
              </p>
            ) : null}
          </li>
        ) : null}
      </ul>

      {await BoutonRetirerPhoto({ ctx, dossierId, sousContrat, echec: echecPhoto })}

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
