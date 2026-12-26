# Tashkent Skyline

A Claude Code theme: Tashkent's skyline in pixel art, under the city's real sun, moon and weather.

![The skyline at sunset](images/sunset.png)

| Noon | Night |
| --- | --- |
| ![The skyline at noon](images/noon.png) | ![The skyline at night](images/night.png) |

- The sun and moon stand where they really are over Tashkent, and the moon shows its real phase.
- The weather is Tashkent's own: clouds, rain, snow, fog and thunderstorms, updated about every 15 minutes. Snow stays on the roofs until it melts.
- The app turns light at Tashkent's sunrise and dark at its sunset, wherever you are.
- The background shows in the Claude desktop and mobile apps, not in the terminal.

## Install

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `aslkhon/tashkent-skyline`, then **Add plugin**.

At the prompt of a terminal session (answer `y` to add the marketplace, then pick a scope):

```
/plugin install tashkent-skyline --marketplace aslkhon/tashkent-skyline
```

From a shell:

```
claude plugin install tashkent-skyline --marketplace aslkhon/tashkent-skyline
```

Sessions that are already open need a restart.

## Weather and privacy

While the background is showing, your computer asks [Open-Meteo](https://open-meteo.com) for Tashkent's weather. Open-Meteo sees your IP address and the city's coordinates, and nothing from your chats. If it can't be reached, the last weather stays for three hours, then the sky goes back to plain.

[Weather data by Open-Meteo.com](https://open-meteo.com), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its free service is for non-commercial use.
