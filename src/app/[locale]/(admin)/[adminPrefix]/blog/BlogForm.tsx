"use client";
// use-client: useActionState + useState pour wizard tabs FR/EN + Tiptap editor bind.

import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { useRefusSurChamp } from "@/components/admin/useRefusSurChamp";
import { useParams, useRouter } from "next/navigation";
import { upsertArticleAction, type UpsertArticleState } from "@/features/admin-blog/actions";
import { versSaisieParis } from "@/features/admin-blog/date-paris";
import { TiptapEditor } from "@/components/admin/TiptapEditor";
import { AdminConflictDialog } from "@/components/admin/ui";
import {
  CHAMP_FORCER_ECRASEMENT,
  CHAMP_VERSION_ATTENDUE,
} from "@/server/concurrence/version-attendue";

const init: UpsertArticleState = { ok: false, error: "" };

interface SelectOption {
  id: string;
  slug: string;
  name: string;
}
interface TagOption {
  id: string;
  slug: string;
  nameFr: string;
}

interface ArticleInitial {
  id: string;
  authorId: string | null;
  categoryId: string | null;
  featuredImage: string | null;
  featuredImageAltFr?: string | null;
  featuredImagePhotographerName?: string | null;
  featuredImagePhotographerUrl?: string | null;
  status: string;
  publishedAt: Date | null;
  readingTime: number | null;
  commentsEnabled: boolean;
  tagIds: string[];
  /**
   * `updatedAt` au moment du chargement. Renvoye tel quel a la sauvegarde pour
   * que l'action detecte un ecrasement. Optionnel : un ecran qui ne le fournit
   * pas retrouve exactement le comportement d'avant — jamais un refus.
   */
  updatedAt?: Date | string | null;
  fr: TranslationInitial;
  en: TranslationInitial;
}
interface TranslationInitial {
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  metaTitle: string | null;
  metaDescription: string | null;
  ogImage: string | null;
}

interface Props {
  authors: ReadonlyArray<SelectOption>;
  categories: ReadonlyArray<SelectOption>;
  tags: ReadonlyArray<TagOption>;
  initial?: ArticleInitial;
}

