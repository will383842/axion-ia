"use client";
// use-client: formulaires avec état (refus affiché, bilan) et rafraîchissement après action.

import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState, useTransition } from "react";

import {
  corrigerOrigineVenteAction,
  poserOrigineVenteAction,
  reprendreOriginesAction,
} from "@/features/apporteurs-reseau/actions-origine-console";

import { libelleOrigine } from "./libelles";

const ECHEC = "Opération impossible. Réessayez.";
const PAS_DE_NOM = "N'écrivez aucun nom.";
/** Refus dus à un écran périmé : la vente est relue tout de suite. */
const PERIMES: readonly string[] = ["deja_posee", "non_posee", "inchangee", "modifiee"];
const VALEURS = ["trouvee_par_apporteur", "trouvee_par_axion"] as const;

type Retour = { ok: boolean; texte: string } | null;

function Message({ retour }: { retour: Retour }) {
  if (!retour) return null;
  return (
    <p
      role={retour.ok ? "status" : "alert"}
      className={`admin-alert ${retour.ok ? "admin-alert-success" : "admin-alert-error"}`}
    >
      {retour.texte}
    </p>
  );
}

const Annonce = createContext<(r: NonNullable<Retour>) => void>(() => {});

/**
 * Le message vit AU-DESSUS des ventes : après une écriture, la carte est remontée ou quitte la liste, et
 * un message rangé dedans disparaîtrait avec elle. Le clavier y est posé.
 */
export function ZoneVentes({ children }: { children: React.ReactNode }) {
  const [retour, setRetour] = useState<Retour>(null);
  const zone = useRef<HTMLDivElement>(null);
  const annoncer = (r: NonNullable<Retour>) => {
    setRetour(r);
    zone.current?.focus({ preventScroll: true });
  };
  return (
    <Annonce.Provider value={annoncer}>
      <div ref={zone} tabIndex={-1} className="sticky top-16 z-10 outline-none">
        <Message retour={retour} />
      </div>
      {children}
    </Annonce.Provider>
  );
}

export function FormulaireOrigine({
  factureId,
  posee,
  actuelle,
  confirmable = false,
  journee,
  ecrituresVues,
}: {
  factureId: string;
  posee: boolean;
  /** La valeur partagée par toutes les lignes de la commande, sinon `null`. */
  actuelle: string | null;
  /** Posée par la reprise seule : la choisir de nouveau la confirme. */
  confirmable?: boolean;
  journee: boolean;
  /** Longueur de l'historique affiché : le serveur refuse si quelqu'un a écrit depuis. */
  ecrituresVues?: number;
}) {
  const router = useRouter();
  const annoncer = useContext(Annonce);
  const [enCours, lancer] = useTransition();
  const [retour, setRetour] = useState<Retour>(null);
  const choix = VALEURS.filter((v) => confirmable || v !== actuelle);
  const [origine, setOrigine] = useState("");
  const [preuve, setPreuve] = useState("");
  const [motif, setMotif] = useState("");
  const confirme = confirmable && origine === actuelle;
  const preuveRequise = !journee && origine === "trouvee_par_apporteur";

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    lancer(async () => {
      try {
        const base = { factureId, origine, ...(preuve.trim() ? { preuve } : {}) };
        const r = posee
          ? await corrigerOrigineVenteAction({
              ...base,
              motif,
              ...(actuelle ? { attendue: actuelle } : {}),
              ...(ecrituresVues !== undefined ? { ecrituresVues } : {}),
            })
          : await poserOrigineVenteAction(base);
        if (!r.ok) {
          if (!PERIMES.includes(r.code)) return setRetour({ ok: false, texte: r.message });
          annoncer({ ok: false, texte: r.message });
          return router.refresh();
        }
        annoncer({ ok: true, texte: "Origine enregistrée." });
        setOrigine("");
        setPreuve("");
        setMotif("");
        router.refresh();
      } catch {
        setRetour({ ok: false, texte: ECHEC });
      }
    });
  }

  const etiquette = "flex min-w-0 flex-col gap-1 text-[length:var(--text-admin-sm)]";
  return (
    <form onSubmit={envoyer} className="flex flex-col gap-[var(--space-admin-3)]">
      <div className="grid grid-cols-1 gap-[var(--space-admin-3)] lg:grid-cols-3">
        <label className={etiquette}>
          Origine
          <select
            className="admin-input"
            required
            value={origine}
            onChange={(e) => setOrigine(e.target.value)}
          >
            <option value="">Choisir</option>
            {choix.map((v) => (
              <option key={v} value={v}>
                {libelleOrigine(v)}
              </option>
            ))}
          </select>
        </label>
        <label className={etiquette}>
          {preuveRequise ? "Preuve (obligatoire)" : "Preuve (facultative)"}. {PAS_DE_NOM}
          <input
            type="text"
            className="admin-input"
            required={preuveRequise}
            minLength={3}
            maxLength={500}
            value={preuve}
            onChange={(e) => setPreuve(e.target.value)}
          />
        </label>
        {posee ? (
          <label className={etiquette}>
            {confirme ? "Motif de la confirmation" : "Motif de la correction"}. {PAS_DE_NOM}
            <input
              type="text"
              className="admin-input"
              required
              minLength={3}
              maxLength={300}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
            />
          </label>
        ) : null}
      </div>
      <div>
        <button type="submit" className="admin-button" disabled={enCours}>
          {confirme ? "Confirmer" : posee ? "Corriger" : "Enregistrer l'origine"}
        </button>
      </div>
      <Message retour={retour} />
    </form>
  );
}

export function BoutonReprise() {
  const router = useRouter();
  const [enCours, lancer] = useTransition();
  const [retour, setRetour] = useState<Retour>(null);

  function reprendre() {
    lancer(async () => {
      try {
        const r = await reprendreOriginesAction();
        if (!r.ok) return setRetour({ ok: false, texte: r.message });
        const b = r.bilan;
        setRetour({
          ok: true,
          texte: `Reprise faite. Origines posées : ${b.posees}. Déjà posées : ${b.dejaPosees}. Commandes à vérifier : ${b.aVerifier.length}.`,
        });
        router.refresh();
      } catch {
        setRetour({ ok: false, texte: ECHEC });
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-[var(--space-admin-3)]">
      <button type="button" className="admin-button" disabled={enCours} onClick={reprendre}>
        Reprendre les ventes existantes
      </button>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Pose une origine sur les ventes qui n&apos;en ont pas. Dans le doute, rien n&apos;est écrit.
      </p>
      <Message retour={retour} />
    </div>
  );
}
