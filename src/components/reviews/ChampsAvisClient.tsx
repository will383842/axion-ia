// Champs du formulaire d'avis CLIENT (plan §3.5, L4) — composant sans état, partagé
// par le dépôt spontané (`ReviewSubmissionForm`) et la page à jeton (`FormulaireAvisClient`).
// 7 champs obligatoires, le reste facultatif ; tout tient sur un écran.

import { Star, User } from "lucide-react";
import { CLIENT_SECTORS } from "@/content/sectors";
import { OFFRES } from "@/lib/reviews/offres";
import { TAILLES_ENTREPRISE, libelleTailleEntreprise } from "@/lib/reviews/config";
import { REVIEW_COMMENT_MAX, REVIEW_COMMENT_MIN } from "@/lib/schemas/review-submission-schema";
import { NoteEtoiles } from "@/components/reviews/NoteEtoiles";
import { ChampPhoto } from "@/components/reviews/ChampPhoto";
import type { SaisieAvis } from "@/components/reviews/etat-formulaire";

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
  /** Ce que la personne avait saisi, rendu après un refus du serveur : passe avant `valeurs`. */
  saisie?: SaisieAvis | undefined;
  /** Pages 2027 seulement : les champs facultatifs sont repliés. Absent/faux = affichage historique, inchangé. */
  replie?: boolean;
}

export function ChampsAvisClient({
  avecEmail,
  desactive = false,
  valeurs = {},
  saisie,
  replie = false,
}: Props) {
  /** Valeur de départ d'un champ : la saisie si elle existe (même vide), sinon ce que l'on sait déjà. */
  const depart = (nom: string, connu: string | number | null | undefined = ""): string =>
    saisie ? (saisie[nom] ?? "") : String(connu ?? "");
  /** Case rendue cochée seulement si la personne l'avait cochée elle-même. */
  const coche = (nom: string) => ({ defaultChecked: Boolean(saisie?.[nom]) });
  const anneeCourante = new Date().getFullYear();
  const annees = Array.from({ length: 6 }, (_, i) => anneeCourante - i).filter((a) => a >= 2020);
  const facultatifs = (
    <>
      <div className="md:col-span-2">
        <label htmlFor="companyName" className={LABEL}>
          Entreprise (facultatif)
        </label>
        <input
          id="companyName"
          name="companyName"
          maxLength={200}
          defaultValue={depart("companyName", valeurs.entreprise)}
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
            {...coche("entrepriseAffichee")}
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
          defaultValue={depart("authorRole")}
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
        <select
          id="companySize"
          name="companySize"
          defaultValue={depart("companySize")}
          className={CHAMP}
          disabled={desactive}
        >
          <option value="">Non précisé</option>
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
        <select
          id="clientSector"
          name="clientSector"
          defaultValue={depart("clientSector")}
          className={CHAMP}
          disabled={desactive}
        >
          <option value="">Non précisé</option>
          {CLIENT_SECTORS.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.labelFr}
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
          defaultValue={depart("city")}
          maxLength={120}
          autoComplete="address-level2"
          className={CHAMP}
          disabled={desactive}
        />
      </div>
    </>
  );
  return (
    <>
      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>
          <span className="flex items-center gap-2">
            <Star aria-hidden="true" strokeWidth={2} className="text-terracotta size-5 shrink-0" />
            Votre avis
          </span>
        </legend>
        <NoteEtoiles desactive={desactive} valeur={saisie?.["rating"]} />
        <div>
          <label htmlFor="offre" className={LABEL}>
            Quelle prestation avez-vous vécue ? *
          </label>
          <select
            id="offre"
            name="offre"
            required
            defaultValue={depart("offre", valeurs.offre)}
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
              defaultValue={depart("experienceMois", valeurs.mois)}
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
              defaultValue={depart("experienceAnnee", valeurs.annee)}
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
            defaultValue={depart("comment")}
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
            defaultValue={depart("title")}
            maxLength={160}
            className={CHAMP}
            disabled={desactive}
            placeholder="En quelques mots…"
          />
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>
          <span className="flex items-center gap-2">
            <User aria-hidden="true" strokeWidth={2} className="text-terracotta size-5 shrink-0" />
            Vous
          </span>
        </legend>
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
              defaultValue={depart("firstName", valeurs.prenom)}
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
              defaultValue={depart("lastName")}
              required
              maxLength={80}
              autoComplete="family-name"
              className={CHAMP}
              disabled={desactive}
            />
            <p className="text-fg-muted mt-1 text-xs">
              Seule l&apos;initiale sera affichée (par exemple « Marie D. »).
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
          {replie ? null : facultatifs}
        </div>
        {replie ? (
          /* 2027 : champs facultatifs repliés (téléphone d'abord) ; ils restent dans le formulaire et sont envoyés même fermés. */
          <details className="group border-border-strong rounded-lg border">
            {/* Le remplissage est sur le résumé : toute la ligne (et pas seulement le texte) ouvre le repli. */}
            <summary className="text-fg flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
              Précisions facultatives (entreprise, fonction, ville…)
              <span
                aria-hidden="true"
                className="text-terracotta text-2xl leading-none font-bold transition-transform group-open:rotate-45 motion-reduce:transition-none"
              >
                +
              </span>
            </summary>
            <div className="grid gap-4 px-3.5 pt-1 pb-4 md:grid-cols-2">{facultatifs}</div>
          </details>
        ) : null}
      </fieldset>

      <ChampPhoto desactive={desactive} avecType type={saisie?.["photoKind"]} />

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="consent"
          required
          className="mt-1 h-4 w-4"
          disabled={desactive}
          {...coche("consent")}
        />
        <span>
          J&apos;ai vécu cette prestation. Je n&apos;ai reçu aucune contrepartie pour cet avis.
          J&apos;accepte sa publication après relecture, selon la{" "}
          {/* Lien simple : la page « charte » arrive avec le lot L2 (route typée ajoutée alors). */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/fr/avis/charte" className="text-terracotta-deep underline">
            charte des avis
          </a>
          .
        </span>
      </label>
    </>
  );
}
