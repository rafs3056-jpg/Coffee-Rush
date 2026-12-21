# Coffee Rush

Coffee Rush est un jeu web optimisé pour mobile. Tu es barista pendant 90 secondes : choisis les commandes, prépare les bonnes boissons et enchaîne les combos pour maximiser ton score.

## Lancer le jeu

```sh
npm start
```

Ouvre [http://localhost:8080](http://localhost:8080) dans un navigateur. Le serveur écoute uniquement en local. Tu peux aussi utiliser le mode mobile des outils de développement pour tester l’interface tactile.

## Commandes

1. Sélectionne une carte client.
2. Choisis la boisson demandée.
3. Maintiens le bouton de préparation.
4. Relâche lorsque la jauge traverse la zone verte.

Pour un latte ou un cappuccino, refais la même manipulation pour le lait.

| Boisson | Café | Lait |
| --- | ---: | ---: |
| Espresso | 70 % | — |
| Latte | 45 % | 55 % |
| Cappuccino | 50 % | 65 % |

Une zone parfaite rapporte un bonus. Les clients VIP sont moins patients mais rapportent plus. Une erreur ou une commande expirée réinitialise le combo.

## Fonctionnalités

- Interface tactile responsive et accessible au clavier
- Trois recettes, clients VIP, combos et multiplicateurs
- Record et préférences sauvegardés localement
- Effets sonores et vibrations
- Manifeste web et cache hors ligne

## Tests

```sh
npm test
```
