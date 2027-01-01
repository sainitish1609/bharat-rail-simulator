<div align="center">

# Bharat Rail Simulator

### Realistic Edition · भारत रेल सिम्युलेटर

**Take the controls of an Indian Railways express, right in your browser.**<br>
Real braking. Live signals. Elephants on the line.

[**▶ PLAY NOW**](https://melissa-painting-lessons-mins.trycloudflare.com) &nbsp;·&nbsp; [**🎬 Watch the trailer**](docs/media/trailer.mp4) &nbsp;·&nbsp; [**⌨️ Controls**](#controls) &nbsp;·&nbsp; [**🛠 Run it yourself**](#run-it-yourself)

![Tests](https://github.com/sainitish1609/bharat-rail-simulator/actions/workflows/test.yml/badge.svg)
![Licence: MIT](https://img.shields.io/badge/licence-MIT-orange)
![No install](https://img.shields.io/badge/install-none-brightgreen)
![Ads: none](https://img.shields.io/badge/ads-none-blue)

<img src="docs/media/loco.webp" width="100%" alt="A WAP-7 locomotive passes at sunset with its headlamps lit">

</div>

<br>

## Feel the railway

<table>
<tr>
<td width="50%"><img src="docs/media/pamban.webp" width="100%" alt="An express crosses the sea on the Pamban Bridge"><br><b>Cross the sea at Pamban</b><br>Open water on both sides, and a lifting span ahead.</td>
<td width="50%"><img src="docs/media/cab.webp" width="100%" alt="View from the driver's cab as the train runs into a station"><br><b>Sit in the driver's seat</b><br>Every lever, switch and gauge on the desk works.</td>
</tr>
<tr>
<td><img src="docs/media/wildlife.webp" width="100%" alt="An elephant herd beside the track at sunset"><br><b>Share the forest</b><br>Elephant herds cross the line. Deer, nilgai, cattle and tigers live beside it.</td>
<td><img src="docs/media/points.webp" width="100%" alt="A train approaches over a junction"><br><b>Choose your track</b><br>Set the route and watch the points slide over before you reach them.</td>
</tr>
<tr>
<td><img src="docs/media/duronto.webp" width="100%" alt="Duronto coaches catch the evening light"><br><b>Haul famous trains</b><br>Duronto, Tejas, Humsafar, Shatabdi, Vande Bharat and more.</td>
<td><img src="docs/media/ghat.webp" width="100%" alt="A train comes out of a tunnel in the Western Ghats"><br><b>Climb the ghats</b><br>Tunnels, steep grades and long descents that test your brakes.</td>
</tr>
</table>

<br>

## Gallery

<img src="docs/media/shot-wap7.jpg" width="100%" alt="WAP-7 at speed in evening light">

<table>
<tr>
<td width="50%"><img src="docs/media/shot-newdelhi.jpg" width="100%" alt="New Delhi station in the evening"></td>
<td width="50%"><img src="docs/media/shot-pamban.jpg" width="100%" alt="The lifting span of the Pamban Bridge"></td>
</tr>
<tr>
<td><img src="docs/media/shot-elephants.jpg" width="100%" alt="Elephants at sunset"></td>
<td><img src="docs/media/shot-duronto.jpg" width="100%" alt="Duronto Express at sunset"></td>
</tr>
<tr>
<td><img src="docs/media/shot-night.jpg" width="100%" alt="A station on a rainy night"></td>
<td><img src="docs/media/shot-deer.jpg" width="100%" alt="Spotted deer grazing"></td>
</tr>
</table>

<sub>Every picture and video on this page was recorded in the game, on the Ultra setting.</sub>

<br>

## What's inside

| | |
| --- | --- |
| 🚆 **Trains** | WAP-7, WAG-9, WAP-4, WCAM-1 and the 8-car Vande Bharat, with LHB and ICF coaches or freight wagons |
| 🗺️ **A whole network** | 6 signature routes, plus 49 stations joined by 52 more legs. Pick two cities and drive between them |
| 🎛️ **Real driving** | Air brakes that take time to fill, traction curves, gradients, wheel slip and regenerative braking |
| 🚦 **Real rules** | Live colour-light signals, Kavach train protection and the vigilance device |
| 📻 **Radio calls** | The guard, station master, section control and track gangs call you. You answer |
| 🐘 **Living animals** | They breathe, blink, graze and watch your train go by |
| 🏛️ **Stations with a soul** | Local art, Indian signboards, food stalls, crowds and Hindi announcements |
| 🔊 **Sound that belongs** | Each view has its own sound: quiet in the cab, busy on the platform |
| 🌦️ **Any weather** | Morning to night, fog, monsoon rain and weather that changes as you drive |
| 🎮 **Your way** | Free drive with no forced stops, three difficulty levels, a driver school and a photo mode |

<br>

## Start in 30 seconds

1. Open the [**game**](https://melissa-painting-lessons-mins.trycloudflare.com) and press **Quick Drive**.
2. Hold **W** for power. Hold **Space** to brake, and **X** to release the brakes.
3. Press **C** to change the view.

> **Best picture:** open **Settings** and choose look **Realistic** with graphics **High** or **Ultra**. On a small laptop, choose **Low** for a smooth run.

<br>

## Controls

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| **W / S** | More / less power | **C** or **1–9** | Change the view |
| **Space / X** | Brake / release | **J** | Choose your track |
| **E** | Emergency brake | **Q / Z** | Answer the radio |
| **F** | Forward, neutral, reverse | **H** | Horn |
| **L** | Headlight | **M** | Look at the desk |
| **P** | Photo mode | **Esc** | Pause and settings |

In the cab you can also click, hold or drag any control with the mouse.

<br>

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/sainitish1609/bharat-rail-simulator.git
cd bharat-rail-simulator/web
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the 345 tests |
| `npm run build` | Makes the finished game in `dist/` |
| `node scripts/public/serve.mjs` | Serves `dist/` on your computer |

Built with Three.js, React and the Web Audio API. There is no server to set up and no account to make.

<br>

## Join in

Found a bug, or want your home station in the game? [Open an issue](https://github.com/sainitish1609/bharat-rail-simulator/issues). Pull requests are welcome: keep changes small, and run `npm test` first.

If you enjoyed the ride, **give it a ⭐**. It helps other rail fans find it.

<br>

<div align="center">
<sub>MIT licence. An independent hobby project, not connected with Indian Railways.</sub>
</div>
