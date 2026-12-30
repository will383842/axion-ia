import "server-only";

/**
 * LE MENU LIT LA MÊME RÈGLE QUE LA PAGE.
 *
 * Chaque ligne associe des écrans de la console au PRÉDICAT que leur page appelle. Aucune liste de
 * rôles ici. Le menu et la palette ⌘K retirent ce que `ecransFermes()` rend ; la garde d'accès,
 * elle, reste dans chaque page. Un écart entre les deux fait rougir
 * `__tests__/ecrans-par-role.spec.ts`, qui appelle les pages une à une.
 */
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { buildAdminNav, ADMIN_LIENS_EPINGLES } from "@/lib/admin-nav";
import {
  estSuperAdmin,
  peutEcrire,
  peutLireLaSociete,
  peutOuvrirDossierCandidat,
  peutOuvrirLesAvis,
  peutOuvrirRubriqueApporteurs,
} from "@/server/auth/habilitations";
import { peutLireLesAlertes } from "@/server/qualiopi/alertes/routage";

type Regle = readonly [ecrans: RegExp, ouvert: (role: string | null) => boolean];

/** Chemins relatifs à la console (`/avis`), la première règle qui correspond l'emporte. */
const REGLES: ReadonlyArray<Regle> = [
  [/^\/(rendez-vous|contacts\/appels|tunnels\/tour)(\/|\?|$)/, peutVoirLesAppels],
  [/^\/contacts\/candidatures(\?|$)/, peutOuvrirDossierCandidat],
  // « Société » et ses rubriques ; « Fichiers » reste ouvert à tous.
  [/^\/societe(\/(?!fichiers)[a-z-]+)?(\?|$)/, peutLireLaSociete],
  [/^\/annonces(\/|\?|$)/, peutOuvrirRubriqueApporteurs],
  [/^\/qualiopi\/formateurs\/missions(\?|$)/, peutOuvrirDossierCandidat],
  // Les écrans de création et de dépôt (`gardePage("ecriture")`).
  [
    /^\/(qualiopi\/vente\/new|documents-interventions\/import|image-bank\/upload)(\?|$)/,
    peutEcrire,
  ],
  [/^\/qualiopi\/a-traiter(\?|$)/, peutLireLesAlertes],
  [/^\/avis\/(effacement|reglages)(\?|$)/, estSuperAdmin],
  [/^\/(avis|qr-codes\/avis)(\/|\?|$)/, peutOuvrirLesAvis],
];

/** Adresses (`/fr/<préfixe>/…`) du menu que ce rôle ne peut pas ouvrir. */
export function ecransFermes(adminPrefix: string, role: string | null): ReadonlySet<string> {
  const base = `/fr/${adminPrefix}`;
  const chemins = [
    ...buildAdminNav(adminPrefix, {
      formateursFreelance: true,
      dossiersEtContrats: true,
      entreesFormateurs: { aFaire: true, missions: true, honoraires: true },
      virementsAFaire: true,
    }).map((i) => i.href.slice(base.length)),
    ...Object.values(ADMIN_LIENS_EPINGLES),
  ];
  return new Set(
    chemins
      .filter((chemin) => {
        const regle = REGLES.find(([ecrans]) => ecrans.test(chemin));
        return regle !== undefined && !regle[1](role);
      })
      .map((chemin) => `${base}${chemin}`),
  );
}
