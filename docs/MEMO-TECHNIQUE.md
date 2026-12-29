# Mémo technique : ma collection de CD

> À jour au 28/12/2026 (Service Worker v113, lot « liens d'écoute Qobuz et Apple Music »).
> Si ces numéros ne correspondent plus au code, le mémo est en retard : le mettre à jour dans la même PR.

Ce mémo explique le fonctionnement de l'outil et les gestes à faire. Il ne décrit pas l'utilisation
de la page. Il sert à se souvenir des étapes dans quelques mois.

---

## 1. Vue d'ensemble

```
Discogs (ma collection, mes champs perso)        MusicBrainz (œuvres, pochettes, années)
                \                                  /
                 scripts/sync.py  (+ musicbrainz.py, annees.py)
                                 |
                       data/collection.json  (+ data/musicbrainz.json)
                                 |
        page web : index.html, style.css, app.js  ->  GitHub Pages  ->  Mac, iPhone, iPad
```

- La **synchro** lit Discogs et MusicBrainz, puis écrit des fichiers JSON dans `data/`.
- La **page** ne fait que lire ces fichiers. Elle n'appelle Discogs ou GitHub qu'au moment d'une modification
  (voir partie 5).
- Le site public : https://sebstz33.github.io/ma-collection-cd/. GitHub le republie à chaque changement sur `main`.

### Quel fichier sert à quoi

| Fichier | Rôle | Qui l'écrit |
|---|---|---|
| `scripts/sync.py` | La synchro : lit Discogs, appelle MusicBrainz, écrit `data/collection.json` | Claude (code) |
| `scripts/musicbrainz.py` | La recherche MusicBrainz : œuvres, pochettes, compositeurs, durées, années | Claude (code) |
| `scripts/liens_ecoute.py` | Liens d'écoute Qobuz et Apple Music (MusicBrainz, puis code-barre) | Claude (code) |
| `scripts/annees.py` | Calcule les années d'enregistrement, écrit le rapport des années | Claude (code) |
| `scripts/proposer_rattachements.py` | Propose les disques MusicBrainz des CD d'un coffret (partie 3) | Claude (code) |
| `scripts/test_musicbrainz.py` | Ancien test de correspondance, ne modifie rien | Claude (code) |
| `data/collection.json` | Toute la collection, lue par la page | la synchro |
| `data/musicbrainz.json` | Mémoire de la recherche MusicBrainz (pour ne pas tout rechercher chaque fois) | la synchro |
| `data/musicbrainz_manuel.json` | Coffrets rattachés à la main, CD par CD | Claude, d'après mes choix |
| `data/commentaires_oeuvres.json` | Mes commentaires sur les œuvres et les versions | la page (partie 5) |
| `data/rapport_annees.txt`, `data/rapport_roles.txt` | Rapports de contrôle | la synchro |
| `index.html`, `style.css`, `app.js` | La page | Claude (code) |
| `service-worker.js`, `manifest.json`, `icones/` | L'application installée sur l'iPhone (PWA) | Claude (code) |
| `bibliotheques/zxing/` | Le lecteur de code-barre (ZXing, licence MIT, version 3.1.6) : un script et un fichier WebAssembly d'environ 1 Mo | copié tel quel du paquet `zxing-wasm` |
| `.github/workflows/synchro.yml` | La synchro automatique chez GitHub | Claude (code) |
| `.env` (sur le Mac seulement) | Mon jeton Discogs pour une synchro locale. Ignoré par Git, jamais publié | moi |

---

## 2. La synchro

### Automatique

- Tous les **dimanches à 3 h 30 à Paris en hiver** (4 h 30 en été). GitHub compte en heure UTC :
  le réglage est `cron: "30 2 * * 0"` dans `.github/workflows/synchro.yml`.
- GitHub lance `scripts/sync.py` sur une de ses machines, puis enregistre `data/` dans le dépôt
  **seulement si quelque chose a changé**. Le site se met alors à jour tout seul.

### À la main

Sur github.com : onglet **Actions** › **Synchro Discogs et MusicBrainz** › **Run workflow**.

- Laisser la case « Éditions à relire » **vide** pour une synchro normale.
- Où trouver le n° : dans la fiche, ligne « N° Discogs », bouton **Copier**. Inversement, taper un n° (ou coller
  un lien Discogs) dans la recherche de l'outil retrouve le disque.
- Y mettre des n° Discogs d'éditions (`20144050` ou `20144050,123456`, liens Discogs acceptés aussi) pour **forcer** la relecture de ces
  éditions. La synchro reste complète : toute la collection est traitée comme d'habitude, et ces éditions-là
  sont **en plus** relues entièrement, comme si elles étaient nouvelles :
  - leur fiche Discogs est relue même si elle a moins de 30 jours ;
  - leur recherche MusicBrainz est refaite (en premier) même si elle était déjà faite.
  Sans cela, une correction faite sur Discogs (plages, crédits) ou sur MusicBrainz ne serait vue qu'au bout
  de 30 jours, ou jamais pour MusicBrainz. Les champs perso et les dossiers, eux, sont relus à chaque synchro.
- Une synchro dure de 2 à 20 minutes d'habitude, jusqu'à 1 h quand beaucoup d'éditions sont à relire sur MusicBrainz. Deux synchros ne tournent jamais en même temps.
- **Durée limitée** : la recherche MusicBrainz s'arrête d'elle-même au bout d'**une heure** (`DUREE_MAX_RECHERCHE`
  dans `musicbrainz.py`) et la synchro enregistre ce qui est fait ; la suivante reprend avec les disques restants.
  Le job GitHub, lui, est coupé à **90 minutes** (`timeout-minutes` dans `synchro.yml`) : un job coupé
  n'enregistre **rien**, d'où la marge de 30 minutes.
