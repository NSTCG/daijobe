# Abyssal Garden

**A dreamy underwater world you can swim through, right in your browser.**

Towering kelp forests, sunbeams pouring through a rippling surface, a sunken ship, manta rays gliding overhead.
And all of it is made by code: no images, no 3D models, no sound files. The whole world, the 2:18 nine-scene film and the playable story fit in **one 216 KB HTML file** (about 78 KB gzipped).

![Kelp forest with a stone whale tail and a manta ray](.github/screenshots/whale-fluke.jpg)

## Try it

1. Download [`index.html`](index.html).
2. Open it in **Chrome** or **Edge** on a desktop computer.
3. Wait a few seconds while the world is built, then press **Play the film** for *Nine Quiet Tides*, or **Dive in** to swim freely.

Nothing to install, and it works offline. It needs a browser with **WebGPU**. If you see *"This scene needs WebGPU"*, update your browser or switch to Chrome / Edge.

## Watch the film

**Play the film** plays *Nine Quiet Tides*: the 2:18 story from [`story/story.html`](story/story.html), nine scenes long, staged inside this world. The narration is the original subtitle track; the camera choreography, colour grades, chapter cards and the cyan spirit light are new. The cast is the garden's own, and it is real 3D: the manta rays, hammerhead sharks, orcas and the axolotl spirit are instanced from the same meshes that swim through the world, lit by the same sun, caustics, fog and story lights. The young characters — the small ray, Chuchudu the baby hammerhead and the orca calf — are the adult meshes at smaller scales, so they sit in the water beside their parents instead of on a flat layer over it.

| Scene | What it is |
|---|---|
| I | The Sheltered Lagoon |
| II | The Coral Reef & Friends |
| III | Kelp Forest & Meeting Chuchudu |
| IV | The Dark Trench Ambush |
| V | Empty Abyss & Bioluminescent Axolotl |
| VI | The Water-Mirror of Truth |
| VII | Nine Quiet Tides (Acceptance) |
| VIII | The Golden Dream (Daijoubu yo) |
| IX | The Orca Reckoning & Open Sea |

| | Film controls |
|---|---|
| `Space` | Pause / play |
| `←` `→` | Previous / next scene |
| Timeline | Click or drag to jump |
| `M` | Sound on / off |
| `Esc` or `✕` | Leave the film (menu) |

At the end, **Watch again** replays it and **Swim freely** drops you into the world at the final shot.

## Play the story

**Play the story** turns *Nine Quiet Tides* into a third- or first-person adventure in the same world. You begin as the young ray in the sheltered lagoon, explore the sunlit water, meet Chuchudu the baby hammerhead, follow him into the dark, wake in the abyss with the axolotl spirit, and later play as Chuchudu himself to lead the orcas to the hammerhead nest. The last task is to roam the open sea together and gather the nine quiet tides.

There are eight task beats: three lagoon rings, meeting and playing with Chuchudu, following him, four abyss gates, staying beside him until “Daijoubu yo”, finding the orcas, leading the pod to the nest, and the final nine tides. Everything is played with the garden's own 3D cast — the ray, hammerhead, orca and axolotl meshes are instanced from the same geometry that swims through the free-swim world. Chuchudu and the orca calf are the adult meshes at child scales, not separate models.

| | Story controls |
|---|---|
| Swim | `W` `A` `S` `D` |
| Look | Mouse (click the scene to capture it) |
| Down / up | `Q` / `E` |
| Faster | Hold `Shift` |
| Interact / play | `F`, `Space`, or left click |
| Camera | `V` switches third / first person |
| Switch character | `C` in the final act |
| Pause / menu | `Esc` |

On a phone or tablet, a joystick appears bottom-left, up/down and interact buttons bottom-right, and dragging the scene looks around. The **VR** button enters WebXR: swim with the trigger, look with your head, and gather the tides by swimming close (no menus are shown inside the headset). Story mode uses the same procedural soundscape as the film, plus mood-based music and cues for pickups, Chuchudu's call, the ambush, the spirit, “Daijoubu yo”, the orca charge and the final release.

The story is not saved between visits: **Restart** in the pause screen starts again from the lagoon. **Swim freely** returns to the free camera when the story ends.

The standalone Three.js cutscene this is based on is kept in [`story/story.html`](story/story.html); `index.html` restages its narration and shot list inside the WebGPU world.

## What's down there

- **Kelp forests** that sway in the current and sparkle with tiny gold and green specks
- **Light rays** streaming down from a wavy surface, with shimmering caustics on the sea floor
- **A sunken wooden ship**, a **giant stone whale tail**, rock arches, canyons and floating boulders
- **Manta rays**, schools of fish, rising bubbles and drifting particles
- **A purple grotto** with glowing magenta ground cover, coral and barrel sponges
- **A soundscape** made up as you listen: a deep rumble, distant whale calls, soft chimes and bubbles

| | |
|---|---|
| ![Shipwreck](.github/screenshots/shipwreck.jpg) | ![Looking up through the kelp](.github/screenshots/kelp-forest.jpg) |
| ![Barrel sponges](.github/screenshots/sponge-garden.jpg) | ![Light rays over the kelp basin](.github/screenshots/light-rays.jpg) |

![The purple grotto](.github/screenshots/purple-grotto.jpg)

## Controls

| | Keyboard & mouse |
|---|---|
| Look around | Move the mouse |
| Swim | `W` `A` `S` `D` |
| Up / down | `E` / `Q` |
| Swim faster | Hold `Shift` |
| Jump to a viewpoint | `1` to `6` (the spots in the screenshots) |
| Menu | `Esc` releases the mouse and opens the menu with the list of controls; **Resume** takes you back |
| Sound on / off | `M` (sound starts when you dive in) |
| Performance stats | `H` |
| Detail level | **Low**, **Medium** or **High** in the menu (reloads the page) |

