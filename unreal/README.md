# LocalMind at HackFlows S1, Qingdao

## Play on this Mac

Double-click **Play.command** in this directory or run `./start.sh --unreal` at the repository root. The launcher builds the editor target and the browser demo, starts or reuses the local services, then opens Unreal in game mode. Close the game to end the launcher's own services. Keep the window open while using the laptop demo.

The native target was built with Unreal Engine 5.9, Xcode 27.3 and Apple's Metal Toolchain on Apple silicon. Set `UE_ROOT` if the editor lives somewhere other than `/Users/Shared/Epic Games/UE_5.9`. On another Mac, install Xcode and the matching Metal Toolchain, run the [project setup](../README.md), and install Node.js 22.12+ with npm. The editor's first shader compilation can take several minutes.

For the [browser version](../game/README.md) use `./start.sh --game`. The browser renders a separate Three.js scene on the same machine. It shares the desk layout, deck, artwork, cast dialogue and local model service. It does not stream the Unreal viewport.

## Native controls

| Key | Action |
| --- | --- |
| Space | Play the 20.5 second intro from the menu, or skip it while playing |
| V | Enter Living venue with the animated cast |
| Enter / O | Start in the aisle or outside the building |
| WASD / mouse | Walk and look around. Arrow keys move forward, back and turn |
| H | Hide or restore the interface |
| Backspace / Home | Return to the menu |
| B | View the teams from the menu, or cycle the five stage slides during a walk |
| Q | Cycle Native, Balanced and Low graphics. Resolution scales are 100%, 78% and 60% per axis |
| L / M | Switch English and Mandarin, or mute and restore sound |
| P | Show or hide the optional cast. The default is an empty venue |
| T | Talk to the person in view. Enter submits a question. Esc leaves the conversation |
| E | Open the local research workspace in a browser |

Choose **Living venue** or press **V** from the menu. Twelve visitors follow two routes through the aisles, pause to talk and resume walking after **Esc**. Four LocalMind teammates gesture at the table. **P** still switches between the populated and empty hall.

The actors share the browser game’s [Blender rig](../game/art/HackFlows.blend), [NPC profiles](../game/src/venue/visitors.json) and [voice setup](../game/README.md#venue-voices). Spark X2.6-4B handles open conversation locally. The server can send a reply to ElevenLabs for streaming speech. This uses credits. The native player accepts only a server-issued audio token, decodes the MP3 as it arrives and drives facial motion from the audio level. A new question or **Esc** cancels pending speech.

[HallWalk.cpp](Source/HackFlows/HallWalk.cpp) defines the aisle routes in centimetres. [VisitorPerformance.cpp](Source/HackFlows/VisitorPerformance.cpp) samples the 17 imported sequences, uses travel distance for the walk cycle and attaches each existing head to its animated joint. [VisitorVoice.cpp](Source/HackFlows/VisitorVoice.cpp) manages speech playback. Reimport the [exported rig](../game/src/venue/people/attendee.glb) to update the assets under `/Game/Movement/Performance` after action edits. Keep the existing skeleton and action names.

## Editing and rendering

Open `HackFlows.uproject` to edit `/Game/HackFlows/Qingdao`. The level and native assets are saved in Content. No intermediate export or external DCC application is needed to play. The [Unreal MCP](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor) and editor scripting plugins are enabled for authoring. The MCP server runs inside the editor. In this project it was used to author the static meshes, physical materials, lighting, cast layers and camera actors, then inspect the running viewport. Keep the connection local.

- World units are centimetres. The stage is along +X. The web layout maps (x, y, z) in metres to (-100z, 100x, 100y). The primary study camera uses a 54.43 degree horizontal angle, approximately 35 mm on a 36 mm sensor.
- The gray stone and desk materials sample occlusion maps baked offline with Embree from the stationary triangles in the empty room. The high-resolution LocalMind map covers a 2 × 4 m area. Moving permanent furniture or props requires revisiting the maps. The on-screen sun, soft shadows, Lumen diffuse lighting, reflections, volumetric air and exposure run in Unreal. Baked contact visibility can remain when effects are reduced.
- The west glazing and distant panorama are a lighting study. The recorded room has an enclosed wall. Use Conference lighting in the web version to see that configuration. The city is a distant image with parallax from the modeled foreground frames. Repeated seating, approximated reflective glass and simplified side rooms remain visible.
- In a development build, add `-game -VenueStudy -ResX=1920 -ResY=1080 -ForceRes -windowed` to the editor launch with the project path to write the 15 fixed views to `Saved/Study`. The last frame disables post-processing. Use `-VenueFilm` instead to capture the empty tour at 24 frames per second into `Saved/Film`. These capture modes exit after the last frame. The film's audio and subtitle tracks are separate from its PNG sequence.

- `-ApproachStudy` captures 18 frames of the parking lot, stair tower, lane and working doors in `Saved/Approach`, ending with post-processing disabled. `-ArrivalFilm` replaces the first 53 frames of the intro with a longer eight-shot exterior sequence in `Saved/ArrivalFilm`. Both use the normal gameplay camera and the same hinge positions.
- The native exterior uses assets under `/Game/HackFlows/Courtyard`. Lighting channel 1 isolates the warm outdoor beam and sky contribution from the west-facing interior lighting. The entry and drive reflection cubes were captured in the level with Metal. Doors swing from their actual jambs by proximity. The separately playable browser version has the newer parametric car models, wearer, rear control booths and full-resolution HDR presentation.

## Asset credits

The room is reconstructed from the three supplied interior walkthroughs and seven stills. A fourth video supplied the exterior, including the service bridge and exterior stairs. Building dimensions and traffic placement are estimates. The five display textures come from opening deck pages 2, 26 and 47–49. The roster keeps both occurrences of 111. The full deck and raw recordings are excluded from the project. The [venue artwork notes](../game/src/venue/art/README.md) include the prompts for the distant vista and desk packaging. [Venue rendering notes](../game/README.md#reference-material-and-rendering) credit the Poly Haven CC0 scans. The audio comes from [the existing venue recordings](../game/README.md#venue-voices).

The cast uses the project's [fictional portrait atlas and adapted MediaPipe face geometry](../game/src/venue/people/README.md) under the included [Apache license for the geometry](../game/src/venue/people/LICENSE.txt). The native team uses the following additional assets, fitted, reposed and converted into Unreal meshes and material instances.

- MakeHuman Team, [human base mesh and default rig weights](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The hands were posed and subdivided for the seated cast. The [MakeHuman system pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) supplies the hair and casual jackets under CC0.
- MRT, [Fisherman Sweater](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html), CC0.
- Mindfront (Sweden), [Knitted Sweater 01 and 02](https://static.makehumancommunity.org/assets/assetpacks/shirts02.html), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The meshes were posed and subdivided, textures resized and hues adjusted.
- Elvaerwyn, [Hooded Sweat Jacket 1 and Men's Shirt Untucked BD1](https://static.makehumancommunity.org/assets/assetpacks/shirts02.html), CC BY as distributed by the pack. Jacket fitted to the seated posture, mesh refined, textures resized, and material tint changed.
