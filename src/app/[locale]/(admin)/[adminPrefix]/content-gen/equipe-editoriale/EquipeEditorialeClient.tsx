"use client";
// use-client: pilotage interactif (état du formulaire, transitions, appels d'actions serveur).

import { useState, useTransition } from "react";
import {
  definirMarcheEquipe,
  definirQuotasEquipe,
  publierArticleEquipe,
  renvoyerArticleEquipe,
  type ArticleARelire,
} from "@/server/actions/content-gen/equipe-editoriale";

import {
  rejeterRefusReecriture,
  validerRefusReecriture,
} from "@/server/actions/content-gen/refus-reecriture";
import type { RefusALister } from "@/server/content-gen/quality/refus-reecriture-io";
import { montantUsd } from "@/lib/montant-usd";

type RefusSerialise = Omit<RefusALister, "creeAt"> & { creeAt: string };
type ArticleSerialise = Omit<ArticleARelire, "creeLe"> & { creeLe: string };

interface Props {
  adminPrefix: string;
  /** Marche / arrêt : administrateurs seulement (l'action serveur refuse aussi l'éditeur). */
  peutRegler: boolean;
  etat: { active: boolean; variable: boolean; console: boolean; raison?: string };
  quotas: { articlesMaxJour: number; majMaxJour: number };
  aRelire: ReadonlyArray<ArticleSerialise>;
  refus: ReadonlyArray<RefusSerialise>;
  delais?: {
    medianeHeures30j: number | null;
    articles: ReadonlyArray<{
      id: string;
      titre: string;
      publieLe: string;
      delaiHeures: number | null;
    }>;
  } | null;
}

