/**
 * Pièces dont une signature attend — SSOT partagé par la pastille et la page.
 *
 * ## Pourquoi ce module existe (revue visuelle 2026-08-03)
 *
 * 🔴 CONSTAT EN PRODUCTION. La pastille rouge de « À traiter » affichait **2**
 * pendant que la page disait « Rien à traiter — tout est à jour ». Les deux
 * chiffres sortaient pourtant du module qui promet, en tête de fichier, d'être
 * la source unique : « un badge qui ment une fois n'est plus jamais regardé ».
 *
 * L'écart venait d'un filtre appliqué d'un seul côté. La page retire les
 * pièces REMPLACÉES — une convention non signée alors qu'une autre, du même
 * type et sur la même session, l'est intégralement. Ce filtre a été ajouté à
 * la PAGE le 2026-08-01 ; le COMPTEUR est resté sur la requête brute.
 *
 * Cas réel : sur la session INVEST SUN, la convention `-009` est signée des
 * deux côtés, mais `-003` (la première, remplacée) et `-011` (une copie née
 * d'un clic sur « Convention » pour la télécharger) restaient `en_attente`.
 * Deux pièces — d'où le « 2 » permanent sur une console où il n'y avait
 * réellement rien à faire.
 *
 * Le filtre vit désormais ICI, et les deux appelants passent par lui. Poser le
 * même `where` à deux endroits est précisément ce qui a produit la panne : le
 * jour où l'un évolue, l'autre ment.
 *
 * ⚠️ Une pièce SANS session (lettre de mission, devis) n'est JAMAIS masquée :
 * rien ne permettrait d'affirmer qu'elle est remplacée.
 */

import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { estNumeroEssai } from "@/server/qualiopi/essai/numerotation";
import { estSessionReelle } from "@/server/qualiopi/essai/perimetre";
import { estContresignable } from "./contresignables";
import type { DocumentType, DocumentStatutSignature } from "../../../../../prisma/generated/client";

/**
 * Le `where` des pièces en attente de signature — écrit une seule fois.
 *
 * Une FONCTION et pas une constante : Prisma attend un tableau mutable pour
 * `in`, et un objet figé (`as const`) est refusé à la compilation.
 */
/**
 * ⚠️ EXPORTÉE le 2026-08-19 (audit E2E, constat `D3-4-06`).
 *
 * Elle était privée, et c'est ce qui a permis la divergence : le moteur
 * d'alertes (`alertes/evaluateur.ts`, `regleSignatureEnAttente`) avait recopié
 * le filtre `statutSignature` **sans** `annuleeAt: null`. Résultat, chaque nuit,
 * une pièce annulée ressortait en alerte CRITIQUE et déclenchait un e-mail —
 * sur un document que l'organisme venait de déclarer sans valeur.
 *
 * 🔑 Le correctif n'est pas de recopier le filtre au bon endroit : c'est de
 * n'avoir qu'UN endroit. Tout nouveau consommateur doit appeler cette fonction,
 * jamais réécrire son prédicat.
 */
export function enAttente(): {
  statutSignature: { in: DocumentStatutSignature[] };
  annuleeAt: null;
  remplaceeParNumero: null;
} {
  // 🔴 `annuleeAt: null` — une pièce ANNULÉE ne réclame plus de signature.
  // Sans ce filtre, annuler une pièce erronée la laissait dans « À traiter »
  // et dans la pastille, à réclamer indéfiniment la signature d'un document
  // qu'on vient précisément de déclarer sans valeur.
  // Une pièce REMPLACÉE ne réclame plus de signature non plus : elle serait refusée.
  return {
    statutSignature: { in: ["partielle", "en_attente"] },
    annuleeAt: null,
    remplaceeParNumero: null,
  };
}

/**
 * Un devis refusé, ou périmé sans signature du client, n'attend plus rien : il ne se signe ni ne se
 * relance. Vrai seulement si TOUS les devis liés sont réglés : un seul à traiter garde la pièce.
 */
export function devisPorteClos(p: {
  readonly type: DocumentType;
  readonly signatures?: ReadonlyArray<{ readonly partie: string }>;
  readonly devisPortes?: ReadonlyArray<{ readonly statut: string }>;
}): boolean {
  if (p.type !== "devis") return false;
  const lies = p.devisPortes ?? [];
  if (lies.length === 0) return false;
  const aSigneClient = (p.signatures ?? []).some((s) => s.partie === "client");
  return lies.every((d) => d.statut === "refuse" || (d.statut === "expire" && !aSigneClient));
}

/**
 * Retire les pièces remplacées par une version intégralement signée du même
 * type sur la même session.
 *
 * Sur échec de lecture on n'ose PAS masquer : mieux vaut une ligne en trop
 * qu'une signature réellement due qui disparaît de l'écran.
 */
export async function retirerPiecesRemplacees<
  T extends { sessionId: string | null; type: DocumentType },
>(pieces: T[]): Promise<T[]> {
  const sessionIds = [
    ...new Set(pieces.map((p) => p.sessionId).filter((v): v is string => v !== null)),
  ];
  if (sessionIds.length === 0) return pieces;

  try {
    const signees = await prisma.documentGenere.findMany({
      where: {
        sessionId: { in: sessionIds },
        statutSignature: "signee",
        // Une pièce signée puis annulée ou remplacée ne couvre plus rien : la neuve reste due.
        annuleeAt: null,
        remplaceeParNumero: null,
        type: { in: [...new Set(pieces.map((p) => p.type))] },
      },
      select: { sessionId: true, type: true },
    });
    const couvert = new Set(signees.map((s) => `${s.sessionId}::${s.type}`));
    return pieces.filter((p) => p.sessionId === null || !couvert.has(`${p.sessionId}::${p.type}`));
  } catch {
    return pieces;
  }
}

