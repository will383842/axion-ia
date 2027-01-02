// L'avenant « Demandes reçues par votre page » dans l'espace (E9a).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/avenant-page` : même garde de lien que `entreprises/page.tsx`.
//   · lien faux, dossier inconnu, retiré, résilié ou non « signé » → 404 neutre ;
//   · aucune proposition (ou proposition retirée) → écran d'information, sans formulaire ;
//   · proposition en attente → le texte intégral, la case, « Accepter l'avenant » et « Ne pas l'accepter » ;
//   · déjà répondu → l'état, sans formulaire.
// Facultatif, sans compte à rebours, sans e-mail : on y arrive depuis « Ma page web », jamais par un message.
// Formulaires HTML sans JavaScript (actions serveur) : aucun composant client.

import type { Metadata } from "next";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { lireAvenantPage } from "@/features/apporteurs-reseau/avenant-page/depot";
import { avenantPageEligible } from "@/features/apporteurs-reseau/avenant-page/eligibilite";
import {
  CASE_AVENANT_PAGE,
  LIBELLE_REFUS_AVENANT_PAGE,
  PHRASE_FACULTATIF_AVENANT_PAGE,
  type RefusAvenantPage,
} from "@/features/apporteurs-reseau/avenant-page/regles";
import { texteLisibleAvenantPage } from "@/features/apporteurs-reseau/avenant-page/texte";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { dateHeureParis, etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";

import { Bandeau } from "../_v10/dernieres/Bandeau";
import { CadreMenu } from "../_v10/dernieres/CadreMenu";
import { EtatAvenantV10 } from "../_v10/dernieres/EtatAvenant";
import { Repli } from "../_v10/dernieres/Repli";
import { RetourBoutons } from "../_v10/dernieres/RetourBoutons";
import { aererTexte } from "../_v10/dernieres/affichage";
import { Bouclier, Contrat, Enveloppe } from "../_v10/blocs/dessins";
import { ContratLisible } from "../ContratLisible";
import { Coquille, EcranEtat } from "../Coquille";
import { RetourEspace } from "../RetourEspace";
import { TexteAccepte } from "../TexteAccepte";
import { TEXTES } from "../textes";
import { accepterAvenantPageAction, declinerAvenantPageAction } from "./actions";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee } from "../_v10/dernieres/PageFermee";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Avenant facultatif — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const T = {
  titre: "Avenant — Demandes reçues par votre page",
  aucun: "Aucun avenant ne vous est proposé pour le moment.",
  declinePastille: "Avenant non accepté",
  declineTitre: "Vous n'avez pas accepté l'avenant",
  declineLigne:
    "C'est noté, et cela n'a aucune conséquence : votre page reste en ligne et votre contrat ne change pas.",
  acceptePastille: "Avenant accepté",
  accepteTitre: "Vous avez accepté l'avenant",
  indisponible: LIBELLE_REFUS_AVENANT_PAGE.non_eligible,
  empreinte: "Empreinte SHA-256 du texte",
  proposeLe: "Proposé le",
  accepter: "Accepter l'avenant",
  refuser: "Ne pas l'accepter",
  debit: "Trop de demandes. Réessayez dans quelques minutes.",
  panne: "Votre réponse n'a pas pu être enregistrée. Réessayez dans quelques minutes.",
  introuvable: "Ce lien ne fonctionne plus.",
} as const;

/** Le motif de refus lu dans l'adresse : seulement un code de la liste fermée, jamais un texte libre. */
function messageDeRefus(brut: string | string[] | undefined): string | null {
  const code = Array.isArray(brut) ? brut[0] : brut;
  if (!code) return null;
  if (code in LIBELLE_REFUS_AVENANT_PAGE)
    return LIBELLE_REFUS_AVENANT_PAGE[code as RefusAvenantPage];
  if (code === "debit") return T.debit;
  if (code === "panne") return T.panne;
  if (code === "introuvable") return T.introuvable;
  return null;
}

