import Image from "next/image";
import { T_CORPS, T_H1, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import Link from "next/link";
import { FOUNDER } from "@/lib/brand";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import {
  CLASSE_BOUTON_PRINCIPAL,
  CLASSE_BOUTON_SECONDAIRE,
  Icone,
  dateLongue,
  type NomIcone,
} from "./briques";

/** Héros sur nuit : fil d'Ariane, H1 (marque + personne), réponse de tête, deux boutons, portrait (LCP). */
export function HerosFondateur({
  photoHeros,
  dateModified,
}: {
  photoHeros: ContenuFondateur["photoHeros"];
  dateModified: string;
}) {
  const photo = photoHeros?.fichier ?? WILLIAMS_PHOTO;
  const alt = photoHeros?.alt ?? FONDATEUR_V8.altPortrait;
  return (
    <section
      aria-labelledby="titre-page"
      data-bloc="heros"
      className="bg-pep-fondateur-nuit py-9 text-white"
    >
      <div className="mx-auto w-full max-w-5xl px-5">
        <nav aria-label="Fil d’Ariane" className={`mb-4 ${T_PETIT} text-white/80`}>
          <Link href="/fr" className="text-pep-fondateur-or">
            Accueil
          </Link>{" "}
          ›{" "}
          <Link href="/fr/equipe" className="text-pep-fondateur-or">
            Équipe
          </Link>{" "}
          › <span aria-current="page">{FOUNDER.fullName}</span>
        </nav>
        <div className="grid items-center gap-6 md:grid-cols-[1.5fr_1fr]">
          <div>
            <h1 id="titre-page" className={`mb-2 font-serif ${T_H1} leading-tight font-semibold`}>
              <span className="whitespace-nowrap">{FONDATEUR_V8.h1Marque}</span>{" "}
              <span
                className={`text-pep-fondateur-or mt-1 block font-sans ${T_CORPS} font-semibold`}
              >
                {FONDATEUR_V8.h1Sous}
              </span>
            </h1>
            <p data-answer className={`mb-4 max-w-[68ch] ${T_CORPS}`}>
              {FONDATEUR_V8.accroche}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={FONDATEUR_V8.cta.principal.href} className={CLASSE_BOUTON_PRINCIPAL}>
                {FONDATEUR_V8.cta.principal.libelle}
              </Link>
              <Link href={FONDATEUR_V8.cta.secondaire.href} className={CLASSE_BOUTON_SECONDAIRE}>
                {FONDATEUR_V8.cta.secondaire.libelle}
              </Link>
            </div>
            <p className={`mt-4 ${T_CORPS} text-white/80`}>
              Mis à jour le{" "}
              <time dateTime={dateModified.slice(0, 10)}>{dateLongue(dateModified)}</time>
            </p>
          </div>
          <figure className="relative m-0 max-w-60">
            <Image
              src={photo}
              alt={alt}
              width={480}
              height={480}
              sizes="(min-width: 48rem) 240px, 60vw"
              priority
              className="border-pep-fondateur-or aspect-square w-full rounded-[50%_50%_.6rem_.6rem/38%_38%_.6rem_.6rem] border-[3px] object-cover"
            />
            <span
              aria-hidden="true"
              className={`bg-pep-fondateur-or text-pep-fondateur-nuit absolute top-2.5 -right-1 rotate-6 rounded-full px-3 py-1.5 ${T_PETIT} font-extrabold`}
            >
              {FONDATEUR_V8.macaron}
            </span>
            <figcaption className={`mt-1.5 ${T_PETIT} text-white/80`}>
              {FOUNDER.fullName}
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

const ICONES_RESULTATS: ReadonlyArray<NomIcone> = ["horloge", "hausse", "barres", "monnaie"];
const ICONES_REPERES: ReadonlyArray<NomIcone> = ["lieu", "bouclier", "drapeau"];

/** Deux bandeaux FIXES (pas de défilement) : résultats sur doré, repères sur terracotta. */
export function BandesFondateur() {
  return (
    <div data-bloc="bandes">
      <div className="bg-pep-fondateur-or text-pep-fondateur-nuit py-2.5">
        <ul
          aria-label="Ce que nous changeons"
          className={`mx-auto flex max-w-5xl list-none flex-wrap gap-x-6 gap-y-1 px-5 ${T_PETIT} font-bold`}
        >
          {FONDATEUR_V8.bandeResultats.map((t, i) => (
            <li key={t} className="inline-flex items-center gap-1.5">
              <Icone nom={ICONES_RESULTATS[i] ?? "horloge"} className="size-5" />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="bg-pep-fondateur-terracotta py-2.5 text-white">
        <ul
          aria-label="Repères"
          className={`mx-auto flex max-w-5xl list-none flex-wrap gap-x-6 gap-y-1 px-5 ${T_PETIT} font-bold`}
        >
          {FONDATEUR_V8.bandeReperes.map((t, i) => (
            <li key={t} className="inline-flex items-center gap-1.5">
              <Icone nom={ICONES_REPERES[i] ?? "lieu"} className="size-5" />
              {t}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
