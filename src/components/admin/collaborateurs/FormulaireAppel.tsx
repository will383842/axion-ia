"use client";
// use-client: useActionState affiche le résultat renvoyé par l'action et garde la saisie après un refus.

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import type { EtatAppel } from "@/server/actions/equipe/appel-equipe";

type Action = (etat: EtatAppel, fd: FormData) => Promise<EtatAppel>;
interface Props {
  readonly demandeId: string;
  /** UUID rendu par le serveur : un même envoi rejoué ne crée pas deux lignes. */
  readonly cleEnvoi: string;
  /** Dernière ligne du journal vue à l'ouverture ; vide s'il n'y en avait aucune. */
  readonly derniereLigneId: string;
  readonly action: Action;
  readonly reessayer: Action;
  /** Faux : « Enregistrer l'appel » est un bouton cerclé (l'action attendue est ailleurs sur la fiche). Vrai par défaut. */
  readonly principal?: boolean;
  /** Correction d'une ligne notée : son identifiant. « Ne plus être contacté » n'est alors pas proposé. */
  readonly ligneId?: string;
  /** La ligne à corriger : sa saisie est reprise ; `remplacee` retire le formulaire, pas la confirmation. */
  readonly ligne?: {
    readonly nature: string;
    readonly moyen: string;
    readonly suite: string | null;
    readonly suiteAt?: Date | null;
    readonly motifSansSuite?: string | null;
    readonly remplacee: boolean;
  };
}

const REPONSE: [string, string][] = [
  ["telephone", "Téléphone"],
  ["visio", "Visio"],
  ["en_personne", "En personne"],
  ["ecrit", "Par écrit"],
];
const SANS: [string, string][] = [
  ["telephone", "Téléphone"],
  ["sms", "SMS"],
  ["email", "E-mail"],
  ["numero_faux", "Numéro faux"],
];
const SOUHAITS: [string, string][] = [
  ["rendez_vous", "Un rendez-vous avec Axion-IA.com"],
  ["rappel", "Être rappelé"],
  ["documentation", "Recevoir de la documentation"],
  ["opposition", "Ne plus être contacté"],
  ["rien", "Rien pour l'instant"],
];
const RIEN: [string, string][] = [
  ["pas_budget", "Pas le budget"],
  ["pas_moment", "Pas le moment"],
  ["deja_equipe", "Déjà équipé"],
  ["pas_interesse", "Pas intéressé"],
  ["autre", "Autre raison"],
];

/** Refus → champ en cause (reçoit le focus et `aria-invalid`) ; les autres refus : le message lui-même. */
const CIBLE: Record<string, string> = {
  motif_manquant: "appel-souhait",
  date_invalide: "appel-rappel",
  confirmation_manquante: "appel-confirme",
};
/** Jour de Paris, au format du champ date (AAAA-MM-JJ). */
const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
const CHAMP = "block w-full min-h-11 rounded border border-current/30 bg-white px-3 py-2";
const Choix = ({ liste }: { liste: [string, string][] }) =>
  liste.map(([v, l]) => (
    <option key={v} value={v}>
      {l}
    </option>
  ));

