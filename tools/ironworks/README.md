# Ironworks models

These scripts make the four model files that Ironworks loads from `public/models`. You only need them to change a model. The page itself is edited directly:

- `public/index.html`: floor plan, stations and behaviour
- `public/crew.js`: robot poses
- `public/nav.js`: finding a way round furniture and other robots
- `public/office.js`: furniture placement
- `public/city.js`: everything outside the building
- `public/render.js`: lighting and effects

## Making the models

```
python build.py            the robots, the office and the city
python build.py office     only one of them (robots, office, city)
python build.py --check    and check the robots afterwards
```

It makes again only the parts whose shape has changed, and leaves `public/models` alone if a part fails. The first run makes everything and takes much longer.

Needs Python 3 with `numpy`, `scipy` and `matplotlib` (for its free DejaVu letters), and Node with `npx` and `npm` (they fetch Sculta and meshoptimizer).

`robots.py`, `office.py`, `hq.py` and `city.py` hold the shapes, written with the helpers in `sk.py`. `pack.py` joins the parts into one file. `simplify.mjs` makes the meshes lighter while keeping their shape, and leaves out the models listed in `unused.txt`.

The movements are made separately, with `python build.py motion`. It needs `Xbot.glb` and `Soldier.glb` in `out/source`. These are the Mixamo sample characters from the three.js repository (`examples/models/gltf`). Their idle, walk, run and head movements are retargeted onto the robots. All reaching, typing and gripping is calculated in `crew.js`.

## Checking the robots

```
node check.mjs                    every scene
node check.mjs nap busy1          only these
node check.mjs strip nap 3 9      pictures of a movement, from two sides, to out/strip.jpg
node check.mjs --help             everything else
```

It plays made-up sessions in the real page, 30 steps a second, and looks at every robot after every step for:

- parts that sink into furniture, each other, or the same robot's own body
- hands that stop short of what they reach for, or would have to bend too far
- a head, arm, hip or foot that rests on nothing while the robot sits or lies
- elbows held up above the shoulder, shoes in the floor or off it
- joints that snap from one pose to another, and robots that get stuck or jump

Only new problems count as a failure. The ones already known are in `check/known.json`; `--known` lists them. The list is empty now; keep it that way.

Needs Google Chrome and Playwright (`npm i -g playwright`).
