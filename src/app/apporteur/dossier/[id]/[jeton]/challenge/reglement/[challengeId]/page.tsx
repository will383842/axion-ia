// Le règlement DU challenge demandé (identifiant UUID dans l'adresse : l'encart et le règlement
// visent le même challenge), tel qu'il a été publié (texte figé, rendu en texte brut).
// Réservé à un apporteur SIGNÉ avec un lien personnel valide, hors mode restreint. Tout autre cas
// (jeton faux, ancien jeton, fiche non signée, mode restreint, lien d'exemple, interrupteur
// éteint, identifiant invalide, challenge introuvable ou jamais en vigueur) : 404 neutre. Aucune donnée d'apporteur n'est lue.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  etatAcceptation,
  type EtatAcceptation,
} from "@/features/apporteurs-reseau/acceptation-reglement";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { lireReglementChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { periodeDeLaPersonne } from "@/features/apporteurs-reseau/challenge-periode-personne";
import { MENTION_SUSPENDU } from "@/features/apporteurs-reseau/challenge-encart";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { prisma } from "@/lib/prisma";

import { jourEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { CorpsB } from "../../../_communs/CorpsB";
import { ReglementTexte } from "../ReglementTexte";
import { premierDuMois, TEXTES_CHALLENGE_V10 as TC } from "../../../_v10/textes-v10/challenge";
import { Coquille } from "../../../Coquille";
import { EspaceCadre } from "../../../EspaceCadre";
import { accepterReglementAction } from "../../actions";
import { reserveAvantSignature } from "../../../_v10/dernieres/reserve-avant-signature";
import { pageFermee, pageFermeeParLien } from "../../../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Règlement — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
};

interface PageProps {
  params: Promise<{ id: string; jeton: string; challengeId: string }>;
  searchParams?: Promise<{ refus?: string }>;
}

const REFUS: Record<string, string> = {
  case: "Cochez la case avant d'accepter.",
  attente: "Trop de demandes. Réessayez dans quelques minutes.",
  change: "Le règlement a changé : relisez-le avant d'accepter.",
  emprunt: "Seul l'apporteur peut accepter ce règlement, depuis son lien personnel.",
  panne: "Nous n'avons pas pu enregistrer votre accord. Réessayez dans quelques minutes.",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const jourFr = (j: string): string => {
  const [a, m, d] = j.split("-");
  return `${d}/${m}/${a}`;
};

async function aUnePrime(apporteurId: string, challengeId: string): Promise<boolean> {
  if (!challengesPaliersActifs()) return false;
  try {
    const p = await prisma.challengePrime.findFirst({
      where: { apporteurId, challengeId, statut: { in: ["a_valider", "validee", "a_reprendre"] } },
      select: { id: true },
    });
    return p !== null;
  } catch {
    return false;
  }
}

const RESERVE = "Réservé aux apporteurs qui ont fini Premiers pas.";

/** Le bandeau d'un challenge réservé : sa date à elle, « pas ouvert », ou la panne. Le texte reste lisible. */
async function bandeauReserve(
  apporteurId: string,
  challengeId: string,
): Promise<{ texte: string; ouvert: boolean }> {
  try {
    const p = await periodeDeLaPersonne(challengeId, apporteurId);
    return p
      ? {
          texte: `${RESERVE} Pour vous, il s'ouvre le ${premierDuMois(jourEnLettres(p.debutLe, true))}.`,
          ouvert: true,
        }
      : { texte: `${RESERVE} Il ne vous est pas ouvert.`, ouvert: false };
  } catch {
    return { texte: `${RESERVE} ${TC.indisponible}`, ouvert: false };
  }
}

export default async function ReglementChallengePage({ params, searchParams }: PageProps) {
  const { id, jeton, challengeId } = await params;
  if (!challengesEspaceActifs()) return pageFermeeParLien(id, jeton, "challenge");
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) notFound();
  if (!UUID.test(challengeId)) return pageFermeeParLien(id, jeton, "challenge");
  const dossier = await lireDossierOuAccueil(id, jeton);
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier) notFound();
  // Contrat fini avec une prime à lui sur CE challenge : le texte qui la fonde reste lisible, sans rien d'autre.
  const enLecture =
    dossier.restreint === true &&
    dossier.statut === "resilie" &&
    (await aUnePrime(dossier.id, challengeId));
  if (!enLecture && (dossier.restreint || etatDeLaPage(dossier.statut) !== "signe"))
    return pageFermee(jeton, dossier, "challenge");
  let vue = null;
  try {
    vue = await lireReglementChallenge(challengeId, jourParis(new Date()));
  } catch {
    notFound();
  }
  if (!vue) return pageFermee(jeton, dossier, "challenge");
  // Une panne de cette lecture ne masque jamais le règlement. Contrat fini : aucun accord en ligne.
  const bandeau = vue.reserve ? await bandeauReserve(dossier.id, challengeId) : null;
  // Pas ouvert à cette personne : aucun accord ne lui est demandé, sauf si une prime à elle y attend.
  const sansAccord = !!bandeau && !bandeau.ouvert && !(await aUnePrime(dossier.id, challengeId));
  const acceptation: EtatAcceptation =
    enLecture || sansAccord
      ? { demandee: false }
      : await etatAcceptation(challengeId, dossier.id).catch(() => ({ demandee: false }) as const);
  const refus = acceptation.demandee ? REFUS[(await searchParams)?.refus ?? ""] : undefined;
  // Un challenge archivé APRÈS son dernier jour (rangement) n'a pas été arrêté : sa période est
  // terminée. Corrigé derrière le réglage des challenges 2027 ; éteint, rien ne change.
  const rangeApresLaFin =
    challengesPaliersActifs() && vue.arreteLe !== null && vue.arreteLe > vue.finLe;
  const contenu = (
    <>
      {rangeApresLaFin ? (
        <p className="text-fg-soft mt-3 text-[17px]">Période terminée le {jourFr(vue.finLe)}</p>
      ) : vue.arreteLe ? (
        <p className="text-fg-soft mt-3 text-[17px]">Challenge arrêté le {jourFr(vue.arreteLe)}</p>
      ) : null}
      {bandeau ? (
        <p
          data-reserve=""
          className="bg-paper border-border mt-3 rounded-2xl border p-4 text-[18px] font-bold"
        >
          {bandeau.texte}
        </p>
      ) : null}
      {vue.suspendu ? <p className="text-fg-soft mt-3 text-[17px]">{MENTION_SUSPENDU}</p> : null}
      <div className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed whitespace-pre-line">
        {espaceV10Pour(dossier.id) ? <ReglementTexte texte={vue.reglement} /> : vue.reglement}
      </div>
      {acceptation.demandee ? (
        <section
          id="accord"
          className="border-border bg-paper mt-5 scroll-mt-6 rounded-2xl border p-5 text-[17px] leading-relaxed"
        >
          {acceptation.accepteLe ? (
            <p className="font-bold">
              Vous avez accepté ce règlement le {jourFr(jourParis(acceptation.accepteLe))}.
            </p>
          ) : (
            <form action={accepterReglementAction}>
              <p>
                Votre participation reste libre. Nous vous demandons d&apos;accepter ce règlement
                avant tout versement d&apos;une prime.
              </p>
              {refus ? (
                <p role="alert" className="text-terracotta-deep mt-3 font-bold">
                  {refus}
                </p>
              ) : null}
              <input type="hidden" name="id" value={dossier.id} />
              <input type="hidden" name="jeton" value={jeton} />
              <input type="hidden" name="challengeId" value={challengeId} />
              <input type="hidden" name="empreinte" value={acceptation.empreinte} />
              <label className="mt-3 flex min-h-[48px] items-center gap-3">
                <input type="checkbox" name="accepte" value="oui" required className="size-6" />
                <span>J&apos;ai lu ce règlement et je l&apos;accepte.</span>
              </label>
              <button
                type="submit"
                className="bg-terracotta-deep text-paper mt-3 min-h-[48px] w-full rounded-xl px-5 font-bold sm:w-auto"
              >
                Accepter le règlement
              </button>
            </form>
          )}
        </section>
      ) : null}
      <a
        href={`/apporteur/dossier/${dossier.id}/${jeton}`}
        className="text-terracotta-deep mt-5 inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4"
      >
        ← {espaceV10Pour(dossier.id) ? "Retour à l'accueil" : "Retour à mon espace"}
      </a>
    </>
  );
  // Sans le menu de l'espace : ses pages sont fermées à un contrat fini.
  if (enLecture)
    return (
      <Coquille styleB={espaceV10Pour(dossier.id)}>
        <h1 className="font-serif text-[26px] font-medium">{vue.titre}</h1>
        {contenu}
      </Coquille>
    );
  return (
    <EspaceCadre
      actif="challenge"
      base={`/apporteur/dossier/${dossier.id}/${jeton}`}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={vue.titre}
      bandeau={{}}
    >
      <CorpsB v10={espaceV10Pour(dossier.id)}>{contenu}</CorpsB>
    </EspaceCadre>
  );
}
