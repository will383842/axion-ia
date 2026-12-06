// L'AFFICHE d'un challenge : composant SERVEUR synchrone, zéro JavaScript client.
//
// Entrée : le modèle pur de l'affiche (`modeleAffiche`) et les deux adresses de lien. Aucune
// donnée d'apporteur : le rendu est identique pour tous, et la rangée de cases ne se remplit
// jamais (cases vides, masquées aux lecteurs d'écran, la phrase du seuil est écrite à côté).
// Le titre est un <h2> : la page porte déjà son <h1>.

import type { ModeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import {
  LIBELLES_AFFICHE as L,
  separerMontant,
} from "@/features/apporteurs-reseau/challenge-affiche-libelles";

import { LienInerte } from "./LienInerte";

export interface LiensAffiche {
  /** `null` en console : le lien porte le jeton de l'apporteur, il devient un texte inerte. */
  reglement: string | null;
  a4: string | null;
  /** Adresse du PDF (`.../pdf`). `null` : pas de bouton (console : aperçu inerte). */
  pdf?: string | null;
}

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4";

const BOUTON =
  "bg-terracotta inline-flex min-h-[48px] items-center rounded-full px-6 font-bold text-white";

function Lien({ href, texte }: { href: string | null; texte: string }) {
  if (href === null)
    return (
      <span className="inline-flex min-h-[48px] items-center font-bold">
        <LienInerte texte={texte} />
      </span>
    );
  return (
    <a href={href} className={LIEN}>
      {texte}
    </a>
  );
}

export function AfficheChallenge({
  modele,
  liens,
  idTitre = "titre-affiche",
}: {
  modele: ModeleAffiche;
  liens: LiensAffiche;
  idTitre?: string;
}): React.JSX.Element {
  const m = modele;
  const montant = separerMontant(m.hero.montant);
  return (
    <article
      aria-labelledby={idTitre}
      className="border-border mt-5 overflow-hidden rounded-2xl border text-[17px] leading-relaxed"
    >
      <div className="bg-mocha text-mocha-fg flex items-center justify-between gap-3 px-5 py-3 text-[14px]">
        <span className="font-serif font-medium">{m.entete.maison}</span>
        <span className="bg-sand text-mocha rounded-full px-3 py-1 font-bold">
          {m.entete.surtitre}
        </span>
      </div>

      <div className="bg-terracotta px-5 py-8 text-white">
        <p className="text-[14px] font-bold tracking-wide uppercase">{m.hero.periode}</p>
        <h2 id={idTitre} className="mt-2 font-serif text-[26px] font-medium">
          {m.hero.titre}
        </h2>
        <p className="mt-3 flex items-baseline gap-3">
          <span
            className="font-serif font-medium"
            style={{ fontSize: "clamp(56px, 18vw, 120px)", lineHeight: 1 }}
          >
            {montant.valeur}
          </span>
          {montant.mention ? (
            <span className="font-serif text-[28px] font-medium">{montant.mention}</span>
          ) : null}
        </p>
      </div>

      <div className="bg-bg px-5 py-6">
        <section aria-labelledby={`${idTitre}-condition`}>
          <h3 id={`${idTitre}-condition`} className="font-serif text-[20px] font-medium">
            {L.condition}
          </h3>
          {m.seuil.dessiner ? (
            <div aria-hidden="true" className="mt-3 flex flex-wrap gap-2">
              {Array.from({ length: m.seuil.nombre }, (_, i) => (
                <span
                  key={i}
                  className="border-terracotta bg-paper h-10 w-8 rounded-sm border-x border-t-4 border-b"
                />
              ))}
            </div>
          ) : null}
          <p className="mt-3 font-bold">{m.seuil.texte}</p>
        </section>

        <section aria-labelledby={`${idTitre}-calendrier`} className="mt-6">
          <h3 id={`${idTitre}-calendrier`} className="font-serif text-[20px] font-medium">
            {L.calendrier}
          </h3>
          <ol className="mt-3 grid gap-3 min-[900px]:grid-cols-2">
            {m.etapes.map((e) => (
              <li
                key={e.numero}
                className={
                  e.numero === m.etapes.length
                    ? "bg-mocha text-mocha-fg rounded-xl p-4"
                    : "bg-paper border-border rounded-xl border p-4"
                }
              >
                <p className="font-bold">
                  {e.numero}. {e.titre}
                </p>
                <p className="mt-1">{e.texte}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby={`${idTitre}-savoir`} className="mt-6">
          <h3 id={`${idTitre}-savoir`} className="font-serif text-[20px] font-medium">
            {L.bonASavoir}
          </h3>
          <ul className="mt-3 grid gap-3 min-[900px]:grid-cols-2">
            {m.cartes.map((c) => (
              <li key={c.cle} className="bg-sand rounded-xl p-4">
                {c.texte}
              </li>
            ))}
          </ul>
        </section>

        <p className="border-terracotta bg-paper mt-6 rounded-xl border-2 p-4 font-bold">
          {m.rassurance}
        </p>
      </div>

      <div className="bg-mocha text-mocha-fg flex flex-wrap items-center justify-between gap-x-6 px-5 py-3">
        <span className="font-bold">{m.pied}</span>
        <span>
          {L.question} {L.contact}
        </span>
        <span className="flex flex-wrap gap-x-6">
          <Lien href={liens.reglement} texte={L.lienReglement} />
          {liens.pdf ? (
            <>
              <a href={liens.pdf} target="_blank" rel="noopener" className={BOUTON}>
                {L.ouvrirPdf}
              </a>
              <a href={`${liens.pdf}?dl=1`} className={LIEN}>
                {L.telechargerPdf}
              </a>
              {liens.a4 ? (
                <a href={liens.a4} className={LIEN}>
                  {L.lienPageWeb}
                </a>
              ) : null}
            </>
          ) : (
            <Lien href={liens.a4} texte={L.lienA4} />
          )}
        </span>
      </div>
    </article>
  );
}
