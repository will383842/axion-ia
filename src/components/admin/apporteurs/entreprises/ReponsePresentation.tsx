"use client";
// use-client: aperçu des e-mails à la demande, puis envoi confirmé sans recharger.

// Les trois réponses à une entreprise présentée. Rien ne part avant « Envoyer » :
// l'aperçu montre les e-mails EXACTS (vrais gabarits). Changer la civilité efface l'aperçu.

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { useEffect, useRef, useState, useTransition } from "react";

import {
  apercuReponseAction,
  renvoyerReponseAction,
  repondreAction,
  type ApercuReponse,
  type EtatAction,
} from "@/features/apporteurs-reseau/actions-presentations";
import { appelSurEtat } from "@/features/apporteurs-reseau/appel-sur";

import { EditeurTexte } from "../fiche/ApercuEmail";
import { useConfirmation } from "./ConfirmationReponse";

type Reponse = "bien_recu" | "deja_connue" | "pas_disponible" | "hors_champ" | "sans_suite";

const LIBELLE: Record<Reponse, string> = {
  bien_recu: "Bien reçu",
  deja_connue: "Déjà connue",
  pas_disponible: "Pas disponible",
  hors_champ: "Hors champ",
  sans_suite: "Sans suite (opposition)",
};

const CHOIX =
  "inline-flex min-h-[44px] items-center gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border px-[var(--space-admin-4)] font-medium";
const ACTIF =
  "border-[color:var(--color-admin-accent)] bg-[color:var(--color-admin-accent)] text-[color:var(--color-admin-accent-fg)]";
const REPOS =
  "border-[color:var(--color-admin-border-strong)] bg-[color:var(--color-admin-paper)] text-[color:var(--color-admin-fg)]";

