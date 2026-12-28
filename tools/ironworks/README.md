# Ironworks models

These scripts make the four model files that Ironworks loads from `public/models`. You only need them to change a model. The page itself is edited directly:

- `public/index.html`: floor plan, stations and behaviour
- `public/crew.js`: robot poses
- `public/nav.js`: finding a way round furniture and other robots
- `public/office.js`: furniture placement
- `public/city.js`: everything outside the building
- `public/render.js`: lighting and effects

Needs Python 3 with `numpy`, `scipy` and `matplotlib` (for its free DejaVu letters), and Node for `npx` (it fetches Sculta). `simplify.mjs` also needs `npm install meshoptimizer` in this folder. Run from this folder; on Windows keep the `-X utf8`.

```
python -X utf8 robots.py
python -X utf8 pack.py robots out/full-robots.glb
node simplify.mjs out/full-robots.glb ../../public/models/iw-robots.glb robots

python -X utf8 office.py
python -X utf8 hq.py
python -X utf8 pack.py props out/full-office.glb o_desks o_gear o_seats o_tables o_kitchen o_plants o_racks o_stations o_lab o_building o_outside o_shapes h_archive h_lobby h_work h_terrace h_signs h_details h_pillows
node simplify.mjs out/full-office.glb ../../public/models/iw-office.glb props "$(cat unused.txt)"

python -X utf8 city.py vehicles green street roof water bridge far blocks ground
python -X utf8 pack.py props out/full-city.glb v_vehicles v_green v_street v_roof v_water v_bridge v_far v_blocks v_ground
node simplify.mjs out/full-city.glb ../../public/models/iw-city.glb city

python -X utf8 motion.py Xbot.glb Soldier.glb ../../public/models/iw-motion.glb
```

`simplify.mjs` makes the meshes lighter while keeping their shape, and leaves out the models listed in `unused.txt`.

`Xbot.glb` and `Soldier.glb` are the Mixamo sample characters from the three.js repository (`examples/models/gltf`). Their idle, walk, run and head movements are retargeted onto the robots. All reaching, typing and gripping is calculated in `crew.js`.