function libelleDelai(h: number | null): string {
  if (h === null) return "pas encore vu indexé";
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} j`;
}

export function EquipeEditorialeClient({
  adminPrefix,
  peutRegler,
  etat,
  quotas,
  aRelire,
  refus,
  delais,
}: Props) {
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [articles, setArticles] = useState(String(quotas.articlesMaxJour));
  const [maj, setMaj] = useState(String(quotas.majMaxJour));
  const [refusTranches, setRefusTranches] = useState<string[]>([]);
  const refusVisibles = refus.filter((r) => !refusTranches.includes(r.id));

  const agir = (fn: () => Promise<unknown>, ok: string) =>
    demarrer(async () => {
      try {
        const res = await fn();
        // Refus renvoyé (ex. note sous le seuil) : on l'affiche, on n'annonce pas de succès.
        if (res && typeof res === "object" && (res as { ok?: unknown }).ok === false) {
          setMessage(`Refusé : ${(res as { message?: string }).message ?? "refus"}`);
          return;
        }
        setMessage(ok);
      } catch (e) {
        setMessage(`Échec : ${e instanceof Error ? e.message : "erreur inconnue"}`);
      }
    });

  return (
    <div className="space-y-8 p-6">
      <h1 className="text-2xl font-semibold">Équipe éditoriale</h1>
      <p className="text-sm">
        Rapports et pistes de l’équipe :{" "}
        <a className="underline" href={`/fr/${adminPrefix}/content-gen/pilotage?onglet=equipe`}>
          Visibilité › Équipe
        </a>
      </p>
      {message && (
        <p role="status" className="rounded border p-3 text-sm">
          {message}
        </p>
      )}

      <section aria-labelledby="etat" className="space-y-2 rounded border p-4">
        <h2 id="etat" className="text-lg font-medium">
          État
        </h2>
        <p>
          <strong>{etat.active ? "En marche" : "Arrêtée"}</strong>
          {etat.raison ? ` — ${etat.raison}` : ""}
        </p>
        <p className="text-sm">
          Variable serveur : {etat.variable ? "allumée" : "éteinte"} · Réglage console :{" "}
          {etat.console ? "marche" : "arrêt"}
        </p>
        {peutRegler ? (
          <button
            type="button"
            disabled={enCours}
            className="rounded border px-3 py-1"
            onClick={() =>
              agir(
                () => definirMarcheEquipe(!etat.console),
                etat.console ? "Réglage mis sur arrêt." : "Réglage mis sur marche.",
              )
            }
          >
            {etat.console ? "Arrêter l'équipe" : "Mettre l'équipe en marche"}
          </button>
        ) : (
          <p className="text-sm">
            Les commandes de marche et d’arrêt sont réservées aux administrateurs.
          </p>
        )}
      </section>

      <section aria-labelledby="quotas" className="space-y-2 rounded border p-4">
        <h2 id="quotas" className="text-lg font-medium">
          Quotas par jour
        </h2>
        <label className="block text-sm">
          Nouveaux articles (0 à 10 ; réglage enregistré, application à la création pas encore
          branchée)
          <input
            type="number"
            min={0}
            max={10}
            step={1}
            value={articles}
            onChange={(e) => setArticles(e.target.value)}
            className="ml-2 w-20 rounded border px-2"
          />
        </label>
        <label className="block text-sm">
          Mises à jour (0 à 5)
          <input
            type="number"
            min={0}
            max={5}
            step={1}
            value={maj}
            onChange={(e) => setMaj(e.target.value)}
            className="ml-2 w-20 rounded border px-2"
          />
        </label>
        <button
          type="button"
          disabled={enCours}
          className="rounded border px-3 py-1"
          onClick={() => {
            const ok = (v: string, max: number) =>
              v.trim() !== "" && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= max;
            if (!ok(articles, 10) || !ok(maj, 5)) {
              setMessage("Échec : saisir deux entiers (articles 0 à 10, mises à jour 0 à 5).");
              return;
            }
            agir(
              () =>
                definirQuotasEquipe({ articlesMaxJour: Number(articles), majMaxJour: Number(maj) }),
              "Quotas enregistrés.",
            );
          }}
        >
          Enregistrer les quotas
        </button>
        <p className="text-sm">
          Plafonds en dollars (jour et mois) : à régler dans{" "}
          <a className="underline" href={`/fr/${adminPrefix}/content-gen/settings/providers`}>
            les réglages des fournisseurs
          </a>
          .
        </p>
      </section>

      {delais && (
        <section aria-labelledby="delais" className="space-y-2">
          <h2 id="delais" className="text-lg font-medium">
            Délai avant indexation (médiane 30 jours :{" "}
            {delais.medianeHeures30j === null
              ? "aucune mesure"
              : libelleDelai(delais.medianeHeures30j)}
            )
          </h2>
          <p className="text-sm">
            Borne haute, lue sur le contrôle d&apos;indexation des pages : la précision est celle de
            sa rotation.
          </p>
          <ul className="space-y-1 text-sm">
            {delais.articles.map((a) => (
              <li key={a.id}>
                {a.titre} — publié le {a.publieLe.slice(0, 10)} : {libelleDelai(a.delaiHeures)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="relire" className="space-y-3">
        <h2 id="relire" className="text-lg font-medium">
          Articles à relire ({aRelire.length})
        </h2>
        {aRelire.length === 0 && <p className="text-sm">Aucun article en attente.</p>}
        {aRelire.map((a) => (
          <article key={a.reviewId} className="space-y-2 rounded border p-4">
            <h3 className="font-medium">{a.titre ?? "(sans titre)"}</h3>
            <p className="text-sm">
              Coût : {a.coutUsd === null ? "—" : montantUsd(a.coutUsd)} · Renvois depuis la console
              : {a.renvoisConsole}/1
            </p>
            {a.causes.length > 0 && (
              <ul className="list-disc pl-5 text-sm">
                {a.causes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
            <details>
              <summary className="cursor-pointer text-sm">Journal des rôles</summary>
              <ol className="mt-1 space-y-1 text-xs">
                {a.journal.map((e, i) => (
                  <li key={i}>
                    passe {e.passe} · {e.role} : {e.decision} ({montantUsd(e.coutUsd)})
                    {e.detail ? ` — ${e.detail}` : ""}
                  </li>
                ))}
              </ol>
            </details>
            {a.statut !== "pending" && (
              <p className="text-sm">
                Déjà renvoyé en correction : en attente du retour de la boucle qualité.
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={enCours || a.statut !== "pending"}
                className="rounded border px-3 py-1"
                onClick={() =>
                  agir(() => publierArticleEquipe(a.reviewId), "Article envoyé en publication.")
                }
              >
                Publier
              </button>
              <button
                type="button"
                disabled={enCours || a.statut !== "pending" || a.renvoisConsole >= 1}
                className="rounded border px-3 py-1"
                onClick={() =>
                  agir(() => renvoyerArticleEquipe(a.reviewId), "Article renvoyé en correction.")
                }
              >
                Renvoyer en correction
              </button>
            </div>
          </article>
        ))}
      </section>

      <section aria-labelledby="refus" className="space-y-3">
        <h2 id="refus" className="text-lg font-medium">
          Refusés à valider ({refusVisibles.length})
        </h2>
        {refusVisibles.length === 0 && (
          <p className="text-sm">Aucune réécriture refusée en attente.</p>
        )}
        {refusVisibles.map((r) => (
          <article key={r.id} className="space-y-2 rounded border p-4">
            <h3 className="font-medium">{r.titre}</h3>
            <p className="text-sm">
              {r.source === "cas" ? "Démarche concrète" : "Mise à jour ciblée"} · /{r.slug}
            </p>
            <p className="text-sm">Raison : {r.raison}</p>
            <details>
              <summary className="cursor-pointer text-sm">Texte avant (publié)</summary>
              <pre className="mt-1 max-h-80 overflow-auto text-xs whitespace-pre-wrap">
                {r.texteAvant}
              </pre>
            </details>
            <details>
              <summary className="cursor-pointer text-sm">Texte après (refusé)</summary>
              <pre className="mt-1 max-h-80 overflow-auto text-xs whitespace-pre-wrap">
                {r.texteApres}
              </pre>
            </details>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={enCours}
                className="rounded border px-3 py-1"
                onClick={() =>
                  agir(async () => {
                    await validerRefusReecriture(r.id);
                    setRefusTranches((t) => [...t, r.id]);
                  }, "Nouveau texte publié.")
                }
              >
                Valider
              </button>
              <button
                type="button"
                disabled={enCours}
                className="rounded border px-3 py-1"
                onClick={() =>
                  agir(async () => {
                    await rejeterRefusReecriture(r.id);
                    setRefusTranches((t) => [...t, r.id]);
                  }, "Refus rejeté : l'ancien texte est gardé.")
                }
              >
                Rejeter
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