The seabed, cliffs and arches are solid: you glide along the rock instead of swimming into it, and you still fit through every tunnel and arch. Kelp, plants, corals, sponges, loose rocks, the floating boulders, the ship and the whale tail you can swim through.

**On a touchscreen:** hold one finger down to swim forward and slide it to steer. Put a second finger down to go faster. The `≡` button in the corner opens the menu. Phones always show the scene in landscape and start on Low or Medium detail. (Touch support is experimental.)

## Detail levels

The **Low**, **Medium** and **High** buttons in the menu pick the detail level; the current one is lit. Each level is the same world, built with less in it:

| Level | What it is | Picked on a first visit for |
|---|---|---|
| **High** | The full scene | Computers |
| **Medium** | Half of the leaves, sparkles and pebbles; small rocks, sponges and corals cast no shadows | Phones with 8 GB of memory |
| **Low** | A quarter of the leaves, no anti-aliasing, coarser rocks and corals, simpler lighting, 480p to start with | Other phones, and computers with 4 GB of memory or less |

If loading crashes the tab, or the graphics driver gives up, the page starts again one level lower. Your browser remembers the level, and the resolution and draw distance the scene settled on, for the next visit.

## How it works

- The seabed is sculpted on your graphics card every time the page opens, then decorated with about two million kelp leaves and plants, tens of thousands of rocks, and thousands of sponges, corals and fish.
- Everything is drawn with **WebGPU** directly. No game engine or 3D library is used.
- The ship, whale tail, mantas, fish and corals are built from simple mathematical shapes.
- The film is a timeline of nine scenes in `story.js`. Each scene holds two camera moves built from the same preset viewpoints and fly-through path the world is dressed around, plus a colour grade, a point light and a narration cue, so the whole 2:18 plays without loading anything else.
- The film's cast is `cast.js`: one pipeline, a handful of draws, reusing the world's own manta, hammerhead, orca and axolotl vertex ranges as instanced actors. Each shot bakes its actors into world space around the camera's view axis, so the camera flies past them and they gain real depth and occlusion. Children are the same meshes with a smaller instance scale.
- `adventure.js` reuses that cast for the playable story: it stages the same animals as quest characters and markers, drives a first/third-person swim camera with rock collision, and runs the eight tasks, two cutscenes and the ending. The mood pads and cues are synthesized on the fly with the Web Audio API, so there are still no audio files.
- The sound is synthesized live with the Web Audio API.
- It's built to run smoothly: about 180 fps at 2560×1440 on an RTX 5070 Ti. On slower hardware it aims for 60 fps by lowering first the resolution and then how far away plants and rocks are drawn, in small steps. The scene is already running, blurred, behind the start menu, so most of that tuning is done before you dive in. A low-end phone (Samsung Galaxy A16) reaches about 20 fps at 670×372 on Low.

## Make it your own

The readable source code is in the [`source`](source) folder. To change something and rebuild `index.html` you need [Node.js](https://nodejs.org) 18 or newer:

```bash
cd source
npm install
npm run build
```

This writes a new `index.html` next to this README. `npm run build:readable` writes an unminified version instead, which is easier to debug in the browser's developer tools.

`npm run build:dev` writes a separate `dev.html` with two extra tools that are not part of `index.html`: `F` flies the camera along a one-minute path through the whole world, and `B` runs that flight as a benchmark and reports frame and GPU times.

| File | What's inside |
|---|---|
| [`source/src/world.js`](source/src/world.js) | The world layout: rock walls, arches, tunnels, kelp forests, sponge gardens, fish schools, mantas, the ship and the whale tail. **A good place to start.** |
| [`source/src/shaders.js`](source/src/shaders.js) | The look: water and fog colors, lighting, kelp, rocks, the water surface and light rays (WGSL shader code) |
| [`source/src/main.js`](source/src/main.js) | The renderer, the camera, the controls, the six viewpoints and the camera path the world is laid out around |
| [`source/src/story.js`](source/src/story.js) | *Nine Quiet Tides*: the nine-scene timeline, camera moves, subtitles, colour grades, spirit light and transport UI |
| [`source/src/cast.js`](source/src/cast.js) | The 3D cast shared by the film and the game: the world's manta, hammerhead, orca and axolotl meshes as instanced actors, plus the game's quest rings and motes |
| [`source/src/adventure.js`](source/src/adventure.js) | Play the story: the task state machine, player movement, chase camera, quest markers, cutscenes, HUD and emotion-driven music |
| [`source/src/audio.js`](source/src/audio.js) | The soundscape |
| [`source/src/quality.js`](source/src/quality.js) | The detail levels: which one a device starts on, and what is remembered between visits |
| [`source/src/math.js`](source/src/math.js) | Noise, random numbers and mesh-building helpers |
| [`source/src/dev.js`](source/src/dev.js) | Development tools (fly-through and benchmark), only in `dev.html` |
| [`source/template.html`](source/template.html) | The page around the scene: loading bar, start menu, links and their styles |

Some easy first tweaks:

- **Water color:** `WCOL` (blue-green water) and `PCOL` (purple grotto) near the top of the shared scene code in `shaders.js`
- **Sunlight color:** `SUNC` right next to them
- **Brightness and light rays:** `EXPO` and `RAYS` in `main.js`
- **Swimming speed:** search for `26 : 7` in `main.js` (fast speed : normal speed)

## License

[MIT](LICENSE): free to use, change and share, including in your own projects.
