# ResearchVault | Protocol Zero

A first-person presentation of a single fictional manuscript. The game runs in a local browser and uses the same privacy and citation workspaces as the professional interfaces. The game has no file uploads, publication endpoint or persistent mission history.

## Run the game

Use the [project setup](../README.md) and install Node.js with npm (22.12+ or a current LTS). Use a desktop browser with WebGL 2 and hardware acceleration. From the repository root run `./start.sh --game` on macOS or `.\start.cmd --game` in Windows PowerShell. Keep the terminal open. The first run downloads the locked npm packages. Later builds can run offline.

The launcher builds the TypeScript app, reuses compatible running services and starts any missing ones. The launcher opens [the venue](http://127.0.0.1:8767/venue.html). The [Protocol Zero title screen](http://127.0.0.1:8767/) remains available directly. The [privacy workspace](http://127.0.0.1:8765/), [citation workspace](http://127.0.0.1:8766/) and [scientific workspace](http://127.0.0.1:8768/) remain available. Spark runs on loopback port 18088. Use `--game --check` to build and exercise the two local model operations without calling a cloud editor.

## Native Unreal venue

On this Apple silicon Mac, double-click `unreal/Play.command` or run `./start.sh --unreal` at the repository root. The native app opens on the empty LocalMind hall. Press **V** for Living venue, then **T** to talk to someone nearby. See the [Unreal controls, requirements and asset credits](../unreal/README.md). The browser walkthrough remains available with `--game`.

## Meet LocalMind

Open [the HackFlows entrance](http://127.0.0.1:8767/venue.html) or select **Meet LocalMind** on the Protocol Zero title screen. Explore the Qingdao Industrial Internet Convention and Exhibition Center. The opening follows the filmed route from the street, through registration and into the auditorium. The people are anonymous 3D stand-ins. The camera moves into the laptop and opens the [research workspace](http://127.0.0.1:8767/?from=venue) in the same tab. **Skip to demo** takes the shorter laptop transition. The opening works without Spark or a network connection once built.

- **On stage** choose the language, press **F** for full screen, choose **Play intro** and press **H** to hide the controls. Captions remain visible. The 20.5-second sequence opens the research workspace. Pause and scrub to the final frame to hold it during rehearsal.
- **For an empty hall** choose **Walk in**. You start at the hall entrance. Walk with WASD or the arrow keys, drag to look, or double-click for mouse look. Touchscreens have a thumbstick. Find the navy LocalMind sign on the right side of the center aisle. Press **E** or tap **Sit down**. **Play route** restarts the guided sequence.
- **For a clean first-person view** [start outside at dusk](http://127.0.0.1:8767/venue.html?start=outside&light=afterlight&hud=off) or [start in the hall](http://127.0.0.1:8767/venue.html?start=hall&light=afterlight&hud=off). Press **H** to restore controls. Double-click to capture the mouse and look freely. Walking uses a fixed wide field of view and a 1.59 m mount. Look down for the animated shoes and the shadow of the wearer. The reduced-motion preference removes acceleration, side-to-side sway, tilt lag and roll.
- **For the full approach** choose **Walk in** and then **Start outside**. Enter through the right doors, follow the white light strips and turn right at the sunset banner. Turn left at the end of the signature wall. **Hall entrance** takes you back to the auditorium doorway.
- **For lighting** the venue starts in **Auto** at 17:00. A day takes ten minutes of active play. Sunset arrives after 25 seconds, followed by twilight, moonlight and dawn. The toolbar clock, interface colors, shadows and reflections follow the same cycle. Pausing the intro or hiding the tab freezes the clock. Press **L** or tap the lighting control to cycle through Golden hour, Conference, Afterlight and Auto. Conference shows the enclosed hall from the supplied footage. The mode persists on this device. Reloading starts a fresh day.
- **For team names** press **B** or choose **Teams** to search the 79 entries on the three event slides. Select a match to project its slide onto the stage. The two 111 entries are intentional. See the [art credits](src/venue/art/README.md).
- **For graphics** press **Q** or select the sliders icon to cycle between High, Native and Low. The message shows the render dimensions. High supports 3840 × 2160 at actual display density on desktop with a 4096 × 2160 pixel budget. On touch-first devices with a coarse primary pointer it uses 2.55 million pixels. Native uses the device resolution up to texture, viewport and renderbuffer limits. Moving the window between screens updates the drawing buffer. Low caps the render at one million pixels and skips the mirror and post-processing passes.
- **To rehearse** press **Space** to pause and drag the timeline to a shot. Press **G** to compare bounced light at the same camera angle. **M** mutes audio, **R** plays from the beginning and **Esc** returns to the entrance.

For a lightweight local preview, run `npm ci` once in `game/`, then `npm run build`. From the project root run `.venv/bin/python -m researchvault.game` and use the entrance link above. On Windows use `.venv\Scripts\python.exe`. Rebuild and reload after changing art, voices or scene files.

### Laptop workspace

The browser and Unreal venues share the same laptop URL. The interface adapts [MIya131’s research platform](https://github.com/peter023rs/hackflow-qingdao/tree/d19910f909298c3bd017ec5ec3057c60683796da/ai-research-platform) to the local ResearchVault services. Search the two PDFs by English phrase, author or number, or select **Paper processing** or **Citation analysis**. Both services use the same fictional case. Switching tools preserves progress and cancels any unused cloud approval. **Return to venue** clears the review and opens the browser aisle.

Choose [Scientific analysis](http://127.0.0.1:8767/?from=venue&tool=science) on the laptop to compare three fictional hardness measurements with predictions. **Analyze with Spark** checks the reported 0.15 HV against the calculated 2.00 HV. Only a live result can be confirmed. **View recorded example** works without Spark. This example is independent of the manuscript and the two game missions. **Open CSV / XLSX workspace** opens the [full workbench](../SCIENTIFIC_DEMO.md) in a separate tab when launched with `--game` or `--unreal`.

### Illustrated walkthroughs

Choose **How it works** on the laptop or **Systems → Sketch guide** in Protocol Zero. The [standalone guide](http://127.0.0.1:8767/guide.html) also works without WebGL. Switch between the three diagrams and read them in English or Chinese. Closing the guide preserves the current review.

- [Privacy](http://127.0.0.1:8767/guide.html?topic=privacy) follows a fictional name through masking, optional cloud editing, validation and restoration.
- [Citations](http://127.0.0.1:8767/guide.html?topic=citations) compares the draft’s 30% with the original paper’s 13%.
- [Scientific analysis](http://127.0.0.1:8767/guide.html?topic=science) computes mean absolute error from three rows and checks the reported value.

The [diagrams](src/sketch/) use hand-drawn SVGs and [Kalam Bold](src/sketch/Kalam-OFL.txt). All six steps appear together. Viewing them requires no audio or external service.

### AStudio practice judge

Choose **AStudio judge** on the menu, press **J** while exploring, or click the blue booth on the left as you enter the hall. The [direct link](http://127.0.0.1:8767/venue.html?judge=1) also works from the Unreal menu via **J**. **Esc** closes the booth and clears the conversation.

Lan is a fictional judge for pitch practice. Local Spark X2.6-4B answers in English or Chinese. Links under each response show the retrieved sections or filing pages. Lan has no access to official scores. Check time-sensitive answers against the linked sources.

The judge combines [AStudio topics](../research-notes/astudio.md) and [company research](../research-notes/iflytek.md) with the official AStudio guides, policies and selected iFlytek filings. This public index is separate from user libraries. Chinese search uses BGE, English summaries use MiniLM, and local Spark translates English searches to find additional Chinese passages. If the index is absent the judge can still search the bilingual notes by keyword. If Spark is unavailable the booth can display a matching note.

To rebuild from the repository root, install both [semantic and Chinese search models](../README.md) with `./setup.sh --semantic --rag` or the Windows equivalent, then run `.venv/bin/python -m researchvault.judge_index` (Windows `.venv\Scripts\python.exe -m researchvault.judge_index`). This downloads only the listed public sources and replaces `rag_store/astudio-judge.sqlite3` after a successful build. The database stays local and is ignored by Git. Review the bilingual topics and update the [filing list](../researchvault/judge_index.py) for new reports. Chat itself needs no web access.

In **Citation challenge**, choose **Try the public paper audit** for the [real-paper challenge](../JUDGE_DEMO.md). The game launcher starts the public review server on 8769. For a standalone game preview, also run `./start.sh --judge` or `.\start.cmd --judge`.

For the fictional example, run the local ResearchVault search and compare the quote against the fictional Vega PDF. To repeat the task in AStudio, [configure the citation Skill and MCP server](../README.md#use-researchvault-in-astudio) with the default example library. Copy the prompt, open the desktop app, select `@researchvault-citations` and paste it. On macOS, **Open AStudio** launches the installed application. The game never submits the prompt or chat history to AStudio.

### Living venue

[Enter Living venue](http://127.0.0.1:8767/venue.html?from=game) or choose **Living venue** at the entrance. Twelve visitors walk the aisles. Click a name, tap a visitor or press **T** to start talking. Type in English or Chinese and press Enter. Try asking “What are you building?”, “What was the hardest part?” and then a question on a different subject. **Keep walking** or **Esc** lets the visitor move on. Meet them again during the same visit to continue the conversation.

At the LocalMind table, press **E** or choose **Join LocalMind**. Select one of the four teammates or click their character, then ask a question. Personal questions pause the seven-turn discussion. Choose **Resume discussion** to continue it, or **Walk around** to get up. **End chat & start demo** opens the research workspace. The source link opens the fictional paper.

One local Spark X2.6-4B process serves all 16 speakers. Each visitor and teammate has a distinct profile. The player can ask about any subject. Project questions draw on the speaker’s own background. The visitors’ projects are fictional extensions of their interests, separate from the team names in the event program. Only LocalMind receives the manuscript excerpt. Each speaker keeps up to eight recent messages during a visit. The team shares its scripted lines, and private follow-ups stay with the person you asked. Returning to the main menu clears chat history.

Edit [visitors.json](src/venue/visitors.json) and [teams.json](src/venue/teams.json) for project details, style, occasional expressions and local voice profiles. [venue.py](../researchvault/venue.py) builds the prompts and checks simple arithmetic. **Scripted fallback** means a model answer was unavailable. As with other language models, answers can contain errors.

In Protocol Zero, choose **Quit** in the toolbar or **Quit game** in Settings or Presenter controls. **Return to venue** clears this mission and puts you back in the aisle beside LocalMind. **Keep playing** or **Esc** cancels the exit.

### Visitor movement

[Navcat](https://github.com/isaac-mason/navcat) builds the hall's navigation mesh from the floor and obstacle rectangles in [layout.ts](src/venue/layout.ts). It handles route planning and local avoidance. [visitors.ts](src/venue/visitors.ts) chooses destinations and manages stops for conversations. The player participates in avoidance while walking through the hall.

The [Blender source](art/HackFlows.blend) has a 43-bone armature, a weighted character, packed textures and 17 actions. The [export notes](src/venue/people/README.md) describe how to change them. [attendee.ts](src/venue/attendee.ts) shares the exported geometry and clips across the cast. [performance.ts](src/venue/performance.ts) blends walking, turns, gestures, listening and seated performances. [stride.ts](src/venue/stride.ts) uses the [vendored gait controller](src/vendor/three-procedural-locomotion/README.md) for ground contacts. [footPlant.ts](src/venue/footPlant.ts) fits the leg bones to those targets during stops and pivots. Scrubbing the guided intro uses absolute times.

Run `npm test -- animation.spec.ts movement.spec.ts living.spec.ts npc-speech.spec.ts` in `game/` after changing the layout, rig or speech code.

### Reference material and rendering

The three interior walkthroughs and seven reference thumbnails show an enclosed auditorium lit by continuous LED strips. The shell, sloping wall lights, columns, folding desks, front armchairs and stage were modeled from those views. The automatic lighting cycle adds fictional glazing and a skyline for directional light. The team confirmed the side of the aisle. Room dimensions, row spacing, the exact seat and the street beyond the entrance are estimates. The stage uses the supplied opening deck. Desk screens, signatures and noticeboard contents are illustrative.

The additional 39-second exterior recording establishes two vacant bays directly opposite the entrance, the service lane, pedestrian bridge, stair tower and residential backdrop. The scale is inferred. The weather is an interpretation. [Courtyard asset notes](src/venue/art/README.md#courtyard) and [vehicle notes](src/venue/vehicles/README.md) document the sources.

[bodyCamera.ts](src/venue/bodyCamera.ts) integrates motion independently of the display frame rate. [forecourt.ts](src/venue/forecourt.ts) supplies the parking positions, walking boundaries and pavement levels. [layout.ts](src/venue/layout.ts) contains the floor plan and collision boundaries. [entrance.ts](src/venue/entrance.ts) and [architecture.ts](src/venue/architecture.ts) build the two ends of the route. After a layout change, check the shots in [scene.ts](src/venue/scene.ts) and run `npm test -- route.spec.ts venue.spec.ts` in `game/`.

[irradiance.ts](src/venue/irradiance.ts) estimates two diffuse bounces between simplified surface patches at startup. [solar.ts](src/venue/solar.ts) computes the sun direction and twilight from elapsed game time. [sunlight.ts](src/venue/sunlight.ts) renders the geometry from the low west sun once and gathers reflected light into a grid of probes. The contribution fades as the sun moves away from that angle. [light.ts](src/venue/light.ts) combines those estimates with live shadows and a mirrored camera for the polished floor. [contact.ts](src/venue/contact.ts) captures the height of the laptop, moving hands and nearby objects to shade small gaps. [camera.ts](src/venue/camera.ts) samples the sun shadow map along each sightline for light shafts, then applies depth-based occlusion, selective focus and highlight diffusion. High and Native render in linear HDR before mapping to the display. **G** toggles bounced light at fixed exposure.

[Courtyard lighting](src/venue/courtyardLight.ts) uses baked contact maps and a directional irradiance volume. It blends sky visibility and bounced light from four sun directions as the light changes. Shadows, curved body paint and glass are evaluated from the current view. The forecourt and doors use two local HDR cube captures with finite-distance correction. Cars are stationary, so the cubemaps refresh on a change of lighting. They approximate occlusion on curved surfaces. The control-booth panes share a planar reflection of the current hall, separate from the polished floor. See the [offline lighting and mesh sources](tools/README.md) to rebake.

The High and Native paths render linear half-float colour with depth-aware ambient occlusion and highlight diffusion. A bounded local contrast pass follows the scene shading. [HDR display output](src/venue/hdrDisplay.ts) is enabled only on a high-dynamic-range display with compatible 16-bit WebGL and extended WebGPU presentation. Otherwise the game maps the highlights into a standard display image. Use High to keep full-resolution colour on a 4K desktop with less costly ambient and scattering buffers. Native retains the full ambient buffer.

The people use six fictional portraits fitted to animated 3D faces. [Asset notes](src/venue/people/README.md) describe their creation and the Apache-licensed MediaPipe geometry. The crowd reuses these faces. Jaw movement follows speech amplitude and falls back to animation when audio is unavailable.

The raw videos stay outside the web build. Only two small façade plaque crops and a background sound resynthesized from randomized frequency samples were derived from the footage. [soundscape.ts](src/venue/soundscape.ts) adds spatial keyboard sounds, footfalls, chair and lid cues. Keep raw references in the ignored `game/recordings/` folder if working from a local copy. To replace the drawn artwork, put approved JPGs in `game/src/venue/art/`. Match names and proportions in [graphics.ts](src/venue/graphics.ts).

The bundled [Poly Haven assets](https://polyhaven.com/license) are CC0. The paving is [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02) by Charlotte Baglioni. The floors use [Granite Tile 04](https://polyhaven.com/a/granite_tile_04) and [Terrazzo Tiles](https://polyhaven.com/a/terrazzo_tiles) by Amal Kumar. [Asphalt 02](https://polyhaven.com/a/asphalt_02) and [White Plaster 02](https://polyhaven.com/a/white_plaster_02) are by Rob Tuytel. [Canary Wharf](https://polyhaven.com/a/canary_wharf) by Andreas Mischok supplies an urban reflection environment for exterior glass and metal.

Additional [Poly Haven](https://polyhaven.com/license) maps include [Plywood](https://polyhaven.com/a/plywood) and [Leather White](https://polyhaven.com/a/leather_white) by Rob Tuytel, [Denim Fabric 06](https://polyhaven.com/a/denim_fabric_06) by Greg Zaal and Rico Cilliers, and [Wood Floor](https://polyhaven.com/a/wood_floor) and [Hangar Concrete Floor](https://polyhaven.com/a/hangar_concrete_floor) by Dimitrios Savva. Dimitrios Savva and Rico Cilliers created [Wood Table 001](https://polyhaven.com/a/wood_table_001) and [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001). The sunset panorama is [Sunset JHB Central](https://polyhaven.com/a/sunset_jhbcentral) by Dimitrios Savva and Greg Zaal.

### Venue voices

The venue includes 48 locally playable ElevenLabs recordings under [cast](src/venue/cast). Each language has five intro lines, seven scripted team turns, and one greeting for each of the twelve visitors. Choose English or 中文 at the entrance. Press **M** to mute speech and room sound together. Each talker’s jaw uses the audio level during playback. Captions stay visible if playback fails.

The five ElevenLabs v4 stock voices are Jarnathan (player, Yue, Lin), Yating Lin (host, Kai, Chen), Grace (writer, Mei, Jin, Ning), Jack John (reviewer, Bo, Mo, Tao) and Mark (researcher, An, Rui). The recordings use 44.1 kHz mono MP3, 128 kbps, approximately -18 LUFS. Keep each language's recordings aligned with [lines.json](src/venue/lines.json), [teams.json](src/venue/teams.json), and [visitors.json](src/venue/visitors.json). Team takes are named by zero-based turn number, for example `zh-team-2.mp3`. Visitor takes use the visitor ID, for example `en-hello-mei.mp3`.

**Generated replies** use the [ElevenLabs streaming endpoint](https://elevenlabs.io/docs/api-reference/text-to-speech/stream) when configured. Each speaker can have a different voice. Recorded greetings and scripted dialogue are available offline. Live voices may sound different from the recordings. Sending a new question or leaving stops the previous take. Mute prevents new audio requests. Both clients drive visible speech from audio intensity.

With live speech enabled, ElevenLabs receives the generated line, the selected voice and the language. A reply can repeat part of your question. Text generation stays on the local Spark server. The server never sends a chat transcript as audio input. Speech consumes ElevenLabs credits. For local-only rehearsal, set `RV_VENUE_LIVE_SPEECH=0` on the game server before starting it. Restart the game service after changing its environment.

- **This Mac.** The local voice map in `game/models/elevenlabs.json` opts into the macOS Keychain entry named `HackFlows Qingdao` with account `ElevenLabs NPC speech`. Only stock voice IDs are in the map. The secret stays in Keychain. The map is ignored by Git.
- **Other installations.** Set `RV_VENUE_LIVE_SPEECH=1`, `ELEVENLABS_API_KEY` and `RV_VENUE_VOICES` in the server environment. Supply a JSON object mapping speaker IDs to authorized voice IDs, for example `{"aisle":"VOICE_ID","mei":{"en":"EN_ID","zh":"ZH_ID"}}`. Keep secrets out of the client, version control and logs.
- **On-device voices.** From the repository root, run `uv sync --extra speech --locked --inexact` and `.venv/bin/python -m researchvault.venue_tts` on Mac. On Windows use `.venv\Scripts\python.exe`. This installs and verifies the [Kokoro bilingual model files](https://huggingface.co/csukuangfj/kokoro-int8-multi-lang-v1_1/tree/main). The [speaker list](https://k2-fsa.github.io/sherpa/onnx/tts/all/Chinese-English/kokoro-multi-lang-v1_1.html) gives the IDs used by the local voice profiles.

The game server issues short-lived, single-line audio tokens. It retains up to 32 clips in memory for 90 seconds. A failed or interrupted paid request is never retried for the same token. If the provider cannot start a take, the installed on-device voice pack can take over. The browser also supports an installed system voice. Captions remain available without audio.

### Team dialogue

Use [team.json](src/venue/team.json) for coat, hair, skin, haircut and glasses. The four hair options are `crop`, `bun`, `bob` and `curl`. Each speaker has a 2.8-second slot in [lines.json](src/venue/lines.json). Aim for a clean two-second take without a long lead-in. Match the caption to the actual recording.

- **player**, rust jacket, asks “Where’s the LocalMind table?”
- **aisle**, blue jacket, waves and says “Over here! We saved you a seat.”
- **near**, green jacket, says “The draft says thirty percent.”
- **window**, ochre hoodie, replies “I thought the paper said thirteen.”
- **far**, cream hoodie, says “Let’s check it in ResearchVault.”

One direct phone recording per speaker is enough. Save only approved final takes in `game/src/venue/voices/`, for example `zh-player.m4a` or `en-aisle.mp3`. Use lowercase `en` or `zh`, the role above and one of `.mp3`, `.m4a` or `.wav`. These takes override the bundled intro recordings. Git ignores this folder. Rebuild on the presentation computer with the final clips in place. The build includes them, so check permission before sharing it.

For optional [ElevenLabs Instant Voice Cloning](https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning/instant-voice-cloning), use 1-2 minutes of quiet, single-speaker audio per person. Get explicit permission for cloning, uploading and demo playback. Each teammate can create their own voice and export just their line. If an approved voice is available in the account used for generation, set `ELEVENLABS_API_KEY` in the environment and run the following from the repository root, substituting that person's voice ID.

```sh
.venv/bin/python game/voices.py zh VOICE_ID --member aisle
```

The command sends only the selected script line to [ElevenLabs speech generation](https://elevenlabs.io/docs/api-reference/text-to-speech/convert) using that voice ID. It consumes credits, never uploads raw recordings, and skips an existing MP3 unless `--replace` is passed. Listen to each export before rehearsal. Keep the bundled recordings available for rehearsal.

### Submission rehearsal

For an 18:30 cutoff, prioritize the entrance, route and team table before individual likenesses. By 15:00 aim to have a complete run on the demo computer. Freeze visual changes by 16:30, record a backup and use the remaining two hours for the product and submission. Rehearse the laptop transition and verify the live scan and citation check with `./start.sh --game --check`.

## Rehearse the three-minute pitch

- **0:00 to 0:20**. Play the venue intro or choose **Skip to demo**. On the laptop, select **Paper processing**. From the standalone game title, start the mission and move with WASD or the arrow keys. Move the mouse over the scene to look around, or swipe on a touchscreen. Double-click for unlimited turning and press Escape to release the cursor. Press **E** to travel to the current objective, then **E** again to interact. The button at the bottom works by touch too.
- **0:20 to 1:20**. Run the privacy scan. Mark Maya Chen, RV-481, Cedar Clinic and 8 March 2026. Leave the finding and program visible. Review the masked paragraph. Choose **Simulate edit locally** to rehearse. Restore the private values on this device and choose **Citation analysis**.
- **1:20 to 2:35**. Check both claims in the archive. Keep Reed's enrollment of 80 outpatients. Open Lin's PDF to show the original result on page 1. Correct the 30% figure to 13%. A wrong choice gives a hint and allows another attempt.
- **2:35 to 3:00**. Open **Revised draft** to inspect the local copy. In the standalone game, unlock the vault to see the copy. No document is published.

**Live editing is optional.** Follow [the cloud setup instructions](../MEDICAL_DEMO.md) before presenting. Only **Send once to OpenAI** sends the previewed prompt using the signed-in account and consumes quota. Review the entire prompt and confirm it contains fictional data. Closing or resetting after a send cannot retract it. A failed edit never retries automatically. Local masking can miss sensitive details. The fixed answer key and manual review are specific to this fictional exercise.

## Show how the services work

In the standalone game, click **Systems** or press **G** from the title screen, either station or the facility. **B** opens the database directly. The panel pauses movement and cinematics. A request already in flight can still finish. **Esc** returns you to the same point in the mission.

Inside Systems, press **1** for Privacy, **2** for Citations, **3** for Database or **4** for Run log. Use the left and right arrows or click any diagram stage to inspect it. **Play flow** starts ARIA's narrated tour from the selected step. Each full tour takes about 30 seconds. You can pause, mute or change languages. Playing a diagram never submits an edit or launches a Spark check.

For a short live demo, mask the note, then press **B** and choose **Mask map** to show the exact local replacements. Next, open **Citations**, select **Compare claim** and follow **Inspect Evidence** to the highlighted source. The relevance score shows why a passage was retrieved. The passage itself shows why the draft's 30% must change to 13%.

- **Database** uses a read-only snapshot of an in-memory SQLite library. The game indexes the two bundled PDFs with the citation workspace's own schema and code. Inspect the table definitions, PDF sizes, passage text, keywords and optional MiniLM vectors. The index works without MiniLM in keyword mode. The explorer's retrieval scores are computed on the demo index.
- **Show totals only** is opt-in. It reads the saved library database in read-only mode and returns just library count, PDF count and combined PDF size. No saved library names, filenames or contents are projected.
- **Session data** shows simplified placeholders and recorded evidence until the corresponding mission results are available. These views are separate from the SQLite records. **Run log** tracks this run's timings, replay status and decisions in memory. Resetting clears it.

## Stage controls

Press **P** to open presenter controls. While that panel is open, **1** and **2** travel directly to a station and **R** clears the current run. A jump never grants clearance. Press **Space** to skip a cinematic or silence the current line. Escape leaves a station. The settings panel has language, sound, motion, graphics and links to the standalone workspaces.

Switch new scans and checks to **Recorded Spark results** for an offline demonstration. You can also choose replay during a slow or failed check. Recorded data comes from a local run against the same files under `fixtures` and `public/papers`. The game labels playback, keeps approval separate and does not offer a live cloud edit for a recorded scan. If the workspaces cannot start at all, run `npm ci` and `npm run build` inside `game`, then run `.venv/bin/python -m researchvault.game` from the repository root (Windows uses `.venv\Scripts\python.exe`). Open the game and enable replay from the presenter panel.

## ARIA audio

In **Settings → ARIA voice**, select a performance to hear a preview. The default pair is Aria (English) and Serena (Mandarin). The alternate pair is Sloane (English) and Yating Lin (Mandarin). Each pair covers all 21 mission and tour lines in both languages. Changing language switches the voice and captions together. The browser remembers the selected pair.

**Vault voice** controls a separate intercom voiced by Isla in English and Stella Gu in Mandarin. It announces scan results, editing stages, evidence checks and vault readiness. Its eight cues per language have green VAULT or 金库 captions. The intercom waits for the guide to finish and drops outdated messages. Turn it off to hear only ARIA. Muting sound keeps subtitles visible.

The game serves all 100 ElevenLabs MP3s locally from `public/elevenlabs`. The default pair is at the root, the alternate pair is in `alternate/` and the intercom is in `vault/`. The original [Kokoro v1.1](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) recordings in `public/aria` remain selectable and provide fallback audio for missing or undecodable guide clips. Intercom captions work without audio.

Match the cue names in `src/dialogue.json` for ARIA and `src/announcements.json` for the vault. Use one utterance per `en-<cue>.mp3` or `zh-<cue>.mp3` file. The recordings use 44.1 kHz mono at 128 kbps, with loudness matched around -19 LUFS. Rebuild the game after changing assets. Playback needs no ElevenLabs credential or live speech request.

### Optional custom recordings

To replace the bundled narration with [ElevenLabs speech](https://elevenlabs.io/docs/api-reference/text-to-speech/convert), set `ELEVENLABS_API_KEY` in your shell only. Choose voice IDs you have permission to use. The following optional commands send just the fixed dialogue to ElevenLabs and consume generation credits. Use one or both languages.

```sh
.venv/bin/python game/voices.py en YOUR_ENGLISH_VOICE_ID
.venv/bin/python game/voices.py zh YOUR_MANDARIN_VOICE_ID
./start.sh --game
```

On Windows use `.venv\Scripts\python.exe` and `.\start.cmd --game`. Files under `game/src/voice` are ignored by Git. Existing lines are skipped unless you pass `--replace`. The default track uses replacements where present and keeps the bundled ElevenLabs voice for other lines. The Kokoro option always plays the original recordings. No ElevenLabs credentials, case notes or runtime voice requests are needed in the browser.

## Development

- Run `npm run dev` inside `game` for a watched Vite build while the Python server is running. Reload the page to pick up changes. The browser calls only its own origin. The Python handler restricts requests to this case, uses the existing local review and restoration rules and forwards approved cloud edits to the original ticket broker.
- From `game`, run `npm run build` for a type check and production build. Run `npm test` with Chrome installed to exercise a full recorded run, Mandarin recovery and a mocked cloud exchange. Playwright starts the game server if needed.
- From the root, run `.venv/bin/python -m pytest -q tests/test_game.py` for approval, restoration, origin and source integrity tests. The game tests require no external account.
