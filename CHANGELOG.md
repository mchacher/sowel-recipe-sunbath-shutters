# Changelog

All notable changes to this recipe. Versions follow semver.

## v0.1.3

- **Shutters stay open.** The recipe opens and closes with OPEN and CLOSE, like the buttons of the app, instead of "position 100". On Schneider S520567 modules, that position order raised the shutter and let it come back down ten seconds later, while the module kept reporting 100 %.
- **Opening again a shutter the recipe opened no longer takes it away from the recipe**: it still closes in the evening. Closing it, stopping it or moving it elsewhere is still a gesture.

## v0.1.2

- **A form that reads well on a phone**: shorter labels and help texts, and the delays are plain numbers in minutes or hours instead of `10m`. An instance that holds the old form keeps working; its three delays show empty until they are filled in again.
- **The recipe says what it is doing** on its line in Sowel: open since 11:54, waiting for the sun, too mild outside, paused until tomorrow.
- **The log names the room** of shutters that share a name, and counts them beyond three.

## v0.1.1

- **The outdoor maximum is 10 °C by default** instead of 15 °C. On the first installation, over two months, the heating need falls sharply once the day averages more than 8 to 10 °C. An instance that has its own value keeps it.

## v0.1.0

First version (spec 001): opens the shutters of an empty home while the winter sun shines, from the solar production and the outdoor and indoor temperatures.
