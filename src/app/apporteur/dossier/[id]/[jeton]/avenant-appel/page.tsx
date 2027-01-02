// L'avenant « option d'appel » (`option-appel-v1`) dans l'espace.
//
// `/apporteur/dossier/<apporteurId>/<jeton>/avenant-appel` : même garde de lien que `avenant-page/page.tsx`.
//   · interrupteur `equipe.avenant_appel` éteint, lien faux, dossier inconnu, retiré, résilié ou non « signé » → 404 ;
//   · aucune proposition (ou proposition retirée) → écran d'information, sans formulaire ;
//   · proposition en attente → le RÉSUMÉ des changements d'abord, puis le texte entier, deux cases NON cochées
//     (libellés exacts du texte), le bouton « J'accepte » et le lien discret « Je refuse » ;
//   · déjà répondu → l'état (accepté : en attente de l'e-mail de confirmation, ou en vigueur ; fin enregistrée).
// Formulaires HTML sans JavaScript (actions serveur) : aucun composant client. Largeur 360 px : le texte se replie,
// le tableau défile dans son propre cadre, jamais la page.

import type { Metadata } from "next";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import {
  LIBELLE_REFUS_AVENANT_APPEL,
  type RefusAvenantAppel,
} from "@/features/apporteurs-reseau/avenant-page/acceptation-appel";
import { lireAvenantPage } from "@/features/apporteurs-reseau/avenant-page/depot";
import {
  constaterNotificationAppel,
  lireNotifieAt,
} from "@/features/apporteurs-reseau/avenant-page/notification-appel";
import {
  avenantAppelActif,
  nonEligibiliteAvenantAppel,
} from "@/features/apporteurs-reseau/avenant-page/proposition-appel";
import {
  CASES_AVENANT_APPEL,
  VERSION_AVENANT_APPEL,
  resumeDesChangementsAppel,
  texteLisibleAppel,
} from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { dateHeureParis, etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";

import { Bandeau } from "../_v10/dernieres/Bandeau";
import { CadreMenu } from "../_v10/dernieres/CadreMenu";
import { EtatAvenantV10 } from "../_v10/dernieres/EtatAvenant";
import { Repli } from "../_v10/dernieres/Repli";
import { RetourBoutons } from "../_v10/dernieres/RetourBoutons";
import { aererTexte, ligneDuPoint, pointsDuResume } from "../_v10/dernieres/affichage";
import { CartesResume, EncadreMoinsFavorable } from "../_v10/dernieres/Cartes";
import { Bouclier, Combine, Contrat } from "../_v10/blocs/dessins";
import { ContratLisible } from "../ContratLisible";
import { Coquille, EcranEtat } from "../Coquille";
import { RetourEspace } from "../RetourEspace";
import { TexteAccepte } from "../TexteAccepte";
import { TEXTES } from "../textes";
import { accepterAvenantAppelAction, refuserAvenantAppelAction } from "./actions";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee, pageFermeeParLien } from "../_v10/dernieres/PageFermee";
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

const T_AVENANT_APPEL = {
  titre: "Avenant — Demandes reçues par votre page : option d'appel",
  facultatif:
    "Cet avenant est facultatif. Si vous le refusez, ou si vous ne répondez pas, votre contrat continue sans changement.",
  resumeTitre: "Ce qui change pour vous",
  texteTitre: "Le texte entier de l'avenant",
  aucun: "Aucun avenant ne vous est proposé pour le moment.",
  indisponible: LIBELLE_REFUS_AVENANT_APPEL.non_eligible,
  declinePastille: "Avenant refusé",
  declineTitre: "Vous avez refusé l'avenant",
  declineLigne:
    "C'est noté, et cela n'a aucune conséquence : votre contrat continue sans changement.",
  acceptePastille: "Avenant accepté",
  accepteTitre: "Vous avez accepté l'avenant",
  // `jour` vide : la date d'acceptation n'est pas en base, on ne la remplace par rien (ni tiret, ni date inventée).
  accepteAttente: (jour: string | null) =>
    `${jour ? `Accepté le ${jour}. ` : ""}Il prendra effet quand nous vous aurons envoyé l'e-mail de confirmation, avec sa copie.`,
  accepteEnVigueur: (jour: string | null, notifie: string) =>
    `${jour ? `Accepté le ${jour}. ` : ""}En vigueur depuis le ${notifie}, jour de l'e-mail de confirmation. Il s'applique aux demandes reçues après cet e-mail.`,
  finPastille: "Avenant terminé",
  finTitre: "Fin de l'avenant enregistrée",
  finLigne: (jour: string) =>
    `L'avenant ne s'applique plus aux demandes reçues à partir du ${jour}. Ce qui est déjà né garde ses effets.`,
  empreinte: "Empreinte SHA-256 du texte",
  proposeLe: "Proposé le",
  accepter: "J'accepte",
  refuser: "Je refuse",
  debit: "Trop de demandes. Réessayez dans quelques minutes.",
  panne: "Votre réponse n'a pas pu être enregistrée. Réessayez dans quelques minutes.",
  introuvable: "Ce lien ne fonctionne plus.",
} as const;

