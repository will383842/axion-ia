"use client";
// use-client: useState/useTransition pour le second clic « Confirmer » et l'affichage du résultat de l'action.
// Alertes du pilotage SEO déjà envoyées : « Vue », « Réglée », « Fausse alerte » (P-mesure-5).
// « Réglée » et « Fausse » coupent les renvois : elles passent par un second clic « Confirmer ».
// Le résultat s'écrit en clair (confirmation en `status`, échec en `alert`) ; jamais d'échec muet.
import { useState, useTransition } from "react";
import { AdminBadge } from "@/components/admin/ui";
import { marquerAlerteSeoAction } from "@/server/actions/content-gen/marquer-alerte-seo";
import type { EtatAlerte, EtatMarquable } from "@/server/seo-pilotage/alertes/etat";

export interface LigneAlerteSeo {
  readonly cle: string;
  readonly titre: string;
  readonly etat: EtatAlerte;
  readonly renvois: number;
  readonly derniereLe: string;
}

const ETATS: Readonly<
  Record<EtatAlerte, { tone: "warning" | "neutral" | "success"; texte: string }>
> = {
  en_cours: { tone: "warning", texte: "En cours" },
  vue: { tone: "neutral", texte: "Vue" },
  reglee: { tone: "success", texte: "Réglée" },
  fausse: { tone: "neutral", texte: "Fausse alerte" },
};
const jourParis = (iso: string): string =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" }).format(
    new Date(iso),
  );

const ACTIONS: ReadonlyArray<{ etat: EtatMarquable; libelle: string; confirme: boolean }> = [
  { etat: "vue", libelle: "Vue", confirme: false },
  { etat: "reglee", libelle: "Réglée", confirme: true },
  { etat: "fausse", libelle: "Fausse alerte", confirme: true },
];
const BOUTON =
  "inline-flex min-h-11 items-center rounded border border-[color:var(--color-admin-accent)] px-3 py-1 text-sm text-[color:var(--color-admin-accent)]";
const BOUTON_PLEIN =
  "inline-flex min-h-11 items-center rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white";

export function AlertesSeoEtats({ lignes }: { readonly lignes: ReadonlyArray<LigneAlerteSeo> }) {
  const [attente, enAttente] = useTransition();
  const [aConfirmer, setAConfirmer] = useState<{ cle: string; etat: EtatMarquable } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [locaux, setLocaux] = useState<Readonly<Record<string, EtatAlerte>>>({});

  const poser = (cle: string, etat: EtatMarquable): void => {
    setAConfirmer(null);
    setMessage(null);
    enAttente(async () => {
      try {
        const r = await marquerAlerteSeoAction(cle, etat);
        if (r.ok) {
          setLocaux((p) => ({ ...p, [cle]: etat }));
          setMessage({
            ok: true,
            texte: `Alerte marquée « ${ETATS[etat].texte.toLowerCase()} » : c'est enregistré.`,
          });
        } else {
          setMessage({ ok: false, texte: `Rien n'a été enregistré : ${r.message}.` });
        }
      } catch {
        setMessage({ ok: false, texte: "Rien n'a été enregistré : l'envoi a échoué, réessayer." });
      }
    });
  };

  if (lignes.length === 0) return <p className="text-sm">Aucune alerte envoyée récemment.</p>;
  return (
    <div className="space-y-3">
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={
            message.ok
              ? "text-sm font-semibold"
              : "text-sm font-semibold text-[color:var(--color-admin-destructive)]"
          }
        >
          {message.ok ? "" : "⚠ "}
          {message.texte}
        </p>
      ) : null}
      <ul className="space-y-3">
        {lignes.map((l) => {
          const etat = locaux[l.cle] ?? l.etat;
          const e = ETATS[etat];
          return (
            <li key={l.cle} className="rounded border p-3">
              <p className="flex flex-wrap items-center gap-2">
                <strong>{l.titre}</strong>
                <AdminBadge tone={e.tone}>{e.texte}</AdminBadge>
                <span className="admin-meta-block">
                  {l.renvois} envoi{l.renvois > 1 ? "s" : ""} · dernier le {jourParis(l.derniereLe)}
                </span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ACTIONS.map((a) =>
                  aConfirmer?.cle === l.cle && aConfirmer.etat === a.etat ? (
                    <button
                      key={a.etat}
                      type="button"
                      className={BOUTON_PLEIN}
                      disabled={attente}
                      // Le second clic d'un double clic (`detail` 2) n'est pas une confirmation.
                      onClick={(ev) => {
                        if (ev.detail <= 1) poser(l.cle, a.etat);
                      }}
                    >
                      Confirmer : {a.libelle.toLowerCase()}
                    </button>
                  ) : (
                    <button
                      key={a.etat}
                      type="button"
                      className={BOUTON}
                      disabled={attente || etat === a.etat}
                      onClick={() =>
                        a.confirme
                          ? setAConfirmer({ cle: l.cle, etat: a.etat })
                          : poser(l.cle, a.etat)
                      }
                    >
                      {a.libelle}
                    </button>
                  ),
                )}
              </div>
              {aConfirmer?.cle === l.cle ? (
                <p className="mt-1 text-sm">
                  {aConfirmer.etat === "fausse"
                    ? "Une fausse alerte n'est plus renvoyée et est comptée pour l'étalonnage."
                    : "Une alerte réglée n'est plus renvoyée ; si le problème revient, elle repart."}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