export function BlogForm({ authors, categories, tags, initial }: Props) {
  const [state, formAction, pending] = useActionState(upsertArticleAction, init);
  const [, demarrer] = useTransition();
  const router = useRouter();
  const params = useParams<{ adminPrefix?: string }>();
  const adminPrefix = typeof params?.adminPrefix === "string" ? params.adminPrefix : null;
  // Version de l'article telle que la base la connait : celle du chargement, puis celle que renvoie
  // chaque enregistrement reussi (sinon le second enregistrement se met en conflit avec le premier).
  const [version, setVersion] = useState<Date | string | null>(initial?.updatedAt ?? null);
  const [activeLocale, setActiveLocale] = useState<"fr" | "en">("fr");
  const [etatVu, setEtatVu] = useState(state);
  if (state !== etatVu) {
    setEtatVu(state);
    if (state.ok && state.updatedAt) setVersion(state.updatedAt);
    if ("onglet" in state && state.onglet) setActiveLocale(state.onglet);
  }
  // Le formulaire de creation ne porte pas l'id : apres une creation reussie on ouvre la page
  // d'edition de l'article cree (un second clic en creerait un second).
  const idCree = state.ok && state.created && !initial?.id ? state.id : null;
  useEffect(() => {
    if (idCree && adminPrefix) router.push(`/fr/${adminPrefix}/blog/${idCree}`);
  }, [idCree, adminPrefix, router]);
  // F131 — l'URL de la photo pilote les champs de crédit : visibles pour une photo Unsplash, ou
  // (alt seul) quand l'URL a changé. Préremplis avec l'existant ; l'action refuse une photo
  // Unsplash changée sans nom, lien et texte alternatif en français.
  const [urlPhoto, setUrlPhoto] = useState(initial?.featuredImage ?? "");
  // (Le module d'images ne va jamais dans le navigateur : test d'hôte local ; l'action refait la
  // vraie vérification côté serveur.)
  const photoUnsplash = /^https:\/\/images\.unsplash\.com([:/?#]|$)/i.test(urlPhoto.trim());
  const photoChangee = urlPhoto.trim() !== (initial?.featuredImage ?? "").trim();
  // Nouvelle photo : jamais le nom, le lien ni l'alt de l'ancienne, sinon faux crédit.
  const creditInitial = photoChangee ? undefined : initial;
  const montrerAltPhoto = urlPhoto.trim() !== "" && (photoUnsplash || photoChangee);
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set(initial?.tagIds ?? []));
  // 🔑 Le formulaire n'est PAS re-soumis par du code : on arme le champ cache
  // puis on demande au navigateur de renvoyer le formulaire. Reconstruire la
  // soumission a la main obligerait a recopier les champs — dont le corps
  // Tiptap — et une recopie derive.
  const formRef = useRef<HTMLFormElement | null>(null);
  const forcerRef = useRef<HTMLInputElement | null>(null);
  const conflit = !state.ok && "conflit" in state ? state.conflit : null;
  const idRefus = useId();
  useRefusSurChamp(formRef, state, "champ" in state ? state.champ : undefined, idRefus);

  function ecraser() {
    if (!forcerRef.current || !formRef.current) return;
    forcerRef.current.value = "1";
    formRef.current.requestSubmit();
  }

  // 🔑 Envoi par onSubmit + transition, PAS par `<form action>` : React 19 remet un
  // formulaire à action à ses valeurs initiales dès la fin de l'action, ce qui
  // effaçait la saisie après un refus. Ici le formulaire n'est jamais réinitialisé.
  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const donnees = new FormData(form);
    // Désarme « Écraser » dès l'envoi : le formulaire n'étant plus réinitialisé,
    // un champ resté à « 1 » contournerait le verrou de version à l'envoi suivant.
    if (forcerRef.current) forcerRef.current.value = "";
    demarrer(() => formAction(donnees));
  }

  function toggleTag(tagId: string) {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) next.delete(tagId);
      else next.add(tagId);
      return next;
    });
  }

  return (
    <form ref={formRef} onSubmit={soumettre} className="admin-form">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      {/* Verrou optimiste — la version chargee part avec la sauvegarde. */}
      {version ? (
        <input
          type="hidden"
          name={CHAMP_VERSION_ATTENDUE}
          value={new Date(version).toISOString()}
        />
      ) : null}
      {/* Arme UNIQUEMENT par le bouton « Ecraser » du dialogue de conflit.
          Remis a vide a chaque rendu : un ecrasement ne doit jamais etre
          reconduit silencieusement a la sauvegarde suivante. */}
      <input ref={forcerRef} type="hidden" name={CHAMP_FORCER_ECRASEMENT} defaultValue="" />

      {/* Bloc structurel */}
      <div className="admin-form-row">
        <div className="admin-field">
          <label htmlFor="status" className="admin-label">
            Statut
          </label>
          <select
            id="status"
            name="status"
            defaultValue={initial?.status ?? "draft"}
            className="admin-input"
            disabled={pending}
          >
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
            <option value="archived">Archivé</option>
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="publishedAt" className="admin-label">
            Date publication (heure de Paris)
          </label>
          <input
            id="publishedAt"
            name="publishedAt"
            type="datetime-local"
            defaultValue={
              initial?.publishedAt ? versSaisieParis(new Date(initial.publishedAt)) : ""
            }
            className="admin-input"
            disabled={pending}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="readingTime" className="admin-label">
            Temps lecture (min)
          </label>
          <input
            id="readingTime"
            name="readingTime"
            type="number"
            min={0}
            defaultValue={initial?.readingTime ?? ""}
            className="admin-input"
            disabled={pending}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="commentsEnabled" className="admin-label">
            Commentaires
          </label>
          <label className="admin-checkbox-label">
            <input
              id="commentsEnabled"
              name="commentsEnabled"
              type="checkbox"
              defaultChecked={initial?.commentsEnabled ?? false}
              disabled={pending}
            />
            <span>Activer</span>
          </label>
        </div>
      </div>

      <div className="admin-form-row">
        <div className="admin-field">
          <label htmlFor="authorId" className="admin-label">
            Auteur
          </label>
          <select
            id="authorId"
            name="authorId"
            defaultValue={initial?.authorId ?? ""}
            className="admin-input"
            disabled={pending}
          >
            <option value="">— (non assigné)</option>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="categoryId" className="admin-label">
            Catégorie
          </label>
          <select
            id="categoryId"
            name="categoryId"
            defaultValue={initial?.categoryId ?? ""}
            className="admin-input"
            disabled={pending}
          >
            <option value="">— (non assignée)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="featuredImage" className="admin-label">
            Image de couverture (URL)
          </label>
          <input
            id="featuredImage"
            name="featuredImage"
            type="url"
            value={urlPhoto}
            onChange={(e) => setUrlPhoto(e.target.value)}
            className="admin-input"
            disabled={pending}
            placeholder="https://…"
          />
        </div>
      </div>

      {montrerAltPhoto ? (
        <div key={photoChangee ? "photo-changee" : "photo-initiale"} className="admin-form-row">
          {photoUnsplash ? (
            <>
              <div className="admin-field">
                <label htmlFor="featuredImagePhotographerName" className="admin-label">
                  Photographe (Unsplash)
                </label>
                <input
                  id="featuredImagePhotographerName"
                  name="featuredImagePhotographerName"
                  type="text"
                  defaultValue={creditInitial?.featuredImagePhotographerName ?? ""}
                  className="admin-input"
                  disabled={pending}
                />
              </div>
              <div className="admin-field">
                <label htmlFor="featuredImagePhotographerUrl" className="admin-label">
                  Lien de la page du photographe
                </label>
                <input
                  id="featuredImagePhotographerUrl"
                  name="featuredImagePhotographerUrl"
                  type="url"
                  defaultValue={creditInitial?.featuredImagePhotographerUrl ?? ""}
                  className="admin-input"
                  disabled={pending}
                  placeholder="https://unsplash.com/@…"
                />
              </div>
            </>
          ) : null}
          <div className="admin-field">
            <label htmlFor="featuredImageAltFr" className="admin-label">
              Texte alternatif de la photo (en français)
            </label>
            <input
              id="featuredImageAltFr"
              name="featuredImageAltFr"
              type="text"
              defaultValue={creditInitial?.featuredImageAltFr ?? ""}
              className="admin-input"
              disabled={pending}
              maxLength={255}
            />
          </div>
        </div>
      ) : null}

      {/* Tags */}
      <div className="admin-field">
        <label className="admin-label">Tags ({selectedTags.size} sélectionnés)</label>
        <div className="admin-tags-grid">
          {tags.map((t) => (
            <label key={t.id} className="admin-tag-checkbox">
              <input
                type="checkbox"
                name="tagIds"
                value={t.id}
                checked={selectedTags.has(t.id)}
                onChange={() => toggleTag(t.id)}
                disabled={pending}
              />
              <span>{t.nameFr}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Tabs FR / EN */}
      <div className="admin-tabs">
        <button
          type="button"
          onClick={() => setActiveLocale("fr")}
          className={activeLocale === "fr" ? "admin-tab admin-tab-active" : "admin-tab"}
        >
          Contenu FR
        </button>
        <button
          type="button"
          onClick={() => setActiveLocale("en")}
          className={activeLocale === "en" ? "admin-tab admin-tab-active" : "admin-tab"}
        >
          Contenu EN (facultatif)
        </button>
      </div>

      {/* FR content (toujours render mais display:none si tab inactive — pour preserver state) */}
      <div className={activeLocale === "fr" ? "admin-tab-content" : "admin-tab-content-hidden"}>
        <TranslationFields prefix="fr" initial={initial?.fr} disabled={pending} />
      </div>
      <div className={activeLocale === "en" ? "admin-tab-content" : "admin-tab-content-hidden"}>
        <TranslationFields prefix="en" initial={initial?.en} disabled={pending} />
      </div>

      {conflit ? (
        <AdminConflictDialog
          open
          resourceLabel="cet article"
          serverUpdatedAt={conflit.versionServeur}
          localUpdatedAt={conflit.versionLocale}
          onOverride={ecraser}
          onCancel={() => {
            // Rien a defaire : aucune ecriture n'a eu lieu. On rend la main a
            // l'editeur, qui garde sa saisie intacte — c'est tout l'interet
            // d'avoir verifie AVANT d'ecrire.
            if (forcerRef.current) forcerRef.current.value = "";
          }}
        />
      ) : null}

      {state.ok ? (
        <p role="status" className="admin-alert admin-alert-success">
          {state.created ? "Article créé" : "Article mis à jour"}.
        </p>
      ) : "error" in state && state.error ? (
        <p id={idRefus} role="alert" className="admin-alert admin-alert-error">
          {state.error}
        </p>
      ) : null}

      <button type="submit" disabled={pending || idCree !== null} className="admin-button">
        {pending ? "Enregistrement…" : initial?.id ? "Mettre à jour" : "Créer"}
      </button>
    </form>
  );
}

function TranslationFields({
  prefix,
  initial,
  disabled,
}: {
  prefix: "fr" | "en";
  initial: TranslationInitial | undefined;
  disabled: boolean;
}) {
  const labels =
    prefix === "fr"
      ? { title: "Titre", slug: "Slug", excerpt: "Chapeau", body: "Corps de l'article" }
      : { title: "Titre", slug: "Slug", excerpt: "Chapeau", body: "Corps de l'article" };

  return (
    <>
      <div className="admin-form-row">
        <div className="admin-field">
          <label htmlFor={`${prefix}_title`} className="admin-label">
            {labels.title}
          </label>
          <input
            id={`${prefix}_title`}
            name={`${prefix}_title`}
            type="text"
            required={prefix === "fr"}
            minLength={3}
            maxLength={255}
            defaultValue={initial?.title ?? ""}
            className="admin-input"
            disabled={disabled}
          />
        </div>
        <div className="admin-field">
          <label htmlFor={`${prefix}_slug`} className="admin-label">
            {labels.slug}
          </label>
          <input
            id={`${prefix}_slug`}
            name={`${prefix}_slug`}
            type="text"
            required={prefix === "fr"}
            pattern="[a-z0-9\-]+"
            title="Minuscules, chiffres et tirets uniquement — sans espace ni accent."
            defaultValue={initial?.slug ?? ""}
            className="admin-input"
            disabled={disabled}
          />
        </div>
      </div>

      <div className="admin-field">
        <label htmlFor={`${prefix}_excerpt`} className="admin-label">
          {labels.excerpt}
        </label>
        <textarea
          id={`${prefix}_excerpt`}
          name={`${prefix}_excerpt`}
          rows={2}
          maxLength={500}
          defaultValue={initial?.excerpt ?? ""}
          className="admin-input admin-textarea"
          disabled={disabled}
        />
      </div>

      <div className="admin-field">
        <label className="admin-label">{labels.body}</label>
        <TiptapEditor
          name={`${prefix}_body`}
          initialHtml={initial?.body ?? ""}
          placeholder={prefix === "fr" ? "Rédigez l'article…" : "Rédigez l'article…"}
        />
      </div>

      <div className="admin-form-row">
        <div className="admin-field">
          <label htmlFor={`${prefix}_metaTitle`} className="admin-label">
            Méta-titre (max 70)
          </label>
          <input
            id={`${prefix}_metaTitle`}
            name={`${prefix}_metaTitle`}
            type="text"
            maxLength={70}
            defaultValue={initial?.metaTitle ?? ""}
            className="admin-input"
            disabled={disabled}
          />
        </div>
        <div className="admin-field">
          <label htmlFor={`${prefix}_metaDescription`} className="admin-label">
            Méta-description (≤ 160)
          </label>
          <input
            id={`${prefix}_metaDescription`}
            name={`${prefix}_metaDescription`}
            type="text"
            maxLength={160}
            defaultValue={initial?.metaDescription ?? ""}
            className="admin-input"
            disabled={disabled}
          />
        </div>
        <div className="admin-field">
          <label htmlFor={`${prefix}_ogImage`} className="admin-label">
            URL de l&apos;image OG
          </label>
          <input
            id={`${prefix}_ogImage`}
            name={`${prefix}_ogImage`}
            type="url"
            defaultValue={initial?.ogImage ?? ""}
            className="admin-input"
            disabled={disabled}
          />
        </div>
      </div>
    </>
  );
}
