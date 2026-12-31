"use client";
// use-client: formulaire interactif avec état local (inputs, selects) + useTransition pour createFormationAction / updateFormationAction + router.refresh().

/**
 * FormationForm — Création ou édition d'une formation.
 *
 * - Sans `id` : appelle `createFormationAction` puis redirige vers la page de
 *   détail /[id].
 * - Avec `id` : appelle `updateFormationAction` puis `router.refresh()`.
 *
 * Champs create : titre, slug, offreSiteId, dureeHeures, modalite.
 * Champs update : titre, methodesPedagogiques, seuilReussitePct, ratioPratiquePct,
 *                 accessibleHandicap.
 *
 * Les champs create ne sont pas ré-éditables après création (ils pilotent la
 * numérotation et le rattachement à l'offre).
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createFormationAction, updateFormationAction } from "@/server/actions/qualiopi/formations";
import { setMoyensFormationAction } from "@/server/actions/qualiopi/financements";
import {
  FORME_SLUG_FORMATION,
  LONGUEUR_MAX_SLUG_FORMATION,
  MESSAGE_SLUG_MAL_FORME,
} from "@/server/qualiopi/formations/slug";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type ModaliteFormation = "presentiel" | "distanciel" | "hybride";
type NiveauFormation = "debutant" | "intermediaire" | "avance" | "tous_niveaux";

interface OffreSiteOption {
  id: string;
  code: string;
  titreFr: string;
  dureeHeuresMin: number;
  dureeHeuresMax: number;
}

/** Props mode création (pas d'id). */
interface FormationFormCreateProps {
  id?: undefined;
  offres: OffreSiteOption[];
  /** Préfixe admin + locale pour la redirection post-création. */
  basePath: string;
  initial?: undefined;
}

/** Props mode édition (id présent). */
interface FormationFormEditProps {
  id: string;
  offres?: undefined;
  basePath?: undefined;
  initial: {
    titre: string;
    methodesPedagogiques: string | null;
    /**
     * Moyens techniques (off.17/18). Ils s'impriment sur le programme de
     * formation ; jusqu'au 2026-08-25 aucun ecran ne permettait de les
     * corriger apres l'import du catalogue.
     */
    moyensTechniques: string;
    seuilReussitePct: number | null;
    ratioPratiquePct: number | null;
    accessibleHandicap: boolean;
    niveau: NiveauFormation;
    prerequis: string;
    secteurCible: string;
    outilsClient: string;
    /** Objectifs pédagogiques normalisés côté serveur, un par ligne. */
    objectifsTexte: string;
  };
}

type FormationFormProps = FormationFormCreateProps | FormationFormEditProps;

// ─────────────────────────────────────────────────────────────────────────────
// Libellés
// ─────────────────────────────────────────────────────────────────────────────

const MODALITE_OPTIONS: Array<{ value: ModaliteFormation; label: string }> = [
  { value: "presentiel", label: "Présentiel" },
  { value: "distanciel", label: "Distanciel" },
  { value: "hybride", label: "Hybride" },
];