export function ReponsePresentation({
  id,
  nomFamilleSuggere,
  entreprise,
  opposee = false,
}: {
  id: string;
  nomFamilleSuggere: string;
  /** Nom de l'entreprise, repris dans la confirmation affichée au niveau de la page. */
  entreprise?: string | undefined;
  /** La personne présentée est au registre d'opposition : pas de « Bien reçu ». */
  opposee?: boolean;
}) {
  const confirmation = useConfirmation();
  const [choix, setChoix] = useState<Reponse | null>(null);
  const [civilite, setCivilite] = useState("");
  const [nomFamille, setNomFamille] = useState(nomFamilleSuggere);
  const [apercu, setApercu] = useState<ApercuReponse | null>(null);
  // Textes principaux réécrits, par gabarit (absent = texte d'origine) : aperçu ET envoi.
  const [textes, setTextes] = useState<Record<string, string>>({});
  const [retour, setRetour] = useState<EtatAction | null>(null);
  const [occupe, lancer] = useTransition();
  // Déjà répondue par quelqu'un d'autre : la carte quitte la liste avec le refus, la page le dit donc.
  const refus = useRef<string | null>(null);
  const annoncer = confirmation?.annoncer;
  useEffect(
    () => () => {
      if (refus.current) annoncer?.(refus.current);
    },
    [annoncer],
  );

  function choisir(r: Reponse): void {
    setChoix(r);
    setApercu(null);
    setTextes({});
    setRetour(null);
    refus.current = null;
  }

  /** Affiche l'aperçu rendu ; une coupure garde l'aperçu déjà à l'écran, avec le texte en cours. */
  async function preparer(
    suite: { textes?: Record<string, string> },
    reponse: Reponse,
  ): Promise<void> {
    setRetour(null);
    const r = await appelSurEtat(() =>
      apercuReponseAction({ id, reponse, civilite, nomFamille, ...suite }),
    );
    if ("coupure" in r) {
      setRetour({ etat: "erreur", message: r.message });
      setApercu((a) => (a?.etat === "apercu" ? a : null));
      return;
    }
    if (r.etat === "apercu" && suite.textes) setTextes(suite.textes);
    setApercu(r);
  }

  function actualiser(gabarit: string, t: string | null): void {
    if (!choix) return;
    const suivants = { ...textes };
    if (t === null) delete suivants[gabarit];
    else suivants[gabarit] = t;
    lancer(() => preparer({ textes: suivants }, choix));
  }

  function voir(): void {
    if (!choix) return;
    lancer(() => preparer({}, choix));
  }

  function envoyer(): void {
    if (!choix) return;
    lancer(async () => {
      setRetour(null);
      refus.current = null;
      const r = await appelSurEtat(() =>
        repondreAction({ id, reponse: choix, civilite, nomFamille, textes, confirmer: true }),
      );
      // Coupure : l'aperçu et le texte réécrit restent à l'écran.
      if ("coupure" in r) {
        setRetour({ etat: "erreur", message: r.message });
        return;
      }
      // La carte peut déjà avoir quitté la liste : le message part dans la zone de la page.
      if (r.etat === "ok") {
        const saisie = { id, reponse: choix, civilite, nomFamille, textes };
        confirmation?.annoncer(
          entreprise ? `${entreprise} : ${r.message}` : r.message,
          r.aRenvoyer
            ? {
                libelle: "Renvoyer l'e-mail de réponse",
                agir: async () => {
                  const x = await appelSurEtat(() => renvoyerReponseAction(saisie));
                  return "coupure" in x
                    ? { ok: false, message: x.message }
                    : { ok: x.etat === "ok", message: x.etat === "initial" ? "" : x.message };
                },
              }
            : undefined,
        );
      }
      if (r.etat === "erreur")
        refus.current = entreprise ? `${entreprise} : ${r.message}` : r.message;
      setRetour(r);
      setApercu(null);
    });
  }

  if (retour?.etat === "ok") {
    // Avec la zone de la page, la carte n'affiche plus rien (pas de doublon).
    if (confirmation) return null;
    return (
      <p
        role="status"
        className={
          retour.aRenvoyer
            ? "text-[color:var(--color-admin-warning)]"
            : "text-[color:var(--color-admin-success)]"
        }
      >
        {retour.message}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <div role="group" aria-label="Réponse" className="flex flex-wrap gap-[var(--space-admin-2)]">
        {(Object.keys(LIBELLE) as Reponse[])
          .filter((r) => r !== (opposee ? "bien_recu" : "sans_suite"))
          .map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={choix === r}
              className={`${CHOIX} ${choix === r ? ACTIF : REPOS}`}
              onClick={() => choisir(r)}
              disabled={occupe}
            >
              {LIBELLE[r]}
            </button>
          ))}
      </div>

      {choix === "bien_recu" ? (
        <div className="flex flex-wrap items-end gap-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">
          <label className="flex flex-col gap-1">
            Civilité
            <select
              value={civilite}
              onChange={(e) => {
                setCivilite(e.target.value);
                setApercu(null);
              }}
              className="admin-select"
            >
              <option value="">— (prénom)</option>
              <option value="Madame">Madame</option>
              <option value="Monsieur">Monsieur</option>
            </select>
          </label>
          {civilite ? (
            <label className="flex flex-col gap-1">
              Nom de famille
              <input
                value={nomFamille}
                onChange={(e) => {
                  setNomFamille(e.target.value);
                  setApercu(null);
                }}
                className="admin-input"
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {choix && apercu?.etat !== "apercu" ? (
        <div>
          <button type="button" className="admin-button-secondary" onClick={voir} disabled={occupe}>
            {occupe ? "Préparation…" : "Voir les e-mails avant envoi"}
          </button>
        </div>
      ) : null}

      {apercu?.etat === "erreur" ? (
        <p role="alert" className="text-[color:var(--color-admin-destructive)]">
          {apercu.message}
        </p>
      ) : null}
      {retour?.etat === "erreur" ? (
        <p role="alert" className="text-[color:var(--color-admin-destructive)]">
          {retour.message}
        </p>
      ) : null}

      {apercu?.etat === "apercu" ? (
        <section aria-label="Aperçu" className="flex flex-col gap-[var(--space-admin-3)]">
          {apercu.emails.map((e) => (
            <div
              key={e.destinataire + e.sujet}
              className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
            >
              <LecteurEmail apercu={e.apercu} titre={`Aperçu : ${e.sujet}`} liensOuvrables />
              {e.gabarit && e.texteDefaut !== undefined ? (
                <EditeurTexte
                  key={e.gabarit}
                  texteDefaut={e.texteDefaut}
                  texte={textes[e.gabarit] ?? null}
                  occupe={occupe}
                  onActualiser={(t) => actualiser(e.gabarit as string, t)}
                />
              ) : null}
            </div>
          ))}
          <div className="flex flex-wrap gap-[var(--space-admin-3)]">
            <button type="button" className="admin-button" onClick={envoyer} disabled={occupe}>
              {occupe
                ? "Envoi…"
                : apercu.emails.length > 1
                  ? `Envoyer les ${apercu.emails.length} e-mails`
                  : "Envoyer"}
            </button>
            <button
              type="button"
              className="admin-button-secondary"
              onClick={() => setApercu(null)}
              disabled={occupe}
            >
              Annuler
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
