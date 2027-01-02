// VUE « CHALLENGE » (plan ACCES-ESPACE-APPORTEUR, lot 5 ; affiche : plan challenge-affiche, B3).
//
// L'AFFICHE du challenge en cours, puis, dès le 20, celle du challenge à venir sous l'intertitre
// « À venir ». Partagée entre l'espace de l'apporteur et la vue administrateur (lecture seule).
// Mode `apporteur` : liens vers le règlement et la page A4. Mode `console` : les liens (qui
// portent le jeton) deviennent des `LienInerte`. Composant SERVEUR, aucune donnée d'apporteur.

import { Fragment } from "react";

import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { LIBELLES_AFFICHE } from "@/features/apporteurs-reseau/challenge-affiche-libelles";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { regleProprePourChacun } from "@/features/apporteurs-reseau/challenge-niveaux";
import { periodeDeLaPersonne } from "@/features/apporteurs-reseau/challenge-periode-personne";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { prisma } from "@/lib/prisma";

import { LienReglementsPasses, type AfficheEspace } from "../challenge/EncartChallenge";

import { AfficheChallenge, type LiensAffiche } from "./AfficheChallenge";
import { estConsole, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

/** « Mise à jour en cours » : la période de la personne ne se lit pas. */
export const MAJ_EN_COURS = "Mise à jour en cours. Revenez un peu plus tard.";

const premierDit = (t: string) => t.replace(/\b1er\b/g, "1ᵉʳ");

/** « du 12 mars au 20 juin 2031 » ; l'année du début n'est dite que si elle diffère. */
const duAu = (debutLe: string, finLe: string): string =>
  premierDit(
    `du ${jourEnLettres(debutLe, debutLe.slice(0, 4) !== finLe.slice(0, 4))} au ${jourEnLettres(finLe, true)}`,
  );

/** La suite de « Premiers pas » quand des challenges sont réservés à qui l'a fini. */
const S = {
  prochain: (le: string) =>
    premierDit(`Votre prochain challenge s'ouvre le ${jourEnLettres(le, true)}.`),
  autresApres: (jours: number) => `Les autres challenges commencent après vos ${jours} jours.`,
  termine: "Premiers pas est terminé. Vous gardez les primes déjà gagnées.",
  unSeul: "Une Journée IA compte dans un seul challenge.",
  aucun: "Aucun challenge en ce moment. Vos commissions continuent à chaque vente.",
  titre: "La suite de Premiers pas",
} as const;

/** Jours après la fin de « Premiers pas » pendant lesquels elle reste dite. */
const JOURS_APRES_LA_FIN = 120;

/** Ce que l'espace dit de la suite de « Premiers pas », à qui est concerné. */
export interface SuiteDePremiersPas {
  phrases: string[];
  /** Les réservés ouverts pour elle aujourd'hui, une fois « Premiers pas » terminé. */
  nouveaux: { id: string; titre: string; debutLe: string; finLe: string }[];
  /** La phrase « Aucun challenge en ce moment » est écrite : l'écran ne la redit pas. */
  aucun?: true;
}

/**
 * Avant, pendant, après : rien tant qu'aucun challenge réservé n'a été publié, ni pour qui n'a pas de
 * « Premiers pas ». Seulement des dates et des titres : aucun montant, aucun nombre de ventes. Panne : `null`
 * (la lecture des challenges, elle, dit « Mise à jour en cours »).
 */
export async function lireSuiteDePremiersPas(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<SuiteDePremiersPas | null> {
  if (!challengesEspaceActifs() || !challengesPaliersActifs()) return null;
  try {
    const aujourdhui = jourParisDe(maintenant);
    const reserves = (
      await prisma.challengeApporteur.findMany({
        where: {
          reserveApresId: { not: null },
          publieAt: { not: null },
          statut: { in: ["publie", "archive"] },
        },
        orderBy: { debutLe: "desc" },
        select: {
          id: true,
          titre: true,
          reserveApresId: true,
          statut: true,
          suspenduLe: true,
          finLe: true,
        },
        take: 60,
      })
    ).filter((c) => c.reserveApresId);
    const referenceId = reserves[0]?.reserveApresId;
    if (!referenceId) return null;
    const premiers = await periodeDeLaPersonne(referenceId, apporteurId);
    if (!premiers) return null;

    const enJour = (d: Date) => d.toISOString().slice(0, 10);
    const miens = (
      await Promise.all(
        reserves
          .filter((c) => c.statut === "publie" && !c.suspenduLe && enJour(c.finLe) >= aujourdhui)
          .map(async (c) => {
            const p = await periodeDeLaPersonne(c.id, apporteurId);
            return p ? { id: c.id, titre: c.titre, debutLe: p.debutLe, finLe: p.finLe } : null;
          }),
      )
    )
      .filter((c) => c !== null)
      .sort((a, b) => a.debutLe.localeCompare(b.debutLe));
    const leJour = new Date(`${aujourdhui}T00:00:00.000Z`);
    const ouvertATous = (
      await prisma.challengeApporteur.findMany({
        where: {
          statut: "publie",
          suspenduLe: null,
          reserveApresId: null,
          debutLe: { lte: leJour },
          finLe: { gte: leJour },
        },
        select: { niveau: true, reserveApresId: true },
      })
    ).some((c) => !c.reserveApresId && !regleProprePourChacun(c));

    if (aujourdhui <= premiers.finLe) {
      const prochain = miens.find((c) => c.debutLe > aujourdhui);
      const reference = await prisma.challengeApporteur.findUnique({
        where: { id: referenceId },
        select: { dureeIndividuelleJours: true },
      });
      const jours = reference?.dureeIndividuelleJours;
      const phrases = [
        ...(prochain ? [S.prochain(prochain.debutLe)] : []),
        ...(!ouvertATous && jours ? [S.autresApres(jours)] : []),
      ];
      return phrases.length ? { phrases, nouveaux: [] } : null;
    }

    const recent = premiers.finLe >= ilYA(aujourdhui, JOURS_APRES_LA_FIN);
    const nouveaux = miens.filter((c) => c.debutLe <= aujourdhui);
    const aucun = nouveaux.length === 0 && !ouvertATous;
    const phrases = [...(recent ? [S.termine] : []), ...(aucun ? [S.aucun] : [])];
    if (phrases.length === 0 && nouveaux.length === 0) return null;
    return { phrases, nouveaux, ...(aucun ? { aucun: true as const } : {}) };
  } catch {
    return null;
  }
}

/** Le jour « AAAA-MM-JJ » situé `nb` jours avant `jour`. */
function ilYA(jour: string, nb: number): string {
  const d = new Date(`${jour}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - nb);
  return d.toISOString().slice(0, 10);
}

/** La suite de « Premiers pas » : des phrases et des dates, jamais un montant. Rien à dire : rien. */
export function SuitePremiersPas({ suite }: { suite: SuiteDePremiersPas | null }) {
  if (!suite) return null;
  return (
    <section
      aria-label={S.titre}
      data-suite-premiers-pas=""
      className="border-border bg-paper mt-4 grid gap-2 rounded-2xl border p-5 text-[18px] leading-relaxed"
    >
      {suite.phrases.map((p) => (
        <p key={p} className="font-bold">
          {p}
        </p>
      ))}
      {suite.nouveaux.map((n) => (
        <p key={n.id}>
          <b className="block">{n.titre}</b>
          {duAu(n.debutLe, n.finLe)}
        </p>
      ))}
      {suite.nouveaux.length > 0 ? <p>{S.unSeul}</p> : null}
    </section>
  );
}

function afficher(ctx: ContexteEspace, v: VueEncartChallenge, idTitre: string): React.JSX.Element {
  // Suspendu : la mention, aucune affiche (elle promettrait un montant).
  if (v.suspendu) {
    const p = phrasesDeLEncart(v);
    return (
      <section
        aria-labelledby={idTitre}
        className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed"
      >
        <h2 id={idTitre} className="font-serif text-[22px] font-medium">
          {v.titre}
        </h2>
        <p className="text-fg-soft mt-2">{p.principale}</p>
        {estConsole(ctx) ? null : (
          <a
            href={`${ctx.base}/challenge/reglement/${v.id}`}
            className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4"
          >
            Lire le règlement →
          </a>
        )}
      </section>
    );
  }
  const liens: LiensAffiche = estConsole(ctx)
    ? { reglement: null, a4: null }
    : {
        reglement: `${ctx.base}/challenge/reglement/${v.id}`,
        a4: `${ctx.base}/challenge/affiche/${v.id}`,
        pdf: `${ctx.base}/challenge/affiche/${v.id}/pdf`,
      };
  return <AfficheChallenge modele={modeleAffiche(v)} liens={liens} idTitre={idTitre} />;
}

export function VueChallenge({
  ctx,
  affiche,
  autreMontre = false,
}: {
  ctx: ContexteEspace;
  affiche: AfficheEspace | null;
  /** Un challenge est déjà montré au-dessus (« Premiers pas ») : ne pas écrire qu'il n'y en a aucun. */
  autreMontre?: boolean;
}): React.JSX.Element {
  const enCours = affiche?.enCours ?? null;
  const aVenir = affiche?.aVenir ?? null;
  return (
    <>
      {enCours
        ? [enCours, ...(enCours.autres ?? [])].map((v, i) => (
            <Fragment key={v.id}>
              {afficher(ctx, v, i === 0 ? "titre-challenge" : `titre-challenge-${i + 1}`)}
            </Fragment>
          ))
        : null}
      {aVenir ? (
        <div className="mt-8">
          <p className="font-serif text-[22px] font-medium">{LIBELLES_AFFICHE.avenir}</p>
          {[aVenir, ...(aVenir.suivants ?? [])].map((v, i) => (
            <Fragment key={v.id}>
              {afficher(ctx, v, i === 0 ? "titre-challenge-avenir" : `titre-challenge-avenir-${i}`)}
            </Fragment>
          ))}
        </div>
      ) : null}
      {affiche?.indisponible ? (
        <p className="text-fg-soft mt-4 text-[16px]">
          {affiche.majEnCours ? MAJ_EN_COURS : LIBELLES_AFFICHE.indisponible}
        </p>
      ) : !enCours && !aVenir && !autreMontre ? (
        <p className="text-fg-soft mt-4 text-[16px]">{LIBELLES_AFFICHE.aucun}</p>
      ) : null}
      {estConsole(ctx) ? (
        challengesEspaceActifs() ? (
          <p className="mt-3 min-h-[48px] text-[17px] font-bold">
            <LienInerte texte="Règlements des challenges passés →" />
          </p>
        ) : null
      ) : (
        <LienReglementsPasses id={ctx.id} jeton={ctx.jeton} />
      )}
    </>
  );
}
