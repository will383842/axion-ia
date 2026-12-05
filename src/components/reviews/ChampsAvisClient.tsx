// Champs du formulaire d'avis CLIENT (plan §3.5, L4) — composant sans état ni JavaScript, partagé
// par le dépôt spontané (`ReviewSubmissionForm`, client) et la page à jeton (serveur).
// 7 champs obligatoires, le reste facultatif ; tout tient sur un écran.

import { CLIENT_SECTORS } from "@/content/sectors";
import { OFFRES } from "@/lib/reviews/offres";
import { TAILLES_ENTREPRISE, libelleTailleEntreprise } from "@/lib/reviews/config";
import { REVIEW_COMMENT_MAX, REVIEW_COMMENT_MIN } from "@/lib/schemas/review-submission-schema";
import { NoteEtoiles } from "@/components/reviews/NoteEtoiles";

// 16 px sous `sm` : en dessous, Safari iOS zoome sur le champ (garde : `formulaires-mobile-first.spec.ts`).
export const CHAMP =
  "border-border-strong bg-paper focus:border-terracotta focus:ring-terracotta/25 w-full rounded-lg border px-3.5 py-2.5 text-[16px] sm:text-sm outline-none transition-colors focus:ring-4";
const LABEL = "text-fg mb-1.5 block text-sm font-medium";
const SECTION = "font-serif text-xl font-semibold border-l-4 border-terracotta pl-3 leading-tight";

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export interface ValeursInitiales {
  offre?: string | null;
  mois?: number | null;
  annee?: number | null;
  prenom?: string | null;
  entreprise?: string | null;
}

interface Props {
  /** Dépôt spontané : l'e-mail est demandé. Lien à jeton : il est connu, on ne le redemande pas. */
  avecEmail: boolean;
  desactive?: boolean;
  valeurs?: ValeursInitiales;
}

