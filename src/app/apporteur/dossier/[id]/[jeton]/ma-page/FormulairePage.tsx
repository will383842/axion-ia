"use client";
// use-client: aperçu local de la photo, réduction avant envoi, case d'accord et état d'envoi.

// Formulaire de l'écran « Ma page sur le site » (lot 39, PR 4). Pensé pour le téléphone : champs de 48 px
// et plus, texte de 16 px (pas de zoom automatique sur iPhone), un seul bouton d'envoi en bas. La photo se
// choisit dans la bibliothèque, l'appareil photo ou les fichiers (Android comme iPhone) ; elle est réduite dans
// le navigateur avant l'envoi, car une photo de téléphone dépasse souvent la limite de 5 Mo. Les champs ne sont
// jamais vidés après une erreur. Toute la validation fait foi côté serveur.

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { demanderMaPageAction } from "./actions";
import { TEXTES_PAGE as T } from "./textes";

export interface QuestionPage {
  readonly id: string;
  readonly libelle: string;
  readonly obligatoire: boolean;
  readonly max: number;
}

const COTE_MAX = 1600;
const OCTETS_MAX = 5 * 1024 * 1024;

/** Réduit la photo (côté long 1600 px, JPEG) ; en cas d'échec, garde l'original s'il passe la limite. */
async function reduire(f: File): Promise<File | null> {
  try {
    const img = await createImageBitmap(f, { imageOrientation: "from-image" });
    const k = Math.min(1, COTE_MAX / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const ctx = c.getContext("2d");
    if (ctx) {
      // Fond blanc : un PNG transparent deviendrait noir en JPEG.
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
    }
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    if (blob && blob.size > 0) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    /* navigateur sans réduction : l'original part tel quel s'il est assez léger */
  }
  return f.size <= OCTETS_MAX ? f : null;
}

const champ =
  "border-border-strong bg-paper focus:border-terracotta focus:outline-terracotta mt-1 block min-h-[52px] w-full rounded-xl border px-3.5 text-[17px] focus:outline-2 focus:outline-offset-1";
const etiquette = "text-fg-soft block text-[15px] font-semibold";
const aide = "text-fg-soft mt-1 text-[15px]";
const titre = "font-serif text-[22px] font-medium";

export function FormulairePage({
  id,
  jeton,
  prenom,
  questions,
  aDejaUnePhoto,
  presentationMin,
  criteres,
  clause,
  ouvert,
}: {
  id: string;
  jeton: string;
  prenom: string;
  questions: readonly QuestionPage[];
  aDejaUnePhoto: boolean;
  presentationMin: number;
  /** Passés par la page serveur : le composant client n'importe aucune règle (poids du bundle). */
  criteres: readonly { id: string; texte: string }[];
  clause: { titre: string; texte: string };
  /** Faux dès que la page est partie en relecture : le formulaire se retire, mais le « Merci » reste. */
  ouvert: boolean;
}) {
  const router = useRouter();
  const uid = useId();
  const sortie = useRef<HTMLParagraphElement>(null);
  const [enCours, demarrer] = useTransition();
  const [photo, setPhoto] = useState<File | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [accord, setAccord] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<false | "envoye" | "deja">(false);
  const [nbPresentation, setNbPresentation] = useState(0);
  const [prepare, setPrepare] = useState(false);
  useEffect(() => () => (apercu ? URL.revokeObjectURL(apercu) : undefined), [apercu]);
  useEffect(() => {
    if (erreur) sortie.current?.focus();
  }, [erreur]);

  async function choisir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErreur(null);
    setPrepare(true);
    const pret = await reduire(f);
    setPrepare(false);
    if (!pret) return setErreur("Cette photo est trop lourde. Choisissez-en une plus légère.");
    setPhoto(pret);
    setApercu(URL.createObjectURL(pret));
  }

  function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!photo && !aDejaUnePhoto) return setErreur(T.photoManque);
    if (!accord) return setErreur(T.accordManque);
    setErreur(null);
    const fd = new FormData(e.currentTarget);
    fd.set("id", id);
    fd.set("jeton", jeton);
    fd.delete("photo");
    if (photo) fd.set("photo", photo);
    fd.set("accord", "oui");
    demarrer(async () => {
      try {
        const r = await demanderMaPageAction(fd);
        if (!r.ok) return setErreur(r.message);
        setFait(r.dejaEnLigne ? "deja" : "envoye");
        router.refresh();
      } catch {
        setErreur(T.coupure);
      }
    });
  }

  if (fait) {
    return (
      <p role="status" className="bg-sage-soft mt-6 rounded-2xl p-5 text-[17px] leading-relaxed">
        {fait === "deja" ? T.dejaEnLigne : T.merci}
      </p>
    );
  }

  // Le rafraîchissement du serveur (`router.refresh()`) fait passer `ouvert` à faux : le composant reste
  // monté pour que le « Merci » ne disparaisse pas avec le formulaire.
  if (!ouvert) return null;

  const obligatoires = questions.filter((q) => q.obligatoire);
  const facultatives = questions.filter((q) => !q.obligatoire);
  const zone = (q: QuestionPage) => (
    <div key={q.id}>
      <label htmlFor={`${uid}-q-${q.id}`} className={etiquette}>
        {q.libelle}
        {q.obligatoire ? null : ` (${T.facultatif})`}
      </label>
      <textarea
        id={`${uid}-q-${q.id}`}
        name={`q_${q.id}`}
        required={q.obligatoire}
        maxLength={q.max}
        rows={4}
        className={`${champ} py-3 leading-relaxed`}
      />
    </div>
  );

  return (
    <form onSubmit={envoyer} className="mt-6 grid gap-8" aria-busy={enCours || prepare}>
      <section aria-labelledby={`${uid}-photo`}>
        <h2 id={`${uid}-photo`} className={titre}>
          {T.photoTitre}
        </h2>
        <p className={aide}>{T.photoIntro}</p>
        <p className="mt-3 text-[16px] font-semibold">{T.photoCritereTitre}</p>
        <ul className="text-fg-soft mt-1 list-disc pl-5 text-[16px] leading-snug">
          {criteres.map((c) => (
            <li key={c.id}>{c.texte}</li>
          ))}
        </ul>
        {apercu ? (
          // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:), pas d'optimisation possible
          <img
            src={apercu}
            alt={T.photoAlt}
            className="border-border mt-4 h-40 w-40 rounded-2xl border object-cover"
          />
        ) : aDejaUnePhoto ? (
          <p className="bg-sage-soft mt-4 rounded-xl p-3 text-[16px]">{T.photoDejaLa}</p>
        ) : null}
        <label className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-within:outline-terracotta mt-4 inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed px-4 text-[17px] font-bold focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-solid">
          <input
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={choisir}
            aria-label={T.photoChoisir}
          />
          {prepare ? T.photoTraitement : photo || aDejaUnePhoto ? T.photoChanger : T.photoChoisir}
        </label>
        <p className={aide}>{T.photoFormat}</p>
      </section>

      <section aria-labelledby={`${uid}-vous`} className="grid gap-4">
        <h2 id={`${uid}-vous`} className={titre}>
          {T.vousTitre}
        </h2>
        <div>
          <label htmlFor={`${uid}-prenom`} className={etiquette}>
            {T.prenom}
          </label>
          <input
            id={`${uid}-prenom`}
            name="prenom"
            required
            maxLength={80}
            defaultValue={prenom}
            autoComplete="given-name"
            className={champ}
          />
          <p className={aide}>{T.prenomAide}</p>
        </div>
        <div>
          <label htmlFor={`${uid}-lieu`} className={etiquette}>
            {T.lieu}
          </label>
          <input
            id={`${uid}-lieu`}
            name="lieu"
            required
            maxLength={120}
            autoComplete="address-level2"
            className={champ}
          />
          <p className={aide}>{T.lieuAide}</p>
          <label className="mt-3 flex min-h-[48px] items-start gap-3 text-[16px]">
            <input
              type="checkbox"
              name="afficherVille"
              value="oui"
              className="mt-1 size-6 shrink-0"
            />
            <span>{T.villeCase}</span>
          </label>
        </div>
        <div>
          <label htmlFor={`${uid}-intitule`} className={etiquette}>
            {T.intitule}
          </label>
          <input
            id={`${uid}-intitule`}
            name="intitule"
            required
            maxLength={120}
            className={champ}
          />
          <p className={aide}>{T.intituleAide}</p>
        </div>
        <div>
          <label htmlFor={`${uid}-presentation`} className={etiquette}>
            {T.presentation}
          </label>
          <textarea
            id={`${uid}-presentation`}
            name="presentation"
            required
            rows={7}
            minLength={presentationMin}
            maxLength={800}
            onChange={(e) => setNbPresentation(e.target.value.length)}
            aria-describedby={`${uid}-presentation-aide`}
            className={`${champ} py-3 leading-relaxed`}
          />
          <p id={`${uid}-presentation-aide`} className={aide}>
            {T.presentationAide} ({nbPresentation} / {presentationMin} signes au moins)
          </p>
        </div>
        <div>
          <label htmlFor={`${uid}-apport`} className={etiquette}>
            {T.apport}
          </label>
          <textarea
            id={`${uid}-apport`}
            name="apport"
            required
            rows={3}
            maxLength={800}
            className={`${champ} py-3 leading-relaxed`}
          />
        </div>
        {obligatoires.map(zone)}
        <div>
          <label htmlFor={`${uid}-langues`} className={etiquette}>
            {T.langues} ({T.facultatif})
          </label>
          <input id={`${uid}-langues`} name="langues" maxLength={200} className={champ} />
        </div>
        {facultatives.length > 0 ? (
          <details className="bg-paper border-border rounded-2xl border p-4">
            <summary className="min-h-[44px] cursor-pointer text-[17px] font-bold">
              Pour une page plus riche ({T.facultatif})
            </summary>
            <div className="mt-3 grid gap-4">{facultatives.map(zone)}</div>
          </details>
        ) : null}
      </section>

      <section aria-labelledby={`${uid}-accord`}>
        <h2 id={`${uid}-accord`} className={titre}>
          {T.accordTitre}
        </h2>
        <div className="bg-paper border-border mt-3 rounded-2xl border p-4">
          <p className="text-[17px] font-bold">{clause.titre}</p>
          <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">{clause.texte}</p>
        </div>
        <label className="mt-4 flex min-h-[48px] items-start gap-3 text-[17px] font-semibold">
          <input
            type="checkbox"
            checked={accord}
            onChange={(e) => setAccord(e.target.checked)}
            className="mt-1 size-6 shrink-0"
          />
          <span>{T.accordCase}</span>
        </label>
        <p className={aide}>{T.accordAide}</p>
      </section>

      {erreur ? (
        <p
          ref={sortie}
          tabIndex={-1}
          role="alert"
          className="bg-terracotta-soft text-error rounded-xl p-3 text-[16px] font-semibold"
        >
          {erreur}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={enCours || prepare}
        className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta disabled:bg-sand-deep disabled:text-fg-soft inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid disabled:cursor-not-allowed"
      >
        {enCours ? T.envoi : T.envoyer}
      </button>
    </form>
  );
}