- **MusicBrainz surchargé (503)** : MusicBrainz répond « 503 » quand il est surchargé ou quand l'adresse de la
  machine GitHub (partagée avec d'autres) dépasse son quota. Dès le premier 503, la synchro passe à une requête
  toutes les 3 s pour la suite (`PAUSE_APRES_SURCHARGE`) et réessaie jusqu'à 8 minutes environ avant d'ignorer un disque
  (`ATTENTES_SURCHARGE`, en respectant l'en-tête Retry-After). Le bilan de fin donne le nombre de disques ignorés
  et de 503 reçus.
- **Suivre en direct** : ouvrir le run en cours (onglet Actions), puis l'étape « Lancer la synchro ». Les messages
  s'affichent au fur et à mesure (`python3 -u`) : « 25/200 », disques ignorés, disques lents (plus d'une minute),
  et à la fin la durée de la recherche MusicBrainz, dont le temps passé sur Apple et Qobuz (10 s d'attente au plus par page).

### Quand la lancer à la main

- Après avoir ajouté ou corrigé des disques sur Discogs, si je ne veux pas attendre dimanche.
- Après la fusion d'une PR qui modifie `sync.py`, `musicbrainz.py`, `annees.py` ou `data/musicbrainz_manuel.json`.
- Après une correction sur MusicBrainz ou Discogs pour une édition précise : la mettre dans « Éditions à relire ».

Après une synchro : dans GitHub Desktop, **Fetch origin** puis **Pull** sur `main` pour récupérer les nouvelles
données sur le Mac.

### Ce que la synchro relit

- Les **nouveaux disques**, et les fiches Discogs de plus de **30 jours** (`JOURS_AVANT_RAFRAICHISSEMENT`).
- Sur MusicBrainz, seulement ce qui n'a pas encore été trouvé, sauf si l'on augmente `VERSION_RECHERCHE`
  dans `musicbrainz.py` (16 aujourd'hui). Dans ce cas, toute la collection est recherchée une fois de plus,
  ce qui prend une vingtaine de minutes.

### Les options du script

À utiliser sur le Mac (`python3 scripts/sync.py …`) ou, pour `--relire`, par la case « Éditions à relire ».

| Option | Effet |
|---|---|
| *(aucune)* | Synchro normale |
| `--relire 20144050,123456` | Relit ces éditions sur Discogs et MusicBrainz tout de suite |
| `--relire-tout` | Relit toutes les fiches Discogs (environ 1 seconde par disque) |
| `--musicbrainz-tout` | Refait la recherche MusicBrainz de toute la collection |

### Le secret DISCOGS_TOKEN

- La synchro de GitHub utilise mon jeton Discogs, rangé dans le secret `DISCOGS_TOKEN`
  (dépôt › **Settings** › **Secrets and variables** › **Actions**). Il n'est jamais écrit en clair.
- Pour le changer : Discogs › Paramètres › Developers › **Generate new token**, puis **Update** sur le secret.
- Sur le Mac, le même jeton est dans le fichier `.env` (modèle : `.env.exemple`).

---

## 3. MusicBrainz et les coffrets

### La recherche automatique

Pour chaque édition, `musicbrainz.py` cherche la parution MusicBrainz correspondante (par le lien Discogs,
par le master, par le code-barres…). Elle en tire les œuvres, les compositeurs, la pochette (Cover Art Archive),
les années d'enregistrement, les durées (si Discogs n'en a pas) et « Live » d'après les notes.
Dans un coffret, chaque plage est rapprochée par n° de CD et de plage, ou par intitulé.
Quand un enregistrement est relié à plusieurs œuvres, le mouvement (œuvre qui a une « parente ») passe avant
l'œuvre entière ; pour un pot-pourri de pièces distinctes, c'est la première (`oeuvre_de_plage`).

### Les liens d'écoute (Qobuz, Apple Music)

`liens_ecoute.py` donne à chaque édition au plus un lien Qobuz et un lien Apple Music (bloc « Écouter » de la fiche,
filtre « Avec lien d'écoute »). Ordre : les liens de la parution MusicBrainz, sinon ceux des autres parutions du même
album (la version numérique les porte presque toujours, la parution CD rarement), sinon par le code-barre Discogs :
service public d'Apple (iTunes Lookup) ; pour Qobuz, numéro d'album = code-barre sur 14 chiffres sans le chiffre de
contrôle, gardé seulement si la page Qobuz répond. Seuls les liens MusicBrainz de type « streaming » comptent (pas
« purchase for download ») et une page boutique est ramenée au lecteur (même numéro). Un lien trouvé est gardé
d'une synchro à l'autre (`liens_ecoute` dans `data/musicbrainz.json` et `data/collection.json`).

### Le rattachement manuel, CD par CD

Certains coffrets n'existent sur MusicBrainz que comme un bloc, sans pochette par CD. On rattache alors
chaque CD du coffret à un disque MusicBrainz séparé, dans `data/musicbrainz_manuel.json` :

```json
"2070889": {
  "1": "https://musicbrainz.org/release/2331d5ea-…",
  "2": "https://musicbrainz.org/release/…#2"
}
```

- La clé est le n° Discogs du coffret, puis le n° de chaque CD.
- La valeur est un **ID de disque** MusicBrainz (onglet « ID de disque »), ou un **lien de parution**.
  `#2` à la fin veut dire « son 2e CD ».
- C'est un **complément** : la recherche automatique se fait quand même. Les CD rattachés apportent
  pochette, œuvres et durées, et l'emportent sur l'automatique pour leur CD.
- Si le nombre de plages diffère entre le CD et le disque rattaché, ce CD garde les œuvres de l'automatique.
- Un disque simple sans correspondance automatique se rattache de la même façon (`"1": lien`).
- **Depuis la fiche** (appareil avec jeton GitHub) : « 🔗 Rattacher à MusicBrainz », en bas de la fiche.
  Une case par CD, pré-remplie avec ce qui est déjà enregistré ; une case vide retire le rattachement.
  L'outil écrit directement dans `data/musicbrainz_manuel.json` sur `main`, comme les commentaires.
  Pris en compte à la synchro suivante, ou tout de suite : Run workflow avec le n° dans « Éditions à relire ».

### Le circuit pour un nouveau coffret

1. Le coffret doit déjà être relié à MusicBrainz (une synchro faite).
2. Sur le Mac, depuis le dossier du projet : `python3 scripts/proposer_rattachements.py <n° Discogs>`.
   Environ 8 secondes par CD.
3. Le script écrit à la racine `rattachements-<n°>.html` (vérification dans Safari) et `rattachements-<n°>.csv`
   (à corriger dans Excel). Ces fichiers ne sont pas enregistrés dans le dépôt.
4. Je renvoie le `.csv` à Claude, qui le convertit dans `data/musicbrainz_manuel.json`.
5. PR fusionnée, puis une synchro (dimanche ou à la main).

---

## 4. Les champs perso Discogs

Les noms ci-dessous sont **écrits en dur** en tête d'`app.js`. Si je renomme un champ sur Discogs, il faut
renommer la constante dans le code, sinon la page ne le trouve plus.

| Champ Discogs | Type | Contenu attendu |
|---|---|---|
| Localisation | liste | Où est le disque (« Introuvable » = perdu pour de bon). Les valeurs **Paris, Montpellier, Numérique, Streaming** sont aussi écrites en dur (`LIEUX_HASARD`, boutons de « Au hasard ») |
| Description | texte | Texte libre, retours à la ligne gardés |
| Notes personnelles | texte | Texte libre |
| Liens externes | texte | Une adresse par ligne, nom facultatif devant : `Diapason \| https://…` |
| Pistes favorites | texte | Positions des plages : `1, 8` (rempli par les cœurs de la page) |
| Statut d’écoute | liste | À écouter 🎧, Favori ★, À chercher 🔍 (égaré), ou Aucun |
| Live / Studio | liste | Live, Live et Studio, Studio, ou vide (alors « Live » automatique d'après le titre ou les notes) |
| Photo principale | liste | Automatique (MusicBrainz d'abord) ou Discogs |
| Année d’enregistrement (manuelle) | texte | `1958`, `1958-1961`, `1958, 1960-1961 & 1963` ou `à trouver`. Prioritaire sur les années trouvées, jamais écrit par l'outil |

Les autres champs perso (Source…) sont affichés tels quels dans la fiche, sans traitement particulier. « Ma note » (les étoiles) n'est pas un champ perso mais la note Discogs.

À savoir :

- Discogs refuse un texte de plus de **255 caractères**. Le formulaire de la page affiche un compteur.
- L'API Discogs **ne sait pas vider une liste** : d'où l'option « Aucun » du Statut d’écoute.
- Le nom contient une apostrophe typographique (`’`), pas une apostrophe droite (`'`).

### CHAMPS_NON_PUBLIES

Le site est public. Pour qu'un champ perso ne soit jamais publié, ajouter son nom dans
`CHAMPS_NON_PUBLIES` en tête de `scripts/sync.py`, par exemple `{"Notes confidentielles"}`.
Seule la synchro de GitHub retire ce champ : une synchro lancée sur le Mac le garde.
Aujourd'hui la liste est vide (tout est publié, par choix).

---

## 5. Modifier depuis la page : les deux jetons

Chaque jeton se colle **une fois par appareil** (Mac, iPhone, iPad), en bas des filtres. Il reste dans le
navigateur de l'appareil, il n'est ni dans le dépôt ni sur le site. Sans jeton, la page est en lecture seule.

### Jeton Discogs (bouton « ⚙︎ Jeton Discogs »)

- Sert à **✎ Modifier** une fiche et aux cœurs des pistes favorites.
- La page vérifie auprès de Discogs qu'il s'agit bien de mon compte.
- Une modification se voit tout de suite sur l'appareil qui l'a faite, et sur les autres après la synchro suivante.

### Jeton GitHub (commentaires sur les œuvres)

- Sert à écrire `data/commentaires_oeuvres.json` depuis la page Œuvre. Chaque enregistrement est un commit
  sur `main`, visible sur le site une minute plus tard.
- Jeton **fine-grained** : github.com › Settings › Developer settings › Personal access tokens ›
  **Fine-grained tokens** › Generate new token.
  - Repository access : **Only select repositories** › `ma-collection-cd`.
  - Permissions › Repository › **Contents : Read and write**.
  - Noter sa **date d'expiration** : à cette date, il faut en créer un nouveau et le recoller sur chaque appareil.
- Format du fichier : `"oeuvres"` (clé = ID MusicBrainz de l'œuvre) et `"versions"`
  (clé = `<œuvre>|<n° Discogs>` ou `<œuvre>|<n° Discogs>|<CD>`).
  Plus `"favorites"` : liste des ID MusicBrainz des **œuvres favorites** (signe ♪, coché sur la page Œuvre
  avec le jeton GitHub ; affiché dans l'onglet Œuvres, qui a une case « Œuvres favorites », et sur la fiche).
  La même liste reçoit les **parties favorites** (une partie est une œuvre MusicBrainz avec son propre ID ; ♪ au bout
  de chaque partie sur la page Œuvre ; toutes les ID d'une partie de fiches jumelles sont ajoutées ensemble).
  Le lien œuvre -> partie vient de `parente` dans `collection.json`. Picto unique : `pictoFavori()` (rond ambre,
  classe CSS `rond-favori`), devant la partie dans le tableau des parties et sur les plages de la fiche ;
  onglet Œuvres : « · 2 parties ♪ » pour une œuvre non favorite (la case « Œuvres favorites » la garde).
  Et `"categories"` : catégorie choisie à la main pour une œuvre (✎ sur la page Œuvre), prioritaire sur la règle
  du nom et sur la majorité des disques.
- Page Œuvre : repères (composition, première, tonalité) et liste complète des parties demandés à MusicBrainz
  (puis Wikidata) à l'ouverture, gardés 30 jours dans le navigateur (clé `infos-oeuvres`, `VERSION_INFOS`) ;
  si la nouvelle demande échoue (hors ligne, MusicBrainz en panne), les données gardées sont montrées même plus anciennes.
  `<CD>` est le disque de la **première** plage de la version (« CD 40 »), même quand la page affiche
  « CD 40-41 » pour une version à cheval sur deux disques (`disque` = clé, `disques` = affichage).

---

## 6. Le Service Worker (l'application iPhone)

`service-worker.js` garde une copie de la page sur l'appareil, pour qu'elle s'ouvre vite et sans réseau.

- **Règle** : après toute modification de `index.html`, `style.css`, `app.js` ou `manifest.json`, augmenter
  `VERSION` en tête de `service-worker.js` (`"v102"` → `"v103"`). Sans cela, l'iPhone garde l'ancienne page.
- L'application se recharge d'elle-même au retour dans l'app (après fermeture de la fiche si une fiche est ouverte).
- Les **données** (`collection.json`, `commentaires_oeuvres.json`) ne demandent pas de changer la version : elles sont lues d'abord sur le réseau, la copie gardée ne sert que hors connexion.
- Le Service Worker ne marche qu'en https, donc pas en test local sur `localhost` : là, seul Cmd+Option+R compte.
- Les pochettes sont gardées à part (réserve « pochettes ») : elles ne se rechargent pas à chaque version.
- Le lecteur de code-barre est gardé à part lui aussi (réserve « bibliotheque-zxing-3.1.6 »), mis en réserve dès
  l'installation pour scanner en boutique sans réseau. Il n'est téléchargé qu'une fois par appareil. Pour passer
  à une autre version de ZXing : remplacer les fichiers de `bibliotheques/zxing/` et changer le numéro dans
  `RESERVE_ZXING` (l'ancienne réserve est alors effacée).

### L'onglet Scanner (code-barre)

- Safari ne sait pas lire un code-barre seul : `app.js` charge ZXing au premier toucher sur « Scanner un disque ».
- La caméra ne marche qu'en https (le site) ou sur `localhost` (le Mac). Depuis l'iPhone vers le serveur du Mac
  (adresse en http), elle est refusée : sur iPhone, on teste sur le site, après fusion.
- La comparaison ne garde que les chiffres, sans les zéros du début (un UPC à 12 chiffres = l'EAN-13 précédé
  d'un 0). Elle accepte aussi un code noté sur Discogs sans son dernier chiffre (le chiffre de contrôle), ou
  avec des chiffres en plus à la fin.
- Un code tapé à la main qui ne correspond à rien cherche ensuite les codes qui contiennent ces chiffres (5 au moins).
- En bas de l'onglet : les disques sans code-barre sur Discogs (hors « À Vendre »), rangés par méta-catégorie.

---

## 7. La routine sur le Mac

Dossier : `~/Code/ma-collection-cd`. Python 3.9.

### Voir la page en local

1. Dans le Terminal, depuis le dossier : `serveur` (alias de `python3 -m http.server 8000`).
2. Ouvrir http://localhost:8000 dans Safari.
3. Après chaque changement de fichier : **Cmd+Option+R** (rechargement forcé). Attention, Cmd+Maj+R ouvre le mode Lecture.
4. `Ctrl+C` dans le Terminal arrête le serveur.

### Un chantier, de bout en bout (GitHub Desktop)

1. Branche `main`, **Fetch origin** puis **Pull origin** : partir de la dernière version.
2. **Branch › New Branch** : une branche par chantier, nommée simplement (`memo-technique`, `tri-oeuvres`…).
3. Claude modifie les fichiers dans le dossier. Je teste avec `serveur`.
4. Dans GitHub Desktop : cocher les fichiers, écrire un résumé, **Commit to <branche>**.
5. **Publish branch** la première fois, puis **Push origin**.
6. **Create Pull Request** : coller le titre et la description donnés par Claude.
7. Sur github.com : **Merge pull request** › **Confirm merge**.
8. Retour sur `main` dans GitHub Desktop, **Pull origin**.

### Les données sur le Mac

- **Ne pas committer `data/`** après une synchro faite sur le Mac : c'est la synchro de GitHub qui fait foi,
  sinon conflit sur `collection.json`. Dans GitHub Desktop : clic droit sur les fichiers `data/` › **Discard Changes**
  (ou `git checkout data/` dans le Terminal).
- Exception : `data/musicbrainz_manuel.json`, que l'on modifie exprès.
- Pour récupérer une synchro de GitHub sur une branche de travail : Pull sur `main`, puis sur la branche
  **Branch › Update from main**.

---

## 8. En cas de panne

| Symptôme | Cause probable | Que faire |
|---|---|---|
| « Disque … ignoré pour MusicBrainz (HTTP Error 500/503) » dans le journal | MusicBrainz est resté indisponible malgré 4 nouveaux essais (après 5, 15, 30 et 60 s) | Relancer la synchro plus tard, avec le n° dans « Éditions à relire » |
| « Fiche … ignorée (erreur …) » dans le journal de synchro | Une fiche Discogs n'a pas répondu | Rien de grave : elle sera relue la prochaine fois, ou avec « Éditions à relire » |
| Synchro en rouge, erreur 401 de Discogs | Jeton `DISCOGS_TOKEN` révoqué ou changé | Générer un nouveau jeton Discogs, mettre à jour le secret (partie 2) et le `.env` du Mac |
| Page : « Discogs refuse le jeton (code 401/403) » | Jeton Discogs de l'appareil périmé | Recoller un jeton valide (⚙︎ Jeton Discogs) |
| Page : « GitHub refuse le jeton (code 401) » | Jeton GitHub expiré | Créer un nouveau jeton fine-grained (partie 5) et le recoller |
| Page : « GitHub refuse (code 403) » | Le jeton n'a pas le droit Contents : Read and write sur ce dépôt | Corriger les droits du jeton sur github.com, ou en créer un nouveau |
| Un commentaire n'apparaît pas sur un autre appareil | Le site met environ une minute à se republier | Attendre, puis recharger |
| L'iPhone montre l'ancienne page | `VERSION` du Service Worker pas augmentée, ou app pas encore relancée | Vérifier `VERSION` ; fermer l'app et la rouvrir |
| Le Mac montre l'ancienne page | Cache de Safari | Cmd+Option+R |
| Une modification faite sur la page n'est pas sur les autres appareils | Normal : elle arrive avec la synchro suivante | Attendre dimanche, ou lancer la synchro |
| Push refusé dans GitHub Desktop (« rejected ») | Le robot de synchro a écrit sur GitHub entre-temps | **Fetch origin**, puis **Pull**, puis **Push** |
| Conflit sur `data/collection.json` | `data/` modifié sur le Mac et sur GitHub | Garder la version de GitHub : Discard sur le Mac, puis Pull |
| Site injoignable ou pas à jour après une fusion | GitHub Pages en cours de publication (ou en panne) | Onglet **Actions** › « pages build and deployment » : attendre qu'il soit vert |
| Un coffret sans pochettes par CD | Absent ou incomplet sur MusicBrainz | Rattachement manuel (partie 3) |
