// « Premiers pas » au PREMIER JOUR (lot 5-E7) : la personne n'a encore rien déclaré. Tant que rien ne lui est
// arrivé, une seule ligne : « Votre première prime » (montant lu en base, SES dates, le règlement). Une prime,
// un avenant demandé ou une prime du mois comprise : la carte entière, rien n'est perdu. Au-delà du premier
// jour, elle vit dans « Vos challenges ». Serveur, zéro JavaScript client, aucun calcul.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { montantEnLettres, periodeEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Bloc } from "../blocs/Bloc";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { CarteChallengeV10 } from "./CarteChallengeV10";
import type { ChallengeVu } from "./lecture";

const enCarte = (challenges: readonly ChallengeVu[] | null) =>
  (challenges ?? []).filter((c) => c.genre === "premiers_pas" && !c.replie);

export function PremiersPasPremierJour({
  challenges,
  contexte,
}: {
  challenges: readonly ChallengeVu[] | null;
  contexte: ContexteEspace;
}) {
  const cartes = enCarte(challenges);
  if (cartes.length === 0) return null;
  return (
    <div className="mt-4 grid gap-3" data-premiers-pas="">
      {cartes.map((c) => (
        <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} />
      ))}
    </div>
  );
}

export interface PrimeAnnoncee {
  id: string;
  montantHtCents: number;
  debutLe: string;
  finLe: string;
}

/**
 * Ce que le premier jour montre de « Premiers pas » : `entieres`, les cartes où quelque chose est déjà arrivé ;
 * sinon `premiere`, la première vente. Suspendu, arrêté, fini, non publié ou illisible : ni l'un ni l'autre.
 */
export function primeDuPremierJour(challenges: readonly ChallengeVu[] | null): {
  premiere: PrimeAnnoncee | null;
  entieres: ChallengeVu[];
} {
  const entieres: ChallengeVu[] = [];
  let premiere: PrimeAnnoncee | null = null;
  for (const c of enCarte(challenges)) {
    const ligne = c.avancement === "indisponible" ? null : c.avancement;
    if (!ligne) continue;
    if (ligne.prime || ligne.avenantRequis || ligne.primeComprise?.rangsVises.includes(1)) {
      entieres.push(c);
      continue;
    }
    const suspendu = c.vue.suspendu || c.suspenduLe !== undefined || ligne.suspendue;
    if (suspendu || c.arreteLe !== null || c.moment === "fini") continue;
    const palier = c.paliers?.[0];
    // « 1ʳᵉ Journée IA » n'est vrai que si le premier niveau est à une vente.
    if (premiere || c.vue.produit !== "journee-ia" || palier?.seuil !== 1) continue;
    premiere = {
      id: c.vue.id,
      montantHtCents: palier.montantHtCents,
      debutLe: ligne.periode.debutLe,
      finLe: ligne.periode.finLe,
    };
  }
  return { premiere, entieres };
}

export function PremierePrime({
  prime,
  contexte,
}: {
  prime: PrimeAnnoncee | null;
  contexte: ContexteEspace;
}) {
  if (!prime) return null;
  const href = lienDocument(contexte, `/challenge/reglement/${prime.id}`);
  return (
    <div className="mt-3.5" data-premiere-prime="">
      <Bloc fond="vert">
        <h2 className="font-extrabold">{T.premierePrimeTitre}</h2>
        <p className="text-[length:var(--sb-chiffre)] leading-none font-extrabold">
          {montantEnLettres(prime.montantHtCents).replace(/ /g, "\u00a0")}
          {"\u00a0"}HT
        </p>
        <p className="font-bold">{T.premierePrimePour}</p>
        <p className="leading-relaxed">
          {T.premierePrimeDates(periodeEnLettres(prime.debutLe, prime.finLe))}
        </p>
        {href ? (
          <a
            href={href}
            className="bg-mocha text-mocha-fg focus-visible:outline-mocha inline-flex min-h-[48px] items-center self-start rounded-full px-5 font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
          >
            {T.lireReglement} →
          </a>
        ) : (
          <p className="font-bold">
            <LienInerte texte={T.lireReglement} />
          </p>
        )}
      </Bloc>
    </div>
  );
}

/** « Prime du mois » sans les challenges déjà montrés en carte « Premiers pas ». */
export function horsPremiersPas(
  encart: VueEncartChallenge | null,
  challenges: readonly ChallengeVu[] | null,
): VueEncartChallenge | null {
  const ids = new Set(enCarte(challenges).map((c) => c.vue.id));
  if (!encart || ids.size === 0) return encart;
  const [premier, ...autres] = [encart, ...(encart.autres ?? [])].filter((v) => !ids.has(v.id));
  return premier ? { ...premier, autres } : null;
}
