# Walking and stopping in the HackFlows venue

## Start with the feet

In the [interactive lab](https://locomotion.pablopx.com/lab/?lang=en), choose **Walk**, select **In place**, set the speed to 1.2 m/s and trigger a 90° turn. In Chrome I saw the character slow down, put weight on one foot and reposition the other before completing the turn. The readout below the character shows which foot is planted. The venue now uses the same gait clock with its own body meshes.

[Pablo Mesquida’s three-procedural-locomotion](https://github.com/PabloMesquida/three-procedural-locomotion) is the closest match to the venue’s procedural Three.js characters. Its [gait controller](https://github.com/PabloMesquida/three-procedural-locomotion/blob/3441e5992828c29202f50d1a1250cf4830b1df32/src/locomotion/GaitController.ts#L19-L38) waits for both feet to be on the ground before entering idle. The [footstep planner](https://github.com/PabloMesquida/three-procedural-locomotion/blob/3441e5992828c29202f50d1a1250cf4830b1df32/src/locomotion/FootstepPlanner.ts#L166-L183) measures how far a planted foot is from its resting pose. The [turning guide](https://github.com/PabloMesquida/three-procedural-locomotion/blob/3441e5992828c29202f50d1a1250cf4830b1df32/docs/en/guide.md#L99-L105) describes braking into a turn, looking ahead and pivoting a planted foot on its toes.

Previously the visitor's feet returned to rest the moment a chat began. Now [stride.ts](../game/src/venue/stride.ts) keeps the support foot planted, lets the airborne foot land and waits for double support to settle. [actor.ts](../game/src/venue/actor.ts) converts those foot targets to the existing character's local coordinates.

The library uses a [mapped bone hierarchy](https://github.com/PabloMesquida/three-procedural-locomotion/blob/3441e5992828c29202f50d1a1250cf4830b1df32/docs/en/skeletons.md). Our character uses separate meshes and joint targets. The adapter uses two [vendored modules](../game/src/vendor/three-procedural-locomotion/README.md) to avoid introducing a second skeleton or root controller. The code is [MIT licensed](https://github.com/PabloMesquida/three-procedural-locomotion/blob/3441e5992828c29202f50d1a1250cf4830b1df32/LICENSE).

## Then address crowd movement

[Navcat’s crowd demo](https://navcat.dev/examples#example-crowd-simulation) lets you toggle turn anticipation, separation and obstacle avoidance individually. See the [demo source](https://github.com/isaac-mason/navcat/blob/a31b6777fb3a4bcca58665d2f063c3e21d15ccec/examples/src/example-crowd-simulation.ts#L67-L89), [crowd controller](https://github.com/isaac-mason/navcat/blob/a31b6777fb3a4bcca58665d2f063c3e21d15ccec/blocks/agents/crowd.ts#L384-L455) and [MIT license](https://github.com/isaac-mason/navcat/blob/a31b6777fb3a4bcca58665d2f063c3e21d15ccec/LICENSE). This addresses where people walk. The character rig still controls how they step.

The [movement tests](../game/tests/movement.spec.ts) cover braking, a 90° turn, passing a stopped visitor, and 50 seconds of movement by 12 visitors. Watch from the side for sliding shoes, snapping knees, torso spins and blocked traffic. [Navcat](../game/src/venue/navigation.ts) controls each visitor’s position. The gait adapter uses the measured distance and heading changes.
