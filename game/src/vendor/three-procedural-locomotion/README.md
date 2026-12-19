# Three Procedural Locomotion

The venue uses the gait clock and swing trajectory from [Pablo Mesquida's three-procedural-locomotion](https://github.com/PabloMesquida/three-procedural-locomotion/tree/3441e5992828c29202f50d1a1250cf4830b1df32/src/locomotion). The [MIT notice](../../../public/licenses/three-procedural-locomotion.txt) ships with the game.

The upstream package's public controller drives a mapped skeleton and moves its own root. Our visitors use articulated meshes and Navcat owns their positions. These two standalone modules let us drive the existing joint solver without a second movement controller or a second copy of Three.js.

To update, copy GaitController.ts and FootTarget.ts from the same revision. Keep the local type imports, the Side union and the subset of LocomotionConfig defaults in config.ts. No upstream runtime logic is changed. Run the venue movement tests after updating.
