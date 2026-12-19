# Parked vehicle models

The browser uses `parked.glb`. Its five original, unbranded body styles and three wheel designs were modeled for this project. The references are the supplied exterior walkthrough, especially the first view of the two empty bays and the walk between the white sedan and champagne SUV. The vehicle types, finishes and proportions are estimates. The registration numbers are fictional.

Each shell is built from continuous cross-sections, separate arches and fender lips, fitted glass, grilles, light housings and inset closures. The closer cars have modeled interiors, tire tread, alloy spokes, brushed trim and small hardware. Vertex colors carry separate material tints and ambient visibility baked against the mesh using Embree. No photographic vehicle textures, original license plates, or third-party vehicle geometry are embedded in this model.

## Runtime

- `../forecourt.ts` sets parking positions, paint choices and dimensions. Local +Y is up and +Z points out of the front bumper. The body origin is on the pavement.
- `../parking.ts` assigns surfaces, atlas UVs, axle centers and instance transforms. Near and far meshes share the same silhouettes and attachment points. Detail is chosen per parking position so moving the camera does not switch meshes in view.
- Names use `style_detail_surface`, e.g. `tourer_near_Paint` and `rims0_far_Rubber`. Geometry uses normalized 16-bit positions with the glTF KHR_mesh_quantization extension. Source node scale is 3, yielding approximately 0.09 mm per position step. Wheel masters use a 1 m radius before instance scaling.
- The material tags `coachwork`, `Detail_laminated` and `Detail_nickel` let the courtyard lighting pass select the reflected environment for the paint, glazing and metal. Tire embossing and plates are generated locally. Surface maps do not require external image hosts.

Previous vehicle models used for the native scene retain their original credits in [the venue art notes](../art/README.md#courtyard).
