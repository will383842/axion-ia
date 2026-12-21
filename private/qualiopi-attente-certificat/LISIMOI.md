# Visuels Qualiopi en attente du certificat

Ces cinq images affirment la certification (« certifié », « qualité certifiée »).
Elles sont sorties de `public/` tant que le certificat n'est pas obtenu : rien ici
n'est servi par le site. Pour les remettre en ligne après le certificat, les
replacer (même arborescence) dans `public/`, et
remettre leurs références (`src/lib/seo/page-images.ts`, page
`certification-qualiopi`).

## Logos co-marqués « Qualiopi + Axion-IA.com » (retirés le 20/12/2026)

`qualiopi/axion-ia-qualiopi.png`, `qualiopi/qualiopi-actions-de-formation-axion-ia.webp`,
`logos/qualiopi-axion-ia.png`, `email/axion-qualiopi-lockup.png` : logos recomposés
(pas ceux du kit officiel), indexés par Google Images alors que la certification
n'est pas obtenue. Au certificat, préférer le logo officiel du kit du
certificateur (voir `public/qualiopi/README.md`) ; les composants qui citaient ces
chemins sont gardés par `isQualiopiCertificationObtenue()`.
