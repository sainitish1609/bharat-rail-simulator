# The realistic world (built 2026-12-31)

What `look: 'realistic'` and its systems are made of, file by file. Classic and standard looks are unchanged unless stated.
Owner's rules for it: **stations are neat, clean and premium, inside and outside**; trains and tracks look used;
**the player controls the train, the game never does**; build from real photos, compare afterwards.

## Stations
| File | Job |
| --- | --- |
| `world/stationFronts.js` | Real fronts: `ramagundam` (owner's 5 photos), `nagpur`, `secunderabad` (the old front, demolished in reality), `city` (other big stations), `wayside`. Concourse, steps, garden, gate, parked vehicles. While `b.front` is set a `ModelBuilder` puts parts in `frontBody` / `frontMetal`, which `Station.jsx` draws only where the forecourt can be seen |
| `world/stationRooms.js` | Rooms behind the walls: `platformRange` = real furnished rooms; `pane` = one-quad windows whose shader shows a room (`makeRoomMaterial`, after interior mapping) |
| `world/stationCulture.js` | Local art per station: `cultureFor(station)`, `drawMural`, `drawFloor`. Which art hangs where is the game's choice |
| `world/stationSigns.js` | One sign atlas per station: room plates, pictograms, platform plates, name boards, murals |
| `world/models/platformFurniture.js`, `coachBoards.js` | Benches, stalls, bins, lamps; coach numbers and boards |
| `docs/station-data/stations.json` `halts` | Small stations built like the real place (RDM). `build-network.mjs` `SIGNATURE` picks the front |

Extra draw calls: `room`, `hall`, `frontBody`, `frontMetal` (one each per station in view).

## Line, bridges, tunnels, landmarks
| File | Job |
| --- | --- |
| `world/realStructures.js` | `buildRealTunnels` (uneven rock lining, lamps, refuges, cables, fans, portal with name), `litLining` (lamp and daylight baked per corner in `aLit`: +1 draw call per tunnel, no real lights), `buildRealTruss`, `bridgeFittings` (railings, refuges, girders), `pierGeometry`. Wired in `Structures.jsx` |
| `world/models/realLandmarks.js` | `SIGHTS` (power station, rock fort, boulder hills, wind farm, hill temple), `CROPS` (sunflower, cotton, marigold, sugarcane rows that follow the ground). Drawn by `Landmarks.jsx` in BOTH looks; smoke is one `Points`, turbine blades one instanced mesh |
| `network/generateLeg.js` `planSights` | Places them on network legs (own random stream `<id>:sights`; +`sights.test.js`): real ones at Ramagundam and Bhongir, the rest by terrain |
| `world/models/realTrack.js`, `realSignal.js`, `world/grassCover.js`, `GrassField.jsx`, `Forest.jsx`, `Waterfalls.jsx` | Sleepers, rails, signals, grass, trees, falls |
| `world/weathering.js` | Years of use, painted by the shader: `weather(material, kind, …)`; low on stations |

## Motion
`PostFX.jsx` `MOTION_FRAG`: film-like motion blur in the **cab view only**, from depth and the last camera; nearer than 4 m stays sharp;
skipped across camera jumps. One full-screen pass.

## People, cars, sound
`simulation/npc.js` (jobs: smart objects + needs), `npcPose.js`, `npcProps.js`, `npcCrowd.js`, `realPeople.js` (12 Rocketbox people),
`realCars.js`, `audio/objectSounds.js` + `soundField.js` + `spatialMixer.js` (setting `soundOut`: headphones, stereo, surround).

## Engines and streaming
`engines/index.js` runs `signalEngine`, `trainEngine`, `stationEngine`, `sceneryEngine` inside the one `SimulationDriver`
(`protection()` → `signalEngine.protect`, `platformsOf` / `announceContext` → `stationEngine`, `updateWeather` → `sceneryEngine`).
`simulation/runningParts.js`: couplers, brake delay and heat. `world/streaming.js`: only what is near is kept and drawn.
Free drive (`DIFFICULTY.free`): no forced stops, no penalties; J picks the track ahead, Enter opens the run card after arriving.
`scripts/stream/server.mjs` + `viewer.html`: the game runs on the server and is played as video (port 5180).

## Not checked or not done
Real 5.1 output; announcements in Hindi for Secunderabad and Ramagundam; spellings of regional and Urdu name boards;
trains pass through each other (no collisions).

## Cab controls, land and light (2026-12-31)

- **Cab:** every lever, switch and button on the desk works with the mouse (`CabHands.jsx`) or a key (README table). Interlocks: pantograph down opens the
  main breaker; the breaker closes only under the wire; no breaker, parking brake on, or low air = no power. Nothing needs touching at the start of a run.
  ZBAN does nothing (its use was not found in a source). Half power on ZTEL and the coach supply on BLHO are the game's reading of the labels.
- **Land:** fields, banks, trees, boulders and house paint follow the region; the stone bed shares one tone at its edge so two beds meet without a line.
- **Light:** soft cloud shadows move across the land at camera distance; colours graded against photos (viewed only, none copied).
- **Not done:** the cab is the WAP-7/WAG-9 desk for every loco; the grass is thin far from the line; open hills above tunnels are plain.

## Animals, radio, points and ride (2026-12-31)

- **Animals:** sculpted in code (`scripts/animals/species.mjs`), skinned, with painted hides, layered fur, whiskers, and eyes with lids that blink and follow
  the train. They breathe, flick ears, graze, walk without sliding feet and cross both tracks. Never within about 600 m of a small station or 1.5 km of a big one.
- **Radio talk:** guard, station master, section control, track gang. Each run gets a different mix. Voices are AI-spoken Hindi with English text on screen.
- **Points:** the blades slide over in 3.5 s when a track is chosen with J, with the clunk of the point machine nearby.
- **Ride:** WAP-7 axle load 20.5 t on 1,092 mm wheels; coaches on 915 mm wheels, 2,560 mm bogie wheelbase. Ride index comes out at 1.4 to 1.7 (below 2.75 is the
  target for passenger coaches), peaks under 0.02 g. Spring stiffness and rail deflection are assumptions (no open figure was found).
- **Limits:** animals do not collide with trains; there are five species.