export function ChampsAvisClient({ avecEmail, desactive = false, valeurs = {} }: Props) {
  const anneeCourante = new Date().getFullYear();
  const annees = Array.from({ length: 6 }, (_, i) => anneeCourante - i).filter((a) => a >= 2020);
  return (
    <>
      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>⭐ Votre avis</legend>
        <NoteEtoiles desactive={desactive} />
        <div>
          <label htmlFor="offre" className={LABEL}>
            Quelle prestation avez-vous vécue ? *
          </label>
          <select
            id="offre"
            name="offre"
            required
            defaultValue={valeurs.offre ?? ""}
            className={CHAMP}
            disabled={desactive}
          >
            <option value="" disabled>
              Choisir…
            </option>
            {OFFRES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.libelle}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="experienceMois" className={LABEL}>
              Mois de la prestation *
            </label>
            <select
              id="experienceMois"
              name="experienceMois"
              required
              defaultValue={valeurs.mois ? String(valeurs.mois) : ""}
              className={CHAMP}
              disabled={desactive}
            >
              <option value="" disabled>
                Choisir…
              </option>
              {MOIS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="experienceAnnee" className={LABEL}>
              Année *
            </label>
            <select
              id="experienceAnnee"
              name="experienceAnnee"
              required
              defaultValue={valeurs.annee ? String(valeurs.annee) : ""}
              className={CHAMP}
              disabled={desactive}
            >
              <option value="" disabled>
                Choisir…
              </option>
              {annees.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="comment" className={LABEL}>
            Votre avis *
          </label>
          <textarea
            id="comment"
            name="comment"
            required
            rows={6}
            minLength={REVIEW_COMMENT_MIN}
            maxLength={REVIEW_COMMENT_MAX}
            className={CHAMP}
            disabled={desactive}
            aria-describedby="comment-aide"
            placeholder={
              "Quel problème aviez-vous avant ?\nQu'est-ce qui a changé ?\nÀ qui le conseilleriez-vous ?"
            }
          />
          <p id="comment-aide" className="text-fg-muted mt-1 text-xs">
            {REVIEW_COMMENT_MIN} caractères au minimum. Pour vous aider : quel problème aviez-vous
            avant ? Qu&apos;est-ce qui a changé ? À qui le conseilleriez-vous ?
          </p>
        </div>
        <div>
          <label htmlFor="title" className={LABEL}>
            Titre (facultatif)
          </label>
          <input
            id="title"
            name="title"
            maxLength={160}
            className={CHAMP}
            disabled={desactive}
            placeholder="En quelques mots…"
          />
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>👤 Vous</legend>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="firstName" className={LABEL}>
              Prénom *
            </label>
            <input
              id="firstName"
              name="firstName"
              required
              maxLength={80}
              defaultValue={valeurs.prenom ?? ""}
              autoComplete="given-name"
              className={CHAMP}
              disabled={desactive}
            />
          </div>
          <div>
            <label htmlFor="lastName" className={LABEL}>
              Nom *
            </label>
            <input
              id="lastName"
              name="lastName"
              required
              maxLength={80}
              autoComplete="family-name"
              className={CHAMP}
              disabled={desactive}
            />
            <p className="text-fg-muted mt-1 text-xs">
              Seule l&apos;initiale sera affichée (par exemple « Marie D. »).
            </p>
          </div>
          {avecEmail ? (
            <div className="md:col-span-2">
              <label htmlFor="email" className={LABEL}>
                E-mail *
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                maxLength={180}
                autoComplete="email"
                className={CHAMP}
                disabled={desactive}
              />
              <p className="text-fg-muted mt-1 text-xs">
                Jamais publié. Il sert à vérifier votre avis.
              </p>
            </div>
          ) : null}
          <div className="md:col-span-2">
            <label htmlFor="companyName" className={LABEL}>
              Entreprise (facultatif)
            </label>
            <input
              id="companyName"
              name="companyName"
              maxLength={200}
              defaultValue={valeurs.entreprise ?? ""}
              autoComplete="organization"
              className={CHAMP}
              disabled={desactive}
            />
            <label className="mt-2 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="entrepriseAffichee"
                className="mt-1 h-4 w-4"
                disabled={desactive}
              />
              <span>Afficher le nom de mon entreprise avec mon avis</span>
            </label>
          </div>
          <div>
            <label htmlFor="authorRole" className={LABEL}>
              Votre fonction (facultatif)
            </label>
            <input
              id="authorRole"
              name="authorRole"
              maxLength={80}
              className={CHAMP}
              disabled={desactive}
              placeholder="Par exemple : gérante"
            />
          </div>
          <div>
            <label htmlFor="companySize" className={LABEL}>
              Taille de l&apos;entreprise (facultatif)
            </label>
            <select id="companySize" name="companySize" className={CHAMP} disabled={desactive}>
              <option value="">—</option>
              {TAILLES_ENTREPRISE.map((t) => (
                <option key={t} value={t}>
                  {libelleTailleEntreprise(t)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="clientSector" className={LABEL}>
              Secteur d&apos;activité (facultatif)
            </label>
            <select id="clientSector" name="clientSector" className={CHAMP} disabled={desactive}>
              <option value="">—</option>
              {CLIENT_SECTORS.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.emoji} {s.labelFr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="city" className={LABEL}>
              Ville (facultatif)
            </label>
            <input
              id="city"
              name="city"
              maxLength={120}
              autoComplete="address-level2"
              className={CHAMP}
              disabled={desactive}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>📷 Photo (facultative)</legend>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <span className={LABEL}>Votre portrait ou le logo de votre entreprise</span>
            <label
              htmlFor="photo"
              className="border-terracotta/45 bg-terracotta-soft/40 text-terracotta-deep hover:bg-terracotta-soft hover:border-terracotta focus-within:ring-terracotta/30 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3.5 text-sm font-semibold shadow-sm transition-colors focus-within:ring-4"
            >
              Choisir une photo
              <input
                id="photo"
                name="photo"
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={desactive}
              />
            </label>
            <p className="text-fg-muted mt-1 text-xs">
              JPG, PNG, WebP ou HEIC, 5 Mo au plus. Elle n&apos;est publiée qu&apos;après relecture.
              Sans photo, un avatar Axion-IA est créé automatiquement.
            </p>
          </div>
          <div>
            <label htmlFor="photoKind" className={LABEL}>
              Type de photo
            </label>
            <select id="photoKind" name="photoKind" className={CHAMP} disabled={desactive}>
              <option value="portrait">Portrait</option>
              <option value="logo">Logo d&apos;entreprise</option>
            </select>
          </div>
        </div>
      </fieldset>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="consent"
          required
          className="mt-1 h-4 w-4"
          disabled={desactive}
        />
        <span>
          J&apos;ai vécu cette prestation. Je n&apos;ai reçu aucune contrepartie pour cet avis.
          J&apos;accepte sa publication après relecture, selon la{" "}
          {/* Lien simple : la page « charte » arrive avec le lot L2 (route typée ajoutée alors). */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/fr/avis/charte" className="text-primary underline">
            charte des avis
          </a>
          .
        </span>
      </label>
    </>
  );
}
