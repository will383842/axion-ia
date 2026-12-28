"use client";
// use-client: useActionState (le refus s'affiche à côté du geste, la saisie est gardée).

// Dépublier, remplacer, suspendre, reprendre. Une case à cocher confirme chaque geste, et le
// serveur la revérifie, avec le rôle et les réglages.

import { useActionState } from "react";

import {
  depublierChallengeAction,
  remplacerChallengeAction,
  reprendreChallengeAction,
  suspendreChallengeAction,
  type EtatGesteChallenge,
} from "@/features/apporteurs-reseau/actions-challenges-console";

const GESTES = {
  depublier: {
    action: (p: EtatGesteChallenge, fd: FormData) => depublierChallengeAction(p, fd),
    titre: "Dépublier",
    explication:
      "Le challenge revient en brouillon : les apporteurs ne le voient pas, rien ne part.",
    confirmation: "Je confirme le retour en brouillon.",
    bouton: "Dépublier le challenge",
  },
  remplacer: {
    action: (p: EtatGesteChallenge, fd: FormData) => remplacerChallengeAction(p, fd),
    titre: "Remplacer",
    explication:
      "L'ancien revient en brouillon et un nouveau brouillon prérempli est créé. Rien n'est supprimé.",
    confirmation: "Je confirme le remplacement.",
    bouton: "Remplacer le challenge",
  },
  suspendre: {
    action: (p: EtatGesteChallenge, fd: FormData) => suspendreChallengeAction(p, fd),
    titre: "Suspendre (erreur sur un challenge annoncé)",
    explication:
      "Ce qui a été facturé et payé en entier au plus tard aujourd'hui compte et reste dû. Ce qui est facturé ou payé après ne compte pas. Exemple : il faut deux Journées. Deux payées avant : la prime est due. Une payée avant, l'autre après : pas de prime. Les commissions habituelles ne changent pas. Aucun autre challenge de même niveau ne peut le remplacer sur cette période ; les mois suivants continuent comme prévu. Les apporteurs lisent que le challenge est suspendu, jamais la raison. Plus aucune nouvelle annonce ne part, sauf les e-mails déjà en file, pendant une heure au plus.",
    confirmation: "Je confirme la suspension.",
    bouton: "Suspendre le challenge",
  },
  reprendre: {
    action: (p: EtatGesteChallenge, fd: FormData) => reprendreChallengeAction(p, fd),
    titre: "Reprendre",
    explication:
      "Les ventes de toute la période comptent de nouveau. Une prime nouvelle n'est créée que si le délai de constat du challenge est encore ouvert. Une annonce annulée ne repart pas seule : à vous de la décider de nouveau.",
    confirmation: "Je confirme la reprise.",
    bouton: "Reprendre le challenge",
  },
} as const;

type Etat = { etat: "initial" } | { etat: "erreur"; message: string; raison: string };

export function GesteChallenge({
  geste,
  id,
  version,
}: {
  geste: keyof typeof GESTES;
  id: string;
  version: string;
}) {
  const g = GESTES[geste];
  const [etat, action, enCours] = useActionState<Etat, FormData>(
    async (_prev, fd) => {
      const r: EtatGesteChallenge = await g.action({ etat: "initial" }, fd);
      return r.etat === "erreur"
        ? { ...r, raison: String(fd.get("raison") ?? "") }
        : { etat: "initial" };
    },
    { etat: "initial" },
  );
  return (
    <form action={action} className="flex min-w-0 flex-col gap-[var(--space-admin-2)]">
      <h3 className="font-semibold">{g.titre}</h3>
      <p>{g.explication}</p>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      {etat.etat === "erreur" ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {etat.message}
        </p>
      ) : null}
      {geste === "suspendre" ? (
        <label className="flex flex-col gap-1">
          <span>Raison (n&apos;écrivez aucun nom)</span>
          <textarea
            name="raison"
            required
            maxLength={300}
            rows={3}
            defaultValue={etat.etat === "erreur" ? etat.raison : ""}
            className="w-full min-w-0 rounded border px-2 py-2"
          />
        </label>
      ) : null}
      <label className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" name="confirmer" value="oui" required className="h-5 w-5 shrink-0" />
        <span>{g.confirmation}</span>
      </label>
      <div>
        <button type="submit" disabled={enCours} className="admin-button min-h-[44px]">
          {enCours ? "Un instant…" : g.bouton}
        </button>
      </div>
    </form>
  );
}
