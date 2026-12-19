# Courtyard source geometry and lighting

The checked-in GLB, baked contact maps and lighting volume are ready to play. Rebuild them after changing the shape, placement or materials of parked vehicles or permanent architecture. Keep the doors, moving visitors and player rig out of the bakes.

Run from the `game` directory. Use the project’s Node dependencies and local Chrome for the scene collector. The offline build was made with Python 3.12, NumPy 2.5.5, SciPy 1.18.1, Pillow 13.0 and embreex 4.4.0.post1. The Python packages are only needed during authoring.

```sh
python3 tools/vehicles/build.py
node tools/lighting/collect.mjs /tmp/hackflows-courtyard.json
python3 tools/lighting/bake.py /tmp/hackflows-courtyard.json
npm run build
```

The first command builds the five body styles and three sets of wheels. It also computes near-field visibility for the panel seams, rim spokes and wheel wells. Pass a sample count to change the quality. The default is 72 rays per vertex. Vehicle positions and colours are set in [forecourt.ts](../src/venue/forecourt.ts).

The collector reads the actual meshes and instance transforms from the browser in metres, relative to the central pier. The temporary JSON contains geometry and colour factors only. Use any writable scratch path for that intermediate file.

The last Python command traces light against those triangles. `court-contact.png` stores ground visibility across 64 × 32 metres. `wall-contact.png` stores elevations of the main façade, stair tower and service wing. If these move, update their projection in both the bake and [courtyardLight.ts](../src/venue/courtyardLight.ts).

The probe grid covers 120 × 24 × 72 cells, each 40 cm wide. Each cell samples 192 incident directions, two diffuse reflections and visibility toward four solar directions. The six RGBA fields in `courtyard.bin` store the sky response, a first angular moment and the four reflected-light fields in the order expected by the shader. The file is gzip-compressed and decoded into one trilinear 3D texture at startup. The browser computes direct shadows, glass reflections and paint highlights while the player moves.
