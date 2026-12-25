# Sowel recipe: Sunbath shutters (Bain de soleil)

Recipe id `sunbath-shutters`, for [Sowel](https://docs.sowel.org) 1.101.0 or later.

In winter, a window in the sun heats a room for free. While nobody is home, this recipe opens the shutters when the sun is really there and closes them when it has gone. It reads the sun from your solar panels, so it sees the clouds and the hills around the house.

## What it does

- **Opens** when the solar power stays high for 10 minutes, it is below 15 °C outside and below 24 °C inside.
- **Closes** when the power stays low for 30 minutes, the inside reaches 24 °C, the night falls, or the solar measure stops.
- **Closes only what it opened.** A shutter that was already open is left alone, at night too.
- **Never fights you.** Move one of its shutters and it opens nothing more until the next day. The others it opened still close.
- **Opens twice a day at most.**

An open shutter on the ground floor shows the inside and gives a way in. Choose the shutters with that in mind.

## Parameters

| Parameter                         | Default           | Meaning                                                                    |
| --------------------------------- | ----------------- | -------------------------------------------------------------------------- |
| Zone, shutters                    |                   | The shutters, in the zone or below it                                      |
| Sun measure                       |                   | The solar production meter, or one panel                                   |
| Power on a sunny winter day       |                   | What it measures at midday on a clear winter day. The thresholds follow it |
| Outdoor temperature, maximum      | 15 °C             | No opening at or above it                                                  |
| Indoor temperature, maximum       | none, 24 °C       | Optional sensor. Closes when the inside reaches it                         |
| Nobody home                       | enabled by a mode | Or after a time without motion in the zone (12 h)                          |
| Opening and closing thresholds    | 40 %, 15 %        | Share of the sunny-day power                                               |
| Delays before opening and closing | 10 min, 30 min    | A passing cloud does nothing                                               |
| Sun on this façade from, until    | none              | For a façade in the sun only part of the day                               |
| Open position                     | 100 %             | 20 % or more                                                               |
| Openings a day                    | 2                 |                                                                            |

Create one instance per façade: east and west do not get the sun together.

## Use it with an absence mode

Sowel has no absence state of its own. Create a mode for it, and let the mode enable this instance; the mode for your return disables it. When it is disabled, the shutters stay as they are and the recipe forgets them.

If you leave with the shutters open, the recipe does not take them. Have the mode close them.

## En français

**Bain de soleil** ouvre les volets d'une maison vide quand le soleil d'hiver est vraiment là, et les ferme quand il part.

- Ouverture : production solaire haute pendant 10 minutes, moins de 15 °C dehors, moins de 24 °C dedans.
- Fermeture : production basse pendant 30 minutes, 24 °C atteints dedans, nuit, ou mesure du soleil en panne.
- La recette ne ferme que les volets qu'elle a ouverts.
- Si vous touchez à l'un de ses volets, elle n'ouvre plus rien jusqu'au lendemain.
- Créez une instance par façade.

Pour les absences, créez un mode qui active l'instance, et un autre qui la désactive à votre retour. Si vous partez volets ouverts, la recette ne s'en occupe pas : faites-les fermer par le mode.

## Development

```bash
npm install
npm run validate
```

The specification is in [specs/001-sunbath-shutters](specs/001-sunbath-shutters/spec.md).