const T = T_AVENANT_APPEL;

/** Le motif de refus lu dans l'adresse : seulement un code de la liste fermée, jamais un texte libre. */
function messageDeRefus(brut: string | string[] | undefined): string | null {
  const code = Array.isArray(brut) ? brut[0] : brut;
  if (!code) return null;
  if (code in LIBELLE_REFUS_AVENANT_APPEL)
    return LIBELLE_REFUS_AVENANT_APPEL[code as RefusAvenantAppel];
  if (code === "debit") return T.debit;
  if (code === "panne") return T.panne;
  if (code === "introuvable") return T.introuvable;
  return null;
}

export default async function AvenantAppelPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  if (!(await avenantAppelActif())) return pageFermeeParLien(id, jeton, "documents");
  const dossier = await lireDossierOuAccueil(id, jeton);
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "documents");

  const ligne = await lireAvenantPage(dossier.id, VERSION_AVENANT_APPEL);
  const titre = TEXTES.bonjour(dossier.prenom);
  const styleB = espaceV10Pour(dossier.id);
  const dessus = {
    id: dossier.id,
    jeton,
    prenom: dossier.prenom,
    signeLe: dossier.signeParSocieteAt,
  };

  if (!ligne || (ligne.statut === "retire" && !ligne.accepteAt)) {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={T.titre}
          titre={T.aucun}
          ligne={T.facultatif}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat pastilleTexte={T.titre} titre={T.aucun} ligne={T.facultatif} />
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
  if (ligne.statut === "retire") {
    const fin = T.finLigne(ligne.retireAt ? jourEnLettres(jourParisDe(ligne.retireAt), true) : "—");
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={T.finPastille}
          titre={T.finTitre}
          ligne={fin}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat pastilleTexte={T.finPastille} titre={T.finTitre} ligne={fin} />
        <RetourEspace id={id} jeton={jeton} />
      </Coquille>
    );
  }
  if (ligne.statut === "accepte") {
    const notifie =
      lireNotifieAt(ligne.preuve) ?? (await constaterNotificationAppel(ligne.id).catch(() => null));
    const jour = ligne.accepteAt ? dateHeureParis(ligne.accepteAt) : null;
    const suite = notifie
      ? T.accepteEnVigueur(jour, jourEnLettres(jourParisDe(notifie), true))
      : T.accepteAttente(jour);
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="vert"
          pastille={T.acceptePastille}
          titre={T.accepteTitre}
          ligne={suite}
          dessin={<Bouclier />}
          relire={
            <TexteAccepte titre={T.texteTitre} texte={aererTexte(texteLisibleAppel(ligne.texte))} />
          }
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat pastilleTexte={T.acceptePastille} titre={T.accepteTitre} ligne={suite} succes />
        {espaceV10Pour(dossier.id) ? (
          <>
            <TexteAccepte titre={T.texteTitre} texte={texteLisibleAppel(ligne.texte)} />
            <RetourEspace id={id} jeton={jeton} />
          </>
        ) : null}
      </Coquille>
    );
  }

  // Proposition en attente : lisible ; acceptable seulement si la personne est encore éligible.
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: dossier.id },
    select: {
      id: true,
      statut: true,
      siren: true,
      signatureApporteur: true,
      signeParSocieteAt: true,
    },
  });
  if (!a || (await nonEligibiliteAvenantAppel(a)) !== null) {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={T.titre}
          titre={T.indisponible}
          ligne={T.facultatif}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat pastilleTexte={T.titre} titre={T.indisponible} ligne={T.facultatif} />
        <RetourEspace id={id} jeton={jeton} />
      </Coquille>
    );
  }

  const refus = messageDeRefus((await searchParams)?.refus);
  const resume = resumeDesChangementsAppel(ligne.texte);
  if (styleB) {
    const points = pointsDuResume(resume);
    return (
      <CadreMenu {...dessus} titre={T.titre}>
        <Bandeau id="avenant-appel-titre" titre={T.titre} dessin={<Combine />}>
          <p>{T.facultatif}</p>
        </Bandeau>
        <section aria-labelledby="avenant-appel-resume" className="sb-pile">
          <h2 id="avenant-appel-resume" className="font-extrabold">
            {T.resumeTitre}
          </h2>
          <CartesResume lignes={points.apporte} />
          <EncadreMoinsFavorable
            titre="Ce qui vous est moins favorable"
            lignes={points.moins.map(ligneDuPoint)}
          />
        </section>
        <Repli titre="Lire le résumé complet, avant de répondre">
          <ContratLisible
            texte={aererTexte(resume.replace(/^### Résumé des changements\n*/, ""))}
          />
        </Repli>
        <Repli titre={T.texteTitre}>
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
            aria-label={T.texteTitre}
            className="mt-3 max-h-[70vh] overflow-y-auto"
          >
            <ContratLisible texte={aererTexte(texteLisibleAppel(ligne.texte))} />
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
          {CASES_AVENANT_APPEL.map((c) => (
            <label key={c.cle}>
              <input type="checkbox" name="cases" value={c.cle} required className="mt-1" />
              <span>{c.texte}</span>
            </label>
          ))}
          <div className="sb-actions">
            <button
              type="submit"
              formMethod="post"
              formAction={accepterAvenantAppelAction}
              className="sb-bouton"
              data-ton="safran"
            >
              {T.accepter}
            </button>
            <button
              type="submit"
              formMethod="post"
              formNoValidate
              formAction={refuserAvenantAppelAction}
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
      <section aria-labelledby="avenant-appel-titre" className="min-w-0">
        <h1
          id="avenant-appel-titre"
          className="font-serif text-[24px] leading-tight font-medium tracking-tight break-words"
        >
          {T.titre}
        </h1>
        <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">{T.facultatif}</p>
      </section>

      <section aria-labelledby="avenant-appel-resume" className="mt-6 min-w-0">
        <h2 id="avenant-appel-resume" className="text-[19px] font-bold">
          {T.resumeTitre}
        </h2>
        <div className="bg-paper border-border mt-3 rounded-2xl border p-4 break-words">
          <ContratLisible texte={resume.replace(/^### Résumé des changements\n*/, "")} />
        </div>
      </section>

      <section aria-labelledby="avenant-appel-texte" className="mt-6 min-w-0">
        <h2 id="avenant-appel-texte" className="text-[19px] font-bold">
          {T.texteTitre}
        </h2>
        <dl className="bg-paper border-border mt-3 grid gap-2 rounded-2xl border p-4 text-[15px]">
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-fg-soft font-semibold">{T.proposeLe}</dt>
            <dd className="text-fg">{jourEnLettres(jourParisDe(ligne.proposeAt), true)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-fg-soft font-semibold">{T.empreinte}</dt>
            <dd className="text-fg mt-1 font-mono text-[13px] break-all">{ligne.texteSha256}</dd>
          </div>
        </dl>
        <div
          tabIndex={0}
          role="region"
          aria-label={T.texteTitre}
          className="bg-paper border-border focus-visible:outline-terracotta mt-3 max-h-[70vh] overflow-y-auto rounded-2xl border p-4 break-words focus-visible:outline-2"
        >
          <ContratLisible texte={texteLisibleAppel(ligne.texte)} />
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
        {CASES_AVENANT_APPEL.map((c) => (
          <label key={c.cle} className="flex items-start gap-3 text-[16px]">
            <input
              type="checkbox"
              name="cases"
              value={c.cle}
              required
              className="mt-1 h-6 w-6 shrink-0"
            />
            <span>{c.texte}</span>
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button
            type="submit"
            formMethod="post"
            formAction={accepterAvenantAppelAction}
            className="bg-terracotta text-paper focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-full px-6 text-[16px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {T.accepter}
          </button>
          <button
            type="submit"
            formMethod="post"
            formNoValidate
            formAction={refuserAvenantAppelAction}
            className="text-fg-soft focus-visible:outline-terracotta min-h-[44px] text-[15px] underline underline-offset-4 focus-visible:outline-2"
          >
            {T.refuser}
          </button>
        </div>
      </form>
    </Coquille>
  );
}
