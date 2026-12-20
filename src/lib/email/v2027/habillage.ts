/**
 * Habillage d'une famille (lot E0) : ce que chacune des huit familles ajoute AU châssis commun.
 *
 * Le châssis (`ChassisV2027`) ne change jamais d'une famille à l'autre ; chaque lot E1 à E8 remplit
 * SEULEMENT son fichier `familles/<famille>.tsx` (et `<famille>-recap.ts`). Les crochets ci-dessous sont
 * les seuls points d'accroche : un crochet absent = rien de plus que le châssis.
 *
 * ⛔ Un crochet LIT la charge déjà envoyée (valeurs déjà formatées), il ne recalcule rien et ne réécrit
 * aucun texte (plan § 5.1 : aucun texte légal, montant ou clause réécrit).
 *
 * Module PUR : types et une constante, aucune dépendance serveur.
 */
import type { ReactNode } from "react";
import type { EmailLayoutProps } from "../templates/_layout";
import type { FamilleEmail2027 } from "./interrupteur";

export interface ContexteHabillage {
  /** Nom d'envoi du gabarit rendu. */
  readonly nom: string;
  readonly famille2027: FamilleEmail2027;
  /** La charge telle que l'émetteur l'a posée (lecture seule). */
  readonly payload: Readonly<Record<string, unknown>>;
  readonly locale: "fr" | "en";
  /** Ce que le gabarit a passé au châssis (titre, bouton, surtitre…). */
  readonly layout: EmailLayoutProps;
}

export interface Habillage {
  /** Remplace le surtitre passé par le gabarit (la pastille). `undefined` = celui du gabarit. */
  readonly pastille?: (c: ContexteHabillage) => string | undefined;
  /** Bloc entre le titre et le corps (ex. récapitulatif « Votre message »). */
  readonly avantCorps?: (c: ContexteHabillage) => ReactNode;
  /** Bloc entre la fin du corps et le bouton (ex. « Ce qui se passe ensuite »). */
  readonly apresCorps?: (c: ContexteHabillage) => ReactNode;
  /** Bloc juste après le bouton (ex. note de sécurité des e-mails de facturation). */
  readonly apresAction?: (c: ContexteHabillage) => ReactNode;
}

/** L'habillage qui n'ajoute rien : le châssis seul. */
export const HABILLAGE_NEUTRE: Habillage = {};
