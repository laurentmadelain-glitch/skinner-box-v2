# Le fichier de données

Une session produit un seul fichier : `<session>_<identifiant>.json`, par
exemple `demo_vi_20261129-141503-3fa2.json`. Le code du participant n'est
pas dans le nom du fichier, seulement à l'intérieur.

## Contenu

- `header` : version du logiciel, nom et copie complète du fichier de
  session (`config_raw` tel qu'écrit, `config` avec les valeurs par défaut
  et les durées en ms), graine, participant (code, identifiants Prolific),
  navigateur (nom et version seulement), taille de l'écran et de la
  fenêtre, fréquence d'affichage mesurée, destination des données, dates de
  début et de fin, statut (`complete`, `incomplete`, `stopped_by_check`) et
  cause de fin.
- `lists` : chaque liste d'intervalles tirée (VI), dans l'ordre d'usage.
- `phases` : un résumé par phase (durée, réponses et renforcements par clé,
  taux par minute, points collectés ou perdus, clics réfractaires…).
- `uploads` : chaque envoi du fichier (Pavlovia, http) et son résultat.
- `events` : un événement par ligne.

## Champs de chaque événement

| Champ | Contenu |
|---|---|
| `t_session_ms` | ms depuis le début de la session |
| `t_phase_ms` | ms depuis le début de la phase |
| `phase_index`, `phase_name` | phase en cours (0 = première) |
| `component` | réservé aux programmes composés |
| `event` | type d'événement (tableau ci-dessous) |
| `key` | `left`, `center`, `right` ou `collect` |
| `input_type` | `mouse`, `keyboard` ou `touch` |
| `x`, `y` | position du clic en fraction de la fenêtre (0 à 1) |
| `target_location` | réponse : position du disque rouge cliqué, de 1 à 12 comme sur un cadran |
| `key_near` | clic hors cible : clé dans laquelle on a cliqué (par ex. un point gris), sinon null |
| `points_total` | total de points après l'événement |
| `schedule_state` | état du programme : `t_schedule_ms`, intervalle en cours, armé ou non |
| `t_drawn_ms` | pour un changement d'affichage : instant où l'image a été dessinée |

## Types d'événements

| `event` | Sens |
|---|---|
| `session_start`, `session_end` | début, fin (avec `status` et `cause`) |
| `instructions_start`, `instructions_end` | écran de consignes affiché, quitté (`screen`) |
| `phase_start`, `phase_end` | début, fin de phase (`reason` : duration, reinforcers, responses, session_end…) |
| `response` | réponse comptée sur une clé active (`irt_ms` : temps depuis la réponse précédente sur la même clé) |
| `refractory_click` | clic pendant la période réfractaire, non compté |
| `inactive_key_click` | clic sur une clé inactive |
| `offkey_click` | clic ailleurs que sur le disque rouge (points gris compris) |
| `collect_period_click` | clic sur une clé pendant que le bouton Collecter est affiché, non compté |
| `reinforcer_setup` | le VI est armé (`setup_at_ms` en temps du programme) |
| `reinforcer_due` | renforcement produit (`points`) |
| `collect_shown` | bouton Collecter affiché |
| `collect` | points collectés (`latency_ms` depuis l'affichage du bouton) |
| `collect_unavailable` | appui sur Collecter alors que rien n'est à collecter |
| `reinforcer_lost` | renforcement perdu (`cause` : collect_window, limited_hold, fin de phase) |
| `visibility_hidden`, `visibility_visible` | onglet masqué, revenu (`hidden_ms`) |
| `fullscreen_exit` | sortie du plein écran |
| `pause`, `resume` | horloges suspendues, reprises (`suspended_ms`) |
| `untrusted_input` | clic ou touche générés par un programme, ignorés |
| `page_closed` | la page a été fermée pendant la session |

## Si le navigateur se ferme

Le fichier est recopié chaque seconde dans le stockage du navigateur
(clé `skinnerbox:<nom du fichier>`, cinq dernières sessions gardées). Sur
Pavlovia ou avec un serveur http, il est aussi envoyé à la fin de chaque
phase. Pour récupérer la copie locale : ouvrir la console du navigateur
sur la page de l'expérience et taper
`copy(localStorage.getItem(JSON.parse(localStorage.getItem("skinnerbox:index")).pop()))`,
puis coller dans un fichier texte. (Un outil plus simple viendra.)