export function FormulaireAppel({
  demandeId,
  cleEnvoi,
  derniereLigneId,
  action,
  reessayer,
  principal = true,
  ligneId,
  ligne,
}: Props) {
  // Plusieurs formulaires sur la même fiche : chaque identifiant de champ porte la ligne corrigée.
  const idc = (nom: string) => (ligneId ? `${nom}-${ligneId}` : nom);
  const router = useRouter();
  const [etat, envoyer, enCours] = useActionState(action, null);
  const [r, ro, ropt] = useActionState(reessayer, null);
  const [resultat, setResultat] = useState(ligne?.nature === "essai" ? "sans_reponse" : "parle");
  const [moyen, setMoyen] = useState(ligne?.moyen ?? "telephone");
  // Ancienne écriture « rdv » de « rendez_vous ».
  const [souhait, setSouhait] = useState(
    ligne?.suite === "rdv" ? "rendez_vous" : (ligne?.suite ?? ""),
  );
  // Correction : la raison et la date notées sont reprises, pour ne rien perdre sans le dire.
  const aujourdhui = jourParis(new Date());
  const motifNote = RIEN.some(([v]) => v === ligne?.motifSansSuite) ? ligne!.motifSansSuite! : "";
  const jourNote = ligne?.suiteAt ? jourParis(ligne.suiteAt) : "";
  // Une date passée est refusée (champ et serveur) : on l'affiche et on en demande une nouvelle.
  const datePassee = jourNote !== "" && jourNote < aujourdhui;
  const jourRepris = datePassee ? "" : jourNote;
  const [motif, setMotif] = useState(motifNote);
  const [rappel, setRappel] = useState(jourRepris);
  const [sansRappel, setSansRappel] = useState(false);
  const [resume, setResume] = useState("");
  const [confirme, setConfirme] = useState(false);
  const [cle, setCle] = useState(cleEnvoi);
  const [derniere, setDerniere] = useState(derniereLigneId);
  const [modifie, setModifie] = useState(true);
  const [vu, setVu] = useState<unknown>(null);
  // Après un succès : saisie vidée, nouvelle clé, nouvelle dernière ligne, bouton éteint jusqu'à une nouvelle saisie.
  // Après un conflit : la vraie dernière ligne, la saisie et la clé restent.
  if (etat && etat !== vu) {
    setVu(etat);
    if (etat.ok) {
      setCle(crypto.randomUUID());
      setDerniere(etat.ligneId);
      setResultat("parle");
      setMoyen("telephone");
      setSouhait("");
      setMotif("");
      setRappel("");
      setResume("");
      setConfirme(false);
      setModifie(false);
    } else if (etat.derniereLigneId !== undefined) setDerniere(etat.derniereLigneId ?? "");
  }
  const parle = resultat === "parle";
  const demanderDate = datePassee && !(parle && souhait === "rien");
  const sortie = r ?? etat;
  const code = etat && !etat.ok ? etat.code : "";
  // Après un refus « conflit » : le journal affiché est relu ; la saisie reste dans le formulaire.
  useEffect(() => {
    if (code === "conflit") router.refresh();
  }, [etat, code, router]);
  const invalide = (c: string) => code === c;
  useEffect(() => {
    if (code) document.getElementById(idc(CIBLE[code] ?? "appel-erreur"))?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `idc` ne dépend que de `ligneId`, stable.
  }, [etat, code]);
  const corrigee = ligne?.remplacee ?? false;
  useEffect(() => {
    if (corrigee) document.getElementById(idc("appel-corrige"))?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `idc` ne dépend que de `ligneId`, stable.
  }, [etat, corrigee]);
  if (corrigee)
    return etat?.ok ? (
      <p id={idc("appel-corrige")} tabIndex={-1} role="status">
        {etat.message}
      </p>
    ) : null;

  const formulaire = (
    <div className="max-w-xl space-y-4">
      <form
        action={envoyer}
        className="space-y-4"
        aria-busy={enCours}
        onChange={() => setModifie(true)}
      >
        <input type="hidden" name="demandeId" value={demandeId} />
        {ligneId ? <input type="hidden" name="ligneId" value={ligneId} /> : null}
        <input type="hidden" name="cleEnvoi" value={cle} />
        <input type="hidden" name="derniereLigneId" value={derniere} />
        <label className="block">
          Résultat
          <select
            name="resultat"
            className={CHAMP}
            value={resultat}
            onChange={(e) => {
              setResultat(e.target.value);
              setMoyen("telephone");
              setSouhait("");
              setMotif("");
              setConfirme(false);
              setRappel((r) => r || (sansRappel ? "" : jourRepris));
            }}
          >
            <option value="parle">{"J'ai parlé au client"}</option>
            <option value="sans_reponse">Pas de réponse</option>
          </select>
        </label>
        <label className="block">
          Moyen
          <select
            name="moyen"
            className={CHAMP}
            value={moyen}
            onChange={(e) => setMoyen(e.target.value)}
          >
            <Choix liste={parle ? REPONSE : SANS} />
          </select>
        </label>
        <label className="block">
          Que souhaite le client ?
          <select
            id={idc("appel-souhait")}
            name="souhait"
            aria-required={parle}
            aria-invalid={invalide("motif_manquant")}
            className={CHAMP}
            disabled={!parle}
            value={parle ? souhait : ""}
            onChange={(e) => {
              const v = e.target.value;
              setSouhait(v);
              setMotif(v === "rien" ? motifNote : "");
              // Correction : « Rien » n'attend pas de rappel ; en revenir remet la date notée.
              if (ligneId)
                setRappel((r) => (v === "rien" ? "" : r || (sansRappel ? "" : jourRepris)));
              setConfirme(false);
            }}
          >
            <option value="">Choisir…</option>
            <Choix liste={ligneId ? SOUHAITS.filter(([v]) => v !== "opposition") : SOUHAITS} />
          </select>
        </label>
        {parle && souhait === "rien" && (
          <label className="block">
            Pourquoi ?
            <select
              name="motifRien"
              className={CHAMP}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
            >
              <option value="">Choisir…</option>
              <Choix liste={RIEN} />
            </select>
          </label>
        )}
        {parle && souhait === "opposition" && (
          <label className="flex min-h-11 items-start gap-2">
            <input
              type="checkbox"
              id={idc("appel-confirme")}
              aria-invalid={invalide("confirmation_manquante")}
              name="confirmeOpposition"
              className="mt-1 size-5"
              checked={confirme}
              onChange={(e) => setConfirme(e.target.checked)}
            />
            Cette personne ne recevra plus nos e-mails commerciaux. Ses données sont gardées.
          </label>
        )}
        {demanderDate && (
          <div id={idc("appel-rappel-passe")}>
            <p>
              Rappel noté au {jourNote.split("-").reverse().join("/")}, date passée : choisissez une
              nouvelle date.
            </p>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-5"
                checked={sansRappel}
                onChange={(e) => {
                  setSansRappel(e.target.checked);
                  if (e.target.checked) setRappel("");
                }}
              />
              Ne plus prévoir de rappel
            </label>
          </div>
        )}
        <label className="block">
          {demanderDate && !sansRappel ? "Rappeler le" : "Rappeler le (facultatif)"}
          <input
            type="date"
            id={idc("appel-rappel")}
            min={aujourdhui}
            required={demanderDate && !sansRappel}
            aria-describedby={demanderDate ? idc("appel-rappel-passe") : undefined}
            aria-invalid={invalide("date_invalide")}
            name="rappelLe"
            className={CHAMP}
            value={rappel}
            onChange={(e) => {
              setRappel(e.target.value);
              if (e.target.value) setSansRappel(false);
            }}
          />
        </label>
        <label className="block">
          Résumé (facultatif)
          <textarea
            name="resume"
            rows={4}
            maxLength={500}
            className={CHAMP}
            aria-describedby={idc("aide-resume")}
            value={resume}
            onChange={(e) => setResume(e.target.value)}
          />
          <span id={idc("aide-resume")} className="text-sm">
            {"Pas d'information de santé ni d'avis personnel"}
          </span>
        </label>
        <button
          type="submit"
          disabled={enCours || !modifie}
          className={`min-h-11 w-full rounded px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${
            principal ? "bg-[var(--color-terracotta)] text-white" : "border border-current"
          }`}
        >
          {enCours ? "Un instant…" : ligneId ? "Enregistrer la correction" : "Enregistrer l'appel"}
        </button>
      </form>
      <div role="alert" className="min-h-12">
        {sortie && !sortie.ok && (
          <p id={idc("appel-erreur")} tabIndex={-1}>
            {sortie.message}
          </p>
        )}
      </div>
      <div role="status" aria-live="polite" className="min-h-12">
        {sortie?.ok && <p>{sortie.message}</p>}
        {etat?.ok && etat.oppositionEchec && !r?.ok && (
          <form action={ro}>
            <input type="hidden" name="demandeId" value={demandeId} />
            <button
              type="submit"
              disabled={ropt}
              className="min-h-11 rounded border border-current px-4 py-2"
            >
              {ropt ? "Un instant…" : "Réessayer"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
  return ligneId ? (
    <details>
      <summary className="min-h-11 cursor-pointer py-2 underline">Corriger</summary>
      {formulaire}
    </details>
  ) : (
    formulaire
  );
}