export default async function AvenantPagePage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const dossier = await lireDossierOuAccueil(id, jeton);
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "documents");

  const ligne = await lireAvenantPage(dossier.id);
  const titre = TEXTES.bonjour(dossier.prenom);
  const styleB = espaceV10Pour(dossier.id);
  const dessus = {
    id: dossier.id,
    jeton,
    prenom: dossier.prenom,
    signeLe: dossier.signeParSocieteAt,
  };

  if (!ligne || ligne.statut === "retire") {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={T.titre}
          titre={T.aucun}
          ligne={PHRASE_FACULTATIF_AVENANT_PAGE}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat pastilleTexte={T.titre} titre={T.aucun} ligne={PHRASE_FACULTATIF_AVENANT_PAGE} />
        <RetourEspace id={id} jeton={jeton} />
      </Coquille>
    );
  }
  if (ligne.statut === "decline") {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={T.declinePastille}
          titre={T.declineTitre}
          ligne={T.declineLigne}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat
          pastilleTexte={T.declinePastille}
          titre={T.declineTitre}
          ligne={T.declineLigne}
        />
      </Coquille>
    );
  }
  if (ligne.statut === "accepte") {
    const recu = ligne.accepteAt
      ? `Accepté le ${dateHeureParis(ligne.accepteAt)}.`
      : "Votre acceptation est enregistrée.";
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="vert"
          pastille={T.acceptePastille}
          titre={T.accepteTitre}
          ligne={recu}
          dessin={<Bouclier />}
          relire={
            <TexteAccepte
              titre={T.titre}
              texte={aererTexte(texteLisibleAvenantPage(ligne.texte))}
            />
          }
          relireTitre="Relire mon accord"
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat pastilleTexte={T.acceptePastille} titre={T.accepteTitre} ligne={recu} succes />
        {espaceV10Pour(dossier.id) ? (
          <>
            <TexteAccepte titre={T.titre} texte={texteLisibleAvenantPage(ligne.texte)} />
            <RetourEspace id={id} jeton={jeton} />
          </>
        ) : null}
      </Coquille>
    );
  }

  // Proposition en attente : la personne peut la lire ; elle ne peut l'accepter que si elle est encore éligible.
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: dossier.id },
    select: { id: true, statut: true, signatureApporteur: true },
  });
  if (!a || !(await avenantPageEligible(a))) {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={T.titre}
          titre={T.indisponible}
          ligne={PHRASE_FACULTATIF_AVENANT_PAGE}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat
          pastilleTexte={T.titre}
          titre={T.indisponible}
          ligne={PHRASE_FACULTATIF_AVENANT_PAGE}
        />
        <RetourEspace id={id} jeton={jeton} />
      </Coquille>
    );
  }

  const refus = messageDeRefus((await searchParams)?.refus);
  if (styleB) {
    return (
      <CadreMenu {...dessus} titre={T.titre}>
        <Bandeau id="avenant-page-titre" titre={T.titre} dessin={<Enveloppe />}>
          <p>{PHRASE_FACULTATIF_AVENANT_PAGE}</p>
        </Bandeau>
        <Repli titre="Lire le texte complet" ouvert>
          <dl className="grid gap-2">
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-semibold">{T.proposeLe}</dt>
              <dd>{jourEnLettres(jourParisDe(ligne.proposeAt), true)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="font-semibold">{T.empreinte}</dt>
              <dd className="font-mono break-all">{ligne.texteSha256}</dd>
            </div>
          </dl>
          <div
            tabIndex={0}
            role="region"
            aria-label={T.titre}
            className="mt-3 max-h-[60vh] overflow-y-auto"
          >
            <ContratLisible texte={aererTexte(texteLisibleAvenantPage(ligne.texte))} />
          </div>
        </Repli>
        <form className="sb-reponse">
          <input type="hidden" name="id" value={dossier.id} />
          <input type="hidden" name="jeton" value={jeton} />
          <input type="hidden" name="empreinteLue" value={ligne.texteSha256} />
          {refus ? (
            <p role="alert" className="sb-alerte font-bold">
              {refus}
            </p>
          ) : null}
          <label>
            <input type="checkbox" name="cases" value={CASE_AVENANT_PAGE.cle} className="mt-1" />
            <span>{CASE_AVENANT_PAGE.texte}</span>
          </label>
          <div className="sb-actions">
            <button
              type="submit"
              formMethod="post"
              formAction={accepterAvenantPageAction}
              className="sb-bouton"
              data-ton="safran"
            >
              {T.accepter}
            </button>
            <button
              type="submit"
              formMethod="post"
              formAction={declinerAvenantPageAction}
              className="sb-bouton"
              data-ton="bord"
            >
              {T.refuser}
            </button>
          </div>
        </form>
        <RetourBoutons id={id} jeton={jeton} />
      </CadreMenu>
    );
  }
  return (
    <Coquille titre={titre} styleB={styleB}>
      <section aria-labelledby="avenant-page-titre">
        <h1
          id="avenant-page-titre"
          className="font-serif text-[26px] leading-tight font-medium tracking-tight"
        >
          {T.titre}
        </h1>
        <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">
          {PHRASE_FACULTATIF_AVENANT_PAGE}
        </p>
        <dl className="bg-paper border-border mt-5 grid gap-2 rounded-2xl border p-4 text-[15px]">
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-fg-soft font-semibold">{T.proposeLe}</dt>
            <dd className="text-fg">{jourEnLettres(jourParisDe(ligne.proposeAt), true)}</dd>
          </div>
          <div>
            <dt className="text-fg-soft font-semibold">{T.empreinte}</dt>
            <dd className="text-fg mt-1 font-mono text-[13px] break-all">{ligne.texteSha256}</dd>
          </div>
        </dl>
      </section>

      <section aria-label={T.titre} className="mt-6">
        <div
          tabIndex={0}
          role="region"
          aria-label={T.titre}
          className="bg-paper border-border focus-visible:outline-terracotta max-h-[60vh] overflow-y-auto rounded-2xl border p-4 focus-visible:outline-2"
        >
          <ContratLisible texte={texteLisibleAvenantPage(ligne.texte)} />
        </div>
      </section>

      <form className="mt-6 grid gap-4">
        <input type="hidden" name="id" value={dossier.id} />
        <input type="hidden" name="jeton" value={jeton} />
        <input type="hidden" name="empreinteLue" value={ligne.texteSha256} />
        {refus ? (
          <p role="alert" className="bg-sand rounded-2xl p-4 text-[16px] font-semibold">
            {refus}
          </p>
        ) : null}
        <label className="flex items-start gap-3 text-[16px]">
          <input
            type="checkbox"
            name="cases"
            value={CASE_AVENANT_PAGE.cle}
            className="mt-1 h-6 w-6 shrink-0"
          />
          <span>{CASE_AVENANT_PAGE.texte}</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            formMethod="post"
            formAction={accepterAvenantPageAction}
            className="bg-terracotta text-paper focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-full px-6 text-[16px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {T.accepter}
          </button>
          <button
            type="submit"
            formMethod="post"
            formAction={declinerAvenantPageAction}
            className="border-border-strong text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-full border px-6 text-[16px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {T.refuser}
          </button>
        </div>
      </form>
    </Coquille>
  );
}
