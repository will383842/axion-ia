/**
 * Contrat v1 de la copie allégée de la console backlinks (outil local).
 *
 * Strict à tous les niveaux : un champ inconnu fait refuser toute la copie, pour qu'aucune
 * donnée non prévue (photo, remarque, moyen de connexion) n'entre dans la base du site.
 */

import { z } from "zod";

const TEXTE_MAX = 500;
const ADRESSE_MAX = 2_000;
// Noms ENTIERS, en minuscules : un chemin qui contient « code » ou « verifier » reste accepté.
const PARAMETRES_INTERDITS = new Set([
  "token",
  "password",
  "secret",
  "otp",
  "magic",
  "access_token",
  "refresh_token",
  "id_token",
  "reset_token",
  "api_key",
  "apikey",
  "key",
  "code",
  "signature",
  "sig",
  "session",
  "sessionid",
  "email",
  "pwd",
  "pass",
]);

function adresseSure(valeur: string, protocoles: RegExp): boolean {
  if (!protocoles.test(valeur)) return false;
  let url: URL;
  try {
    url = new URL(valeur);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  // Dans le fragment, seul un « nom=valeur » est un paramètre : « #signature » est une ancre.
  const fragment = url.hash
    .slice(1)
    .split(/[?&]/)
    .filter((morceau) => morceau.includes("="))
    .join("&");
  return ![...url.searchParams.keys(), ...new URLSearchParams(fragment).keys()].some((k) =>
    PARAMETRES_INTERDITS.has(k.toLowerCase()),
  );
}

// jsonb refuse le caractère NUL et les surrogates isolés (emoji coupé) : sans ce filtre, 500.
const chaine = (max: number) =>
  z
    .string()
    .max(max)
    .refine((v) => !v.includes("\u0000") && v.isWellFormed(), "caractère refusé");

const texte = chaine(TEXTE_MAX);
const texteOuNul = texte.nullable();
const adresse = chaine(ADRESSE_MAX)
  .refine((v) => adresseSure(v, /^https?:\/\//i), "adresse refusée")
  .nullable();
const adresseImage = chaine(ADRESSE_MAX)
  .refine((v) => adresseSure(v, /^https:\/\//i), "adresse refusée")
  .nullable();
const compteur = z.number().int().nonnegative();

const contenu = z
  .object({
    titre: texte,
    type: texteOuNul,
    etat: texte,
    date: texteOuNul,
    datePrevue: texteOuNul,
    url: adresse,
    image: adresseImage,
    axe: texteOuNul,
    cite: z.boolean(),
  })
  .strict();

const jourIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "date refusée");

// Un code : ni phrase, ni e-mail, ni chiffre. La liste des codes est vérifiée par l'émetteur.
// Code inconnu = phrase neutre à l'écran.
const code = z
  .string()
  .regex(/^[a-z]+(-[a-z]+)*$/)
  .max(40);

const pilotage = z
  .object({
    controle: z
      .object({ le: jourIso, enLigne: compteur, absentes: compteur, nonVerifiables: compteur })
      .strict()
      .nullable(),
    reponse: z.object({ le: jourIso, code }).strict().nullable(),
    suite: z
      .object({
        geste: code,
        qui: z.enum(["williams", "site", "equipe"]),
        echeance: jourIso.nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();

// Peut-on y publier ? Trois réponses sûres, sinon « à vérifier ».
const possible = z.enum(["oui", "payant", "non", "a-verifier"]);
const accepte = z.object({ articles: possible, produits: possible }).strict();

const site = z
  .object({
    cle: texte,
    nom: texte,
    url: adresse,
    compte: adresse,
    famille: texteOuNul,
    statut: texte,
    rang: z.union([z.number().finite(), z.literal("ecarte")]).nullable(),
    suivi: texteOuNul,
    axes: z.array(texte),
    typeLien: texteOuNul,
    limites: texteOuNul,
    dernier: texteOuNul,
    prochain: texteOuNul,
    nb: z
      .object({
        publies: compteur,
        programmes: compteur,
        brouillons: compteur,
        attente: compteur,
        aFaire: compteur,
        aProuver: compteur,
      })
      .strict(),
    alertes: z.array(
      z.object({ niveau: z.union([z.literal(1), z.literal(2), z.literal(3)]), texte }).strict(),
    ),
    contenus: z.array(contenu).max(500),
    // Facultatif : une copie plus ancienne, sans ce champ, reste acceptée et affichée.
    pilotage: pilotage.optional(),
    accepte: accepte.optional(),
  })
  .strict();

const article = z
  .object({
    numero: z.union([z.number().finite(), texte]),
    titre: texte,
    axe: texteOuNul,
    etat: texte,
  })
  .strict();

export const vueBacklinksSchema = z
  .object({
    version: z.literal(1),
    genereLe: z
      .string()
      .max(TEXTE_MAX)
      .datetime({ offset: true })
      .refine((v) => Number.isFinite(Date.parse(v)), "date illisible"),
    sites: z.array(site).max(2_000),
    articles: z.array(article),
  })
  .strict();

export type VueBacklinks = z.infer<typeof vueBacklinksSchema>;
export type SiteBacklinks = VueBacklinks["sites"][number];
export type PilotageBacklinks = NonNullable<SiteBacklinks["pilotage"]>;
export type PossibleBacklinks = z.infer<typeof possible>;
export type ContenuBacklinks = SiteBacklinks["contenus"][number];
export type ArticleBacklinks = VueBacklinks["articles"][number];