const NIVEAU_OPTIONS: Array<{ value: NiveauFormation; label: string }> = [
  { value: "tous_niveaux", label: "Tous niveaux" },
  { value: "debutant", label: "Débutant" },
  { value: "intermediaire", label: "Intermédiaire" },
  { value: "avance", label: "Avancé" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Génère un slug depuis un titre : minuscules, tirets, alphanumérique + tiret. */
function slugify(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, LONGUEUR_MAX_SLUG_FORMATION)
    .replace(/-+$/, "");
}

/**
 * Convertit la saisie « un objectif par ligne » vers la forme canonique de la
 * colonne `Formation.objectifsPedagogiques` — la même que produit l'import
 * catalogue (`{ id, verbe, description }[]`), pour que grilles d'évaluation,
 * attestations et conventions la lisent sans surprise.
 */
function lignesVersObjectifs(
  texte: string,
): Array<{ id: string; verbe: string; description: string }> {
  return texte
    .split(/\r?\n/)
    .map((ligne) => ligne.trim())
    .filter((ligne) => ligne.length > 0)
    .map((description, i) => ({
      id: `obj-${i + 1}`,
      verbe: description.split(/\s+/)[0] ?? "",
      description,
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Composant
// ─────────────────────────────────────────────────────────────────────────────

export function FormationForm(props: FormationFormProps): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // ── État mode création ────────────────────────────────────────────────────
  const [titre, setTitre] = useState(props.id !== undefined ? props.initial.titre : "");
  const [slug, setSlug] = useState("");
  const [erreurSlug, setErreurSlug] = useState<string | null>(null);
  const [offreSiteId, setOffreSiteId] = useState("");
  const [dureeHeures, setDureeHeures] = useState<number | "">(0);
  const [modalite, setModalite] = useState<ModaliteFormation>("presentiel");

  // ── État mode édition ─────────────────────────────────────────────────────
  const [titreEdit, setTitreEdit] = useState(props.id !== undefined ? props.initial.titre : "");
  const [methodesPedagogiques, setMethodesPedagogiques] = useState(
    props.id !== undefined ? (props.initial.methodesPedagogiques ?? "") : "",
  );
  const [moyensTechniques, setMoyensTechniques] = useState(
    props.id !== undefined ? props.initial.moyensTechniques : "",
  );
  const [seuilReussitePct, setSeuilReussitePct] = useState<number | "">(
    props.id !== undefined ? (props.initial.seuilReussitePct ?? "") : "",
  );
  const [ratioPratiquePct, setRatioPratiquePct] = useState<number | "">(
    props.id !== undefined ? (props.initial.ratioPratiquePct ?? "") : "",
  );
  const [accessibleHandicap, setAccessibleHandicap] = useState(
    props.id !== undefined ? props.initial.accessibleHandicap : false,
  );
  const [niveau, setNiveau] = useState<NiveauFormation>(
    props.id !== undefined ? props.initial.niveau : "tous_niveaux",
  );
  const [prerequis, setPrerequis] = useState(props.id !== undefined ? props.initial.prerequis : "");
  const [secteurCible, setSecteurCible] = useState(
    props.id !== undefined ? props.initial.secteurCible : "",
  );
  const [outilsClient, setOutilsClient] = useState(
    props.id !== undefined ? props.initial.outilsClient : "",
  );
  const [objectifsTexte, setObjectifsTexte] = useState(
    props.id !== undefined ? props.initial.objectifsTexte : "",
  );

  // ── Offre sélectionnée (pour afficher la plage durée) ─────────────────────
  const selectedOffre =
    props.id === undefined ? (props.offres.find((o) => o.id === offreSiteId) ?? null) : null;

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleTitreCreateChange(val: string) {
    setTitre(val);
    setSlug(slugify(val));
    setErreurSlug(null);
  }

  function handleSubmitCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setErreurSlug(null);
    setSuccess(null);

    if (!offreSiteId) {
      setError("Veuillez sélectionner une offre.");
      return;
    }
    if (!titre.trim()) {
      setError("Le titre est requis.");
      return;
    }
    if (dureeHeures === "" || dureeHeures <= 0) {
      setError("La durée est requise.");
      return;
    }

    const slugEnvoye = slug || slugify(titre.trim());
    if (!FORME_SLUG_FORMATION.test(slugEnvoye)) {
      setErreurSlug(MESSAGE_SLUG_MAL_FORME);
      return;
    }

    startTransition(async () => {
      const result = await createFormationAction({
        titre: titre.trim(),
        slug: slugEnvoye,
        offreSiteId,
        dureeHeures: dureeHeures as number,
        modalite,
        // Paramètres pédagogiques dès la création (grounding IA) — omis si vides.
        niveau,
        ...(prerequis.trim() ? { prerequis: prerequis.trim() } : {}),
        ...(secteurCible.trim() ? { secteurCible: secteurCible.trim() } : {}),
        ...(outilsClient.trim() ? { outilsClient: outilsClient.trim() } : {}),
        ...(objectifsTexte.trim()
          ? { objectifsPedagogiques: lignesVersObjectifs(objectifsTexte) }
          : {}),
      });

      if ("error" in result) {
        if (result.champ === "slug") setErreurSlug(result.error);
        else setError(result.error);
      } else {
        router.push(`${props.basePath}/${result.data.id}`);
      }
    });
  }

  function handleSubmitEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!props.id) return;
    if (!titreEdit.trim()) {
      setError("Le titre est obligatoire.");
      return;
    }

    const updatePayload: Parameters<typeof updateFormationAction>[0] = { id: props.id };

    if (titreEdit.trim() !== props.initial.titre) {
      updatePayload.titre = titreEdit.trim();
    }
    if (methodesPedagogiques.trim() !== (props.initial.methodesPedagogiques ?? "")) {
      const trimmed = methodesPedagogiques.trim();
      if (trimmed) {
        updatePayload.methodesPedagogiques = trimmed;
      }
    }
    if (seuilReussitePct !== "" && seuilReussitePct !== props.initial.seuilReussitePct) {
      updatePayload.seuilReussitePct = seuilReussitePct as number;
    }
    if (ratioPratiquePct !== "" && ratioPratiquePct !== props.initial.ratioPratiquePct) {
      updatePayload.ratioPratiquePct = ratioPratiquePct as number;
    }
    if (accessibleHandicap !== props.initial.accessibleHandicap) {
      updatePayload.accessibleHandicap = accessibleHandicap;
    }
    if (niveau !== props.initial.niveau) {
      updatePayload.niveau = niveau;
    }
    if (prerequis.trim() !== props.initial.prerequis) {
      updatePayload.prerequis = prerequis.trim();
    }
    if (secteurCible.trim() !== props.initial.secteurCible) {
      updatePayload.secteurCible = secteurCible.trim();
    }
    if (outilsClient.trim() !== props.initial.outilsClient) {
      updatePayload.outilsClient = outilsClient.trim();
    }
    if (objectifsTexte.trim() !== props.initial.objectifsTexte.trim()) {
      updatePayload.objectifsPedagogiques = lignesVersObjectifs(objectifsTexte);
    }

    // Les moyens passent par leur PROPRE action : `updateFormationAction` ne
    // les accepte pas. `setMoyensFormationAction` porte déjà les mêmes gardes
    // (session verrouillante, bump de version, dévalidation) — elle n'avait
    // simplement aucun appelant.
    const moyensModifies = moyensTechniques.trim() !== props.initial.moyensTechniques.trim();
    const autresModifies = Object.keys(updatePayload).length > 1;

    if (!moyensModifies && !autresModifies) {
      setError("Aucune modification à enregistrer.");
      return;
    }

    startTransition(async () => {
      if (autresModifies) {
        const result = await updateFormationAction(updatePayload);
        if ("error" in result) {
          setError(result.error);
          return;
        }
      }
      if (moyensModifies) {
        const result = await setMoyensFormationAction({
          formationId: props.id as string,
          moyensTechniques: moyensTechniques.trim(),
        });
        if ("error" in result) {
          setError(result.error);
          return;
        }
      }
      setSuccess("Formation mise à jour.");
      router.refresh();
    });
  }

  // ── CSS helpers ───────────────────────────────────────────────────────────

  const labelCls =
    "block text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg-muted)] mb-[var(--space-admin-1)]";
  const inputCls =
    "w-full rounded border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-bg)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] focus:outline-none focus:ring-1 focus:ring-[color:var(--color-admin-accent)]";
  const hintCls =
    "mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]";

  // ── Rendu mode création ────────────────────────────────────────────────────

  if (props.id === undefined) {
    return (
      <form
        onSubmit={handleSubmitCreate}
        className="space-y-[var(--space-admin-5)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]"
      >
        <h3 className="text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
          Nouvelle formation
        </h3>

        {/* Offre rattachée */}
        <div>
          <label htmlFor="ff-offre" className={labelCls}>
            Offre du catalogue <span aria-hidden="true">*</span>
          </label>
          <select
            id="ff-offre"
            value={offreSiteId}
            onChange={(e) => setOffreSiteId(e.target.value)}
            required
            className={inputCls}
          >
            <option value="">— Choisir une offre —</option>
            {props.offres.map((o) => (
              <option key={o.id} value={o.id}>
                {o.code} — {o.titreFr} ({o.dureeHeuresMin}–{o.dureeHeuresMax} h)
              </option>
            ))}
          </select>
          {selectedOffre && (
            <p className={hintCls}>
              Plage autorisée : {selectedOffre.dureeHeuresMin} à {selectedOffre.dureeHeuresMax}{" "}
              heures.
            </p>
          )}
        </div>

        {/* Titre */}
        <div>
          <label htmlFor="ff-titre" className={labelCls}>
            Titre <span aria-hidden="true">*</span>
          </label>
          <input
            id="ff-titre"
            type="text"
            value={titre}
            onChange={(e) => handleTitreCreateChange(e.target.value)}
            required
            maxLength={255}
            placeholder="Ex. Formation IA générative pour les équipes techniques"
            className={inputCls}
          />
        </div>

        {/* Slug */}
        <div>
          <label htmlFor="ff-slug" className={labelCls}>
            Slug (URL)
          </label>
          <input
            id="ff-slug"
            type="text"
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setErreurSlug(null);
            }}
            aria-invalid={erreurSlug !== null}
            aria-describedby={erreurSlug !== null ? "ff-slug-erreur" : undefined}
            required
            maxLength={LONGUEUR_MAX_SLUG_FORMATION}
            placeholder="Auto-généré depuis le titre"
            className={inputCls}
          />
          <p className={hintCls}>Doit être unique. Généré automatiquement depuis le titre.</p>
          {erreurSlug && (
            <p
              id="ff-slug-erreur"
              role="alert"
              className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]"
            >
              {erreurSlug}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2">
          {/* Durée */}
          <div>
            <label htmlFor="ff-duree" className={labelCls}>
              Durée (heures) <span aria-hidden="true">*</span>
            </label>
            <input
              id="ff-duree"
              type="number"
              value={dureeHeures}
              onChange={(e) =>
                setDureeHeures(e.target.value === "" ? "" : parseInt(e.target.value, 10))
              }
              required
              min={selectedOffre?.dureeHeuresMin ?? 1}
              max={selectedOffre?.dureeHeuresMax ?? 9999}
              className={inputCls}
            />
          </div>

          {/* Modalité */}
          <div>
            <label htmlFor="ff-modalite" className={labelCls}>
              Modalité
            </label>
            <select
              id="ff-modalite"
              value={modalite}
              onChange={(e) => setModalite(e.target.value as ModaliteFormation)}
              className={inputCls}
            >
              {MODALITE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Paramètres pédagogiques — saisissables dès la création (grounding IA) */}
        <fieldset className="rounded border border-[color:var(--color-admin-border)] p-[var(--space-admin-4)]">
          <legend className="px-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg-muted)]">
            Paramètres pédagogiques (améliorent la génération IA)
          </legend>

          <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2">
            {/* Niveau */}
            <div>
              <label htmlFor="ff-create-niveau" className={labelCls}>
                Niveau des stagiaires
              </label>
              <select
                id="ff-create-niveau"
                value={niveau}
                onChange={(e) => setNiveau(e.target.value as NiveauFormation)}
                className={inputCls}
              >
                {NIVEAU_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <p className={hintCls}>Calibre profondeur, vocabulaire et difficulté.</p>
            </div>

            {/* Secteur cible */}
            <div>
              <label htmlFor="ff-create-secteur" className={labelCls}>
                Secteur / métier cible
              </label>
              <input
                id="ff-create-secteur"
                type="text"
                value={secteurCible}
                onChange={(e) => setSecteurCible(e.target.value)}
                maxLength={200}
                className={inputCls}
                placeholder="ex. cabinet d'avocats, BTP, santé…"
              />
              <p className={hintCls}>Ancre les exemples sur ce métier.</p>
            </div>
          </div>

          {/* Objectifs pédagogiques — l'entrée la plus déterminante du moteur IA.
              Sans elle, le prompt partait sur « À définir selon le niveau des
              apprenants » et les attestations sortaient sans objectifs. */}
          <div className="mt-[var(--space-admin-4)]">
            <label htmlFor="ff-create-objectifs" className={labelCls}>
              Objectifs pédagogiques
            </label>
            <textarea
              id="ff-create-objectifs"
              value={objectifsTexte}
              onChange={(e) => setObjectifsTexte(e.target.value)}
              rows={4}
              className={inputCls}
              placeholder={
                "Un objectif par ligne, verbe d'action + résultat mesurable.\n" +
                "ex. Rédiger un prompt efficace avec la méthode CRFE\n" +
                "ex. Identifier 3 tâches de son métier automatisables par l'IA"
              }
            />
            <p className={hintCls}>
              Un par ligne. C&apos;est l&apos;entrée la plus importante du moteur IA — et le texte
              repris sur les grilles d&apos;évaluation et attestations.
            </p>
          </div>

          {/* Prérequis */}
          <div className="mt-[var(--space-admin-4)]">
            <label htmlFor="ff-create-prerequis" className={labelCls}>
              Prérequis
            </label>
            <textarea
              id="ff-create-prerequis"
              value={prerequis}
              onChange={(e) => setPrerequis(e.target.value)}
              rows={2}
              maxLength={2000}
              className={inputCls}
              placeholder="Ce que le stagiaire doit déjà savoir/avoir (vide = aucun)…"
            />
          </div>

          {/* Outils client */}
          <div className="mt-[var(--space-admin-4)]">
            <label htmlFor="ff-create-outils" className={labelCls}>
              Outils / logiciels du client
            </label>
            <textarea
              id="ff-create-outils"
              value={outilsClient}
              onChange={(e) => setOutilsClient(e.target.value)}
              rows={2}
              maxLength={2000}
              className={inputCls}
              placeholder="ex. Microsoft 365, Salesforce…"
            />
          </div>
        </fieldset>

        {error && (
          <p
            role="alert"
            className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]"
          >
            {error}
          </p>
        )}

        <div className="flex items-center gap-[var(--space-admin-3)]">
          <button type="submit" disabled={isPending} className="admin-button">
            {isPending ? "Création…" : "Créer la formation"}
          </button>
        </div>
      </form>
    );
  }

  // ── Rendu mode édition ─────────────────────────────────────────────────────

  return (
    <form
      onSubmit={handleSubmitEdit}
      className="space-y-[var(--space-admin-5)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]"
    >
      <h3 className="text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
        Modifier la formation
      </h3>

      <p className="rounded border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-bg)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]">
        Toute modification d&apos;une formation validée ou publiée la repasse en
        «&nbsp;Assemblé&nbsp;» et efface la validation humaine — il faudra revalider puis republier
        (garde AI Act art. 50).
      </p>

      {/* Titre */}
      <div>
        <label htmlFor="ff-edit-titre" className={labelCls}>
          Titre
        </label>
        <input
          id="ff-edit-titre"
          type="text"
          value={titreEdit}
          onChange={(e) => setTitreEdit(e.target.value)}
          maxLength={255}
          className={inputCls}
        />
      </div>

      {/* Objectifs pédagogiques */}
      <div>
        <label htmlFor="ff-edit-objectifs" className={labelCls}>
          Objectifs pédagogiques
        </label>
        <textarea
          id="ff-edit-objectifs"
          value={objectifsTexte}
          onChange={(e) => setObjectifsTexte(e.target.value)}
          rows={4}
          className={inputCls}
          placeholder="Un objectif par ligne, verbe d'action + résultat mesurable…"
        />
        <p className={hintCls}>
          Un par ligne. Repris sur les grilles d&apos;évaluation, attestations et conventions.
        </p>
      </div>

      {/* Méthodes pédagogiques */}
      <div>
        <label htmlFor="ff-edit-methodes" className={labelCls}>
          Méthodes pédagogiques
        </label>
        <textarea
          id="ff-edit-methodes"
          value={methodesPedagogiques}
          onChange={(e) => setMethodesPedagogiques(e.target.value)}
          rows={4}
          className={inputCls}
          placeholder="Décrivez les méthodes pédagogiques employées…"
        />
      </div>

      {/* Moyens techniques — off.17 / off.18 ⭐
          Ils s'impriment sur le PROGRAMME DE FORMATION remis au client
          (`programme-formation.tsx:231`). Avant le 2026-08-25, la valeur venait
          d'une constante figée appliquée à TOUT le catalogue à l'import
          (`catalog-import.ts:83`) et aucun écran ne l'éditait : chaque formation
          déclarait donc les mêmes moyens, quelle que soit la prestation. */}
      <div>
        <label htmlFor="ff-edit-moyens" className={labelCls}>
          Moyens techniques et d&apos;encadrement
        </label>
        <textarea
          id="ff-edit-moyens"
          value={moyensTechniques}
          onChange={(e) => setMoyensTechniques(e.target.value)}
          rows={4}
          className={inputCls}
          placeholder="Salle, plateforme, matériel, encadrement mobilisé pour CETTE formation…"
        />
        <p className={hintCls}>
          Imprimés sur le programme de formation remis au client. Les indicateurs 17 et 18 demandent
          des moyens <strong>adaptés à la prestation</strong> : une phrase identique sur tout le
          catalogue montre qu&apos;ils ont été déclarés une fois, pas adaptés.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2">
        {/* Seuil de réussite */}
        <div>
          <label htmlFor="ff-edit-seuil" className={labelCls}>
            Seuil de réussite (%)
          </label>
          <input
            id="ff-edit-seuil"
            type="number"
            value={seuilReussitePct}
            onChange={(e) =>
              setSeuilReussitePct(e.target.value === "" ? "" : parseInt(e.target.value, 10))
            }
            min={0}
            max={100}
            className={inputCls}
          />
        </div>

        {/* Ratio pratique */}
        <div>
          <label htmlFor="ff-edit-ratio" className={labelCls}>
            Ratio pratique (%)
          </label>
          <input
            id="ff-edit-ratio"
            type="number"
            value={ratioPratiquePct}
            onChange={(e) =>
              setRatioPratiquePct(e.target.value === "" ? "" : parseInt(e.target.value, 10))
            }
            min={0}
            max={100}
            className={inputCls}
          />
          <p className={hintCls}>Requis ≥ plancher Qualiopi pour publier.</p>
        </div>
      </div>

      {/* Accessibilité handicap */}
      <div className="flex items-center gap-[var(--space-admin-2)]">
        <input
          id="ff-edit-handicap"
          type="checkbox"
          checked={accessibleHandicap}
          onChange={(e) => setAccessibleHandicap(e.target.checked)}
          className="h-4 w-4 rounded border-[color:var(--color-admin-border)] text-[color:var(--color-admin-accent)] focus:ring-[color:var(--color-admin-accent)]"
        />
        <label
          htmlFor="ff-edit-handicap"
          className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]"
        >
          Accessible aux personnes en situation de handicap (référent handicap)
        </label>
      </div>

      {/* ── Paramètres pédagogiques (enrichissent la génération IA) ── */}
      <fieldset className="rounded border border-[color:var(--color-admin-border)] p-[var(--space-admin-4)]">
        <legend className="px-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg-muted)]">
          Paramètres pédagogiques (améliorent la génération IA)
        </legend>

        <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2">
          {/* Niveau */}
          <div>
            <label htmlFor="ff-edit-niveau" className={labelCls}>
              Niveau des stagiaires
            </label>
            <select
              id="ff-edit-niveau"
              value={niveau}
              onChange={(e) => setNiveau(e.target.value as NiveauFormation)}
              className={inputCls}
            >
              {NIVEAU_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className={hintCls}>Calibre profondeur, vocabulaire et difficulté.</p>
          </div>

          {/* Secteur cible */}
          <div>
            <label htmlFor="ff-edit-secteur" className={labelCls}>
              Secteur / métier cible
            </label>
            <input
              id="ff-edit-secteur"
              type="text"
              value={secteurCible}
              onChange={(e) => setSecteurCible(e.target.value)}
              maxLength={200}
              className={inputCls}
              placeholder="ex. cabinet d'avocats, BTP, santé…"
            />
            <p className={hintCls}>Ancre les exemples sur ce métier.</p>
          </div>
        </div>

        {/* Prérequis */}
        <div className="mt-[var(--space-admin-4)]">
          <label htmlFor="ff-edit-prerequis" className={labelCls}>
            Prérequis
          </label>
          <textarea
            id="ff-edit-prerequis"
            value={prerequis}
            onChange={(e) => setPrerequis(e.target.value)}
            rows={2}
            maxLength={2000}
            className={inputCls}
            placeholder="Ce que le stagiaire doit déjà savoir/avoir (vide = aucun)…"
          />
        </div>

        {/* Outils client */}
        <div className="mt-[var(--space-admin-4)]">
          <label htmlFor="ff-edit-outils" className={labelCls}>
            Outils / logiciels du client
          </label>
          <textarea
            id="ff-edit-outils"
            value={outilsClient}
            onChange={(e) => setOutilsClient(e.target.value)}
            rows={2}
            maxLength={2000}
            className={inputCls}
            placeholder="ex. Microsoft 365, Salesforce…"
          />
        </div>
      </fieldset>

      {error && (
        <p
          role="alert"
          className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-success)]"
        >
          {success}
        </p>
      )}

      <div className="flex items-center gap-[var(--space-admin-3)]">
        <button type="submit" disabled={isPending} className="admin-button">
          {isPending ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
      </div>
    </form>
  );
}
