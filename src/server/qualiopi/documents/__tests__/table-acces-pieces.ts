/**
 * Table de référence : qui ouvre une pièce jointe d'e-mail, préfixe par préfixe. Partagée par les
 * tests de l'aperçu et de la route. Écrite à la main, sans appeler le code testé.
 */
export const ROLES_TESTES = [
  "super_admin",
  "admin",
  "responsable_qualite",
  "secretaire",
  "editor",
  "reader",
  "inconnu",
] as const;

const TOUTE_LA_CONSOLE = [
  "super_admin",
  "admin",
  "responsable_qualite",
  "secretaire",
  "editor",
  "reader",
];
const ADMINISTRATEURS = ["super_admin", "admin"];
const LECTURE_CONTRAT = ["super_admin", "admin", "responsable_qualite", "secretaire"];

export const PIECES: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
  ["documents/cgv/CGV-2026.pdf", TOUTE_LA_CONSOLE],
  ["supports-client/v1/abc/fiche.pdf", TOUTE_LA_CONSOLE],
  ["documents-apporteurs/generes/a-0123.pdf", TOUTE_LA_CONSOLE],
  ["documents-apporteurs/livret/0123.pdf", TOUTE_LA_CONSOLE],
  ["apporteurs/autofactures/a/AXI-APP-2026-0001.pdf", ADMINISTRATEURS],
  ["apporteurs/releves/a/R-2026-01-0123abcd.pdf", ADMINISTRATEURS],
  ["contrats-signes/apporteurs/a/contrat-v2-signe-0123.pdf", LECTURE_CONTRAT],
  ["apporteurs/a/contrat-v2-apporteur-0123abcd.pdf", LECTURE_CONTRAT],
  ["apporteurs/a/contrat-2.8-0123.pdf", ADMINISTRATEURS],
  ["apporteurs/a/contrat-2.11-rempli-0123.pdf", ADMINISTRATEURS],
  ["apporteurs/a/avenant-2.8-1-0123.pdf", ADMINISTRATEURS],
  ["apporteurs/a/preuve-avenant-l-0123.pdf", ADMINISTRATEURS],
  ["documents/2026/facture/FAC-2026-001.pdf", ADMINISTRATEURS],
  ["opco-suivi/d1/accord-m1.pdf", ADMINISTRATEURS],
  ["agenda-formateur/x.ics", ADMINISTRATEURS],
  ["emails-manuels/e1/piece.pdf", ADMINISTRATEURS],
  ["prefixe-inconnu/x.pdf", ADMINISTRATEURS],
  ["apporteurs/inconnu/x.pdf", ADMINISTRATEURS],
];

export const CAS = PIECES.flatMap(([r2Key, roles]) =>
  ROLES_TESTES.map((role) => [r2Key, role, roles.includes(role)] as const),
);
