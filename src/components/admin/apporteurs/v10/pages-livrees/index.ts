/** Onglets du nouveau dessin : un onglet n'apparaît que lorsque sa page existe. */
import { PAGE_AVENANTS_LIVREE } from "./avenants";
import { PAGE_MESSAGES_LIVREE } from "./messages";
import { PAGE_PRIMES_LIVREE } from "./primes";
import { PAGE_VERSEMENT_LIVREE } from "./versement";

export interface PagesDuDessin {
  versement: boolean;
  messages: boolean;
  avenants: boolean;
  primes: boolean;
}

export const PAGES_DU_DESSIN: PagesDuDessin = {
  versement: PAGE_VERSEMENT_LIVREE,
  messages: PAGE_MESSAGES_LIVREE,
  avenants: PAGE_AVENANTS_LIVREE,
  primes: PAGE_PRIMES_LIVREE,
};