/**
 * L'ensemble des pièces en attente, lu UNE FOIS par requête.
 *
 * 🔴 `D5-4-04` (2026-08-20). La page « À traiter » produisait **quatre**
 * lectures de `documents_generes` pour un seul rendu : `compterPiecesEnAttente`
 * (non bornée) et `listerPiecesEnAttente` faisaient chacune leur `findMany`,
 * puis chacune un second `findMany` dans `retirerPiecesRemplacees`. Deux
 * questions sur le même ensemble, quatre allers-retours.
 *
 * `cache()` (React) mémoïse à l'échelle d'un rendu — le patron est déjà celui de
 * `config/public-identity.ts`. Les deux appelants passent désormais par ici, et
 * la page ne paie plus qu'une lecture et son filtrage.
 *
 * ⚠️ **Pas de `take` en base**, et c'est délibéré. La lecture non bornée n'est
 * pas une régression : c'est ce que le compteur faisait DÉJÀ, depuis chaque page
 * admin — la pastille doit dire le total, pas « 30 au plus ». Le volume est
 * borné par nature, ce sont les pièces qu'un humain doit traiter, et il est
 * désormais servi par un index (`statutSignature, annuleeAt`) au lieu d'un Seq
 * Scan complet.
 *
 * Le tri reste en base : la troncature à 30 de la liste est donc un `slice` sur
 * un ensemble déjà ordonné, pas un échantillon arbitraire.
 */
const lireEnAttente = cache(async () => {
  let brutes;
  try {
    brutes = await prisma.documentGenere.findMany({
      where: enAttente(),
      orderBy: [{ statutSignature: "desc" }, { updatedAt: "asc" }],
      select: {
        id: true,
        type: true,
        numero: true,
        statutSignature: true,
        updatedAt: true,
        sessionId: true,
        trainerId: true,
        session: { select: { titreSession: true, numero: true, estTestInterne: true } },
        // Parties DÉJÀ signataires (signatures non révoquées) : c'est ce qui
        // permet à `partieARelancer` de viser la PROCHAINE partie du circuit.
        signatures: { where: { revokedAt: null }, select: { partie: true } },
        // Devis porté par la pièce — lu dans la MÊME requête (relation groupée par Prisma),
        // jamais une requête par ligne.
        // Même tri que le moteur de signature (document-signature-service.ts) : déterministe.
        devisPortes: {
          select: { id: true, numero: true, statut: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 2,
        },
      },
    });
  } catch {
    return [];
  }
  // Même ensemble pour la liste et la pastille.
  const vivantes = brutes.filter((p) => {
    // Une pièce d'essai n'attend la signature de personne : même ensemble pour la
    // liste et la pastille. Sans session et hors numéro d'essai, elle reste réelle.
    if (!estSessionReelle(p.session) || estNumeroEssai(p.numero)) return false;
    return !devisPorteClos(p);
  });
  const gardees = await retirerPiecesRemplacees(vivantes);
  return gardees.map((p) => ({
    ...p,
    // Pour un devis : id de SA fiche (une seule fiche liée, sinon `null`).
    devisId: p.type === "devis" && p.devisPortes?.length === 1 ? p.devisPortes[0]!.id : null,
    // Numéro du devis, celui que la mention de signature désigne.
    numeroDevis: p.type === "devis" ? (p.devisPortes?.[0]?.numero ?? null) : null,
  }));
});

/** Nombre de lignes affichées par la page « À traiter ». */
const PLAFOND_AFFICHAGE = 30;

/**
 * Liste détaillée pour la page « À traiter » (30 lignes au plus).
 *
 * `partielle` d'abord (quelqu'un a DÉJÀ signé — souvent le client : c'est le
 * contreseing de l'organisme qui bloque, donc TOI), puis `en_attente` (le lien
 * est émis, personne n'a signé — c'est le client qu'on relance).
 *
 * Stub-safe → [].
 */
export async function listerPiecesEnAttente() {
  return (await lireEnAttente()).slice(0, PLAFOND_AFFICHAGE);
}

/**
 * Le MÊME ensemble, compté.
 *
 * 🔴 Ne pas remplacer par un `prisma.count` : c'est exactement ce qui mentait.
 * Le filtre « pièce remplacée » ne s'exprime pas dans un `where` (il compare
 * deux lignes entre elles), il faut donc lire puis filtrer.
 *
 * 🔑 Et surtout : le compte NE PASSE PAS par la liste tronquée. Compter
 * `listerPiecesEnAttente().length` plafonnerait la pastille à 30 — un badge qui
 * dit « 30 » quand il y en a 47 ment, et un badge qui ment une fois n'est plus
 * jamais regardé. Stub-safe → 0.
 */
export async function compterPiecesEnAttente(): Promise<number> {
  return (await lireEnAttente()).length;
}

/**
 * Ids des pièces de type `devis` signées par le client et en attente du seul
 * contreseing d'axionia — SSOT de la vue « devis à contresigner » (liste des
 * devis et pipeline). Même lecture mémoïsée que « À traiter » (annulées exclues),
 * aucune requête de plus. Stub-safe → ensemble vide.
 */
export async function idsPiecesDevisAContresigner(): Promise<Set<string>> {
  const pieces = await lireEnAttente();
  return new Set(
    pieces
      .filter(
        (p) =>
          p.type === "devis" &&
          estContresignable(
            p.type,
            p.signatures.map((s) => s.partie),
          ),
      )
      .map((p) => p.id),
  );
}
