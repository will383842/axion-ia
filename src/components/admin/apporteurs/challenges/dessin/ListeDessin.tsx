/**
 * La liste des challenges au nouveau dessin (lot 6-H10). Composant SERVEUR : la page lit, ceci
 * range. Mêmes liens, mêmes droits et mêmes messages que l'écran actuel. Aucun nom d'apporteur.
 */
import Link from "next/link";
import { Plus, Trophy } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau, Carte, Ligne, ListeLignes, Repli } from "@/components/admin/ui/console";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { momentDe, MOTS_MOMENT, periodeCourte, type Moment } from "./mots";
import { Paliers, type NiveauDessin } from "./Paliers";

export interface ChallengeDeListe {
  id: string;
  titre: string;
  produit: string;
  statut: "brouillon" | "publie" | "archive";
  suspendu: boolean;
  debutLe: string;
  finLe: string;
  niveaux: readonly NiveauDessin[];
  /** Primes à valider ; absent : aucune, ou rôle qui ne les voit pas. */
  primes: number | undefined;
}

export function ListeDessin({
  base,
  challenges,
  aujourdhui,
  peutEcrire,
  peutPublier,
  liens,
  retour,
  erreur,
  moisSansChallenge,
  primesIndisponibles,
}: {
  base: string;
  challenges: readonly ChallengeDeListe[];
  aujourdhui: string;
  peutEcrire: boolean;
  peutPublier: boolean;
  /** Les liens de programme que l'écran actuel montre à ce rôle. */
  liens: ReadonlyArray<{ libelle: string; href: string }>;
  retour: string | null | undefined;
  erreur: string | null | undefined;
  moisSansChallenge: string | null;
  primesIndisponibles: boolean;
}): React.ReactElement {
  const de = (...moments: Moment[]) =>
    challenges.filter((c) => moments.includes(momentDe(c, aujourdhui)));
  const aValider = challenges.filter((c) => c.primes);
  const total = aValider.reduce((n, c) => n + (c.primes ?? 0), 0);
  const actifs = de("en_cours", "suspendu");
  const aVenir = de("a_venir");
  const brouillons = de("brouillon");
  const passes = de("termine");
  const archives = de("archive");
  return (
    <div className="flex flex-col gap-5 pt-3">
      <AdminPageHeader
        title="Challenges et primes"
        titreSurPlusieursLignes
        description="Une invitation libre, jamais un objectif."
        actions={
          peutEcrire ? (
            <Link href={`${base}/nouveau`} className="admin-button">
              <Plus size={18} aria-hidden="true" /> Nouveau challenge
            </Link>
          ) : null
        }
      />
      {retour ? <Bandeau ton="ok" icone={Trophy} annonce="status" titre={retour} /> : null}
      {erreur ? <Bandeau ton="alerte" icone={Trophy} annonce="alert" titre={erreur} /> : null}
      {primesIndisponibles ? (
        <Bandeau
          ton="alerte"
          icone={Trophy}
          annonce="alert"
          titre="Le nombre de primes à valider est indisponible : ouvrez les primes de chaque challenge."
        />
      ) : null}
      {total > 0 ? (
        <Bandeau
          icone={Trophy}
          titre={total > 1 ? `${total} primes à valider` : "1 prime à valider"}
        >
          <ul className="flex flex-col">
            {aValider.map((c) => (
              <li key={c.id}>
                <Link
                  href={`${base}/${c.id}/primes`}
                  className="inline-flex min-h-[44px] items-center font-semibold [overflow-wrap:anywhere] underline"
                >
                  {c.titre} : {c.primes} prime(s) à valider
                </Link>
              </li>
            ))}
          </ul>
        </Bandeau>
      ) : null}
      {moisSansChallenge ? (
        <Bandeau icone={Trophy} titre={`Aucun challenge au 1er ${moisSansChallenge}`}>
          Le 1er {moisSansChallenge}, la page publique ne montrera aucun challenge. Pour
          qu&apos;elle en montre un, publiez un challenge qui couvre ce jour.
        </Bandeau>
      ) : null}
      {challenges.length === 0 ? <Carte>Aucun challenge pour l&apos;instant.</Carte> : null}
      {actifs.map((c) => (
        <Enligne key={c.id} c={c} base={base} aujourdhui={aujourdhui} />
      ))}
      {aVenir.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2>À venir</h2>
          {aVenir.map((c) => (
            <Enligne key={c.id} c={c} base={base} aujourdhui={aujourdhui} />
          ))}
        </section>
      ) : null}
      {brouillons.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2>Brouillons</h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {brouillons.map((c) => (
              <Carte key={c.id} comme="li" lisere="brouillon" className="flex flex-col gap-3">
                <div>
                  <h3 className="text-[17px] font-bold [overflow-wrap:anywhere]">{c.titre}</h3>
                  <p className="doux">{periodeCourte(c.debutLe, c.finLe)}</p>
                  <p className="doux">Non visible des apporteurs</p>
                </div>
                <div className="mt-auto">
                  <Paliers niveaux={c.niveaux} />
                </div>
                <Link href={`${base}/${c.id}`} className="admin-button-secondary min-h-[46px]">
                  {peutPublier ? "Ouvrir pour publier" : "Ouvrir"}
                  <span className="sr-only"> : {c.titre}</span>
                </Link>
              </Carte>
            ))}
          </ul>
        </section>
      ) : null}
      {passes.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2>Passés</h2>
          <Lignes challenges={passes} base={base} />
        </section>
      ) : null}
      {archives.length > 0 ? (
        <Repli titre={`Archivés (${archives.length})`}>
          <Lignes challenges={archives} base={base} />
        </Repli>
      ) : null}
      <Repli titre="Ce qu'est un challenge">
        <p>
          Un challenge est une information mise à disposition. Aucune relance, aucun classement,
          aucun décompte, aucun objectif individuel.
        </p>
      </Repli>
      {liens.length > 0 ? (
        <p className="flex flex-wrap gap-x-5">
          {liens.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="inline-flex min-h-[44px] items-center underline"
            >
              {l.libelle}
            </Link>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function Enligne({
  c,
  base,
  aujourdhui,
}: {
  c: ChallengeDeListe;
  base: string;
  aujourdhui: string;
}): React.ReactElement {
  const m = MOTS_MOMENT[momentDe(c, aujourdhui)];
  return (
    <Carte comme="article" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-[18px] font-bold [overflow-wrap:anywhere]">{c.titre}</h3>
        <AdminBadge tone={m.ton} plein>
          {m.mot}
        </AdminBadge>
        <Link href={`${base}/${c.id}`} className="admin-button-secondary ml-auto min-h-[46px]">
          Ouvrir<span className="sr-only"> : {c.titre}</span>
        </Link>
      </div>
      <p className="doux">
        {c.produit} · {periodeCourte(c.debutLe, c.finLe)}
      </p>
      <Paliers niveaux={c.niveaux} grand />
    </Carte>
  );
}

function Lignes({
  challenges,
  base,
}: {
  challenges: readonly ChallengeDeListe[];
  base: string;
}): React.ReactElement {
  return (
    <ListeLignes>
      {challenges.map((c) => (
        <Ligne
          key={c.id}
          href={`${base}/${c.id}`}
          debut={
            <Trophy size={22} aria-hidden="true" className="shrink-0 text-[color:var(--cd-vert)]" />
          }
          titre={c.titre}
          sous={`${c.produit} · ${periodeCourte(c.debutLe, c.finLe)}`}
          bout={
            <span className="text-right text-[15px] font-bold">
              {c.niveaux.map((n) => montantEnLettres(n.montantHtCents)).join(", ")} HT
            </span>
          }
        />
      ))}
    </ListeLignes>
  );
}
