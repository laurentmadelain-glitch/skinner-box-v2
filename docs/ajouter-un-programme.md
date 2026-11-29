# Ajouter un programme

1. Copier `src/schedules/_template.js` en `src/schedules/<nom>.js`.
2. En tête du fichier : la règle en langage courant et une référence.
3. `validate(spec, check)` : lire les paramètres du fichier de session.
   `check.duration(spec, "t", {required: true, positive: true})` convertit
   une durée en ms et signale les erreurs ; il existe aussi `check.key`,
   `check.keyList`, `check.integer`, `check.oneOf`. Tout champ non lu est
   signalé comme « champ inconnu ».
4. `create(spec, context)` : renvoyer un objet avec `keys`, `start(t)`,
   `update(t)`, `response(t, key)`, `state()`, `stop(t)` (voir
   `src/schedules/registry.js`). `update` et `response` renvoient
   `{reinforce: true/false, events: [...]}`. Le temps `t` est le temps du
   programme en ms ; pas de minuteur, pas d'accès à l'écran.
5. Ajouter la ligne `<script src="src/schedules/<nom>.js"></script>` dans
   `index.html` et le fichier dans la liste `FILES` de `tests/run.js`.
6. Écrire `tests/<nom>.test.js` avec les cas de test du cahier des charges
   (réponses simulées à des instants fixés), l'ajouter à `TESTS` dans
   `tests/run.js`, et lancer `node tests/run.js`.

Exemple complet et court : `src/schedules/vi.js` et `tests/vi.test.js`.
