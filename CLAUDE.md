# Working on this project

`server.js` tails Claude Code transcripts and streams events to the pages in `public/`. No dependencies and no build step for the pages: edit them directly, then reload. Ironworks is the default page; Grimm (`grimm.html`) and the Kitchen (`kitchen.html`) are separate worlds. They share the Tools tab (`extras.js`) and the chat-size advice (`chat-size.js`, also used by the Station), so check all of them after changing those.

## Ironworks: where things are

| To change | Edit |
| --- | --- |
| Where furniture stands, stations, behaviour, events | `public/index.html` (furniture: `put('area', 'model', x, y, z, yaw, scale, { material: other })`) |
| Robot poses and hands | `public/crew.js` |
| Walking routes, follow camera's view test | `public/nav.js` |
| Materials, simple solids | `public/office.js` |
| Everything outside the building | `public/city.js` |
| Lighting and effects | `public/render.js` |
| Tools tab (all three worlds) | `public/extras.js` |
| Shape of a model | `tools/ironworks/*.py`, then `python tools/ironworks/build.py` |

Never edit `public/models/iw-*.glb` or anything in `tools/ironworks/out` by hand: `build.py` makes them.

## After every change to Ironworks

```
node tools/ironworks/check.mjs                 about 50 s: every scene. Fails only on problems that are new
node tools/ironworks/check.mjs nap mug         about 20 s: only these scenes, while still working on something
node tools/ironworks/check.mjs strip nap 3 9   pictures of a movement from two sides; look at them, don't trust one still
```

- It runs `public/` on its own free port with its own server, so the user's server on 4747 can stay up. Never stop that one.
- Poses it has already found free of contact are skipped, unless the pose, the furniture nearby or another robot nearby has changed. `--fresh` ignores that memory.
- `tools/ironworks/check/known.json` lists problems accepted for now. After fixing one, run `--accept` so it can't come back unnoticed. Never use `--accept` to get rid of a new problem.
- What it can't judge is style: whether a pose looks natural or a room looks good. Look at a strip for that.

## Vesper Station

`station-feed.js` follows every Claude and Codex session and serves `/events/station`. In `public/`: `station-state.js` (rules, no drawing), `station-map.js` (rooms and routes), `station-sprites.js` (robots and their actions), `station-props.js` (furniture, reactor, ships), `station-deck.js` (floors and walls), `station-art.js` (puts the sprites, labels and light on the canvas), `station-light.js` (lighting, tuning constants at the top), `station-private.js` (Hide names), `station.js` (page), `station-demo.js` (`?demo=busy&seed=42`).

```
node --test tools/launcher.test.mjs
node --test tools/station/feed.test.mjs   private server and made-up transcripts
node tools/station/test.mjs               rules and walking
node tools/station/check.mjs              about 45 s, real browser. Run it alone: it measures frame time
```

- Screenshots for the README: demo only, never live sessions.
- The art is drawn in code: 2 pixels per map unit, 12 frames a second, six-tone colour ramps. Every sprite is cached per look and frame. Check a changed pose as a strip of all its frames.
- `station-private.js` is an allow-list. A new field on a session, agent or process stays hidden until it is added there, and the page then misses it while names are hidden.
- A full path never goes to the page. It gets an opaque id, and `station.file(id)` checks it again before opening.

## Things that have cost time before

- Robots face +z. Models are made facing -z, so furniture and models are turned by PI to match. Units are metres.
- Hands are placed by calculation in `crew.js` (`Rig.hand`), not by animation clips. Only idle, walk, run and head movements are clips.
- `Rig.commit(key, ...)` fades between poses when `key` changes. A pose that switches part-way should change the key under the same condition. `Rig.leaps()` is the safety net: a sudden jump under the same key gets a short fade too (not the hammer blow, nor legs while walking). A fade takes the shortest way between two poses, so lift a hand or elbow over an edge first.
- Shape the furniture to the pose or the pose to the furniture, then check the way in and out too: the head pillows on the sofa fitted while asleep but were hit on the way down.
- Fixing one joint moves everything after it. Check the whole scene, not only the joint.
- To run a second copy of the server: `PORT=4790 node server.js zzz-none --no-open --no-live-usage`. Without `PORT` it takes 4747.
- Git may say it will replace CRLF by LF in `index.html`. That is harmless.
