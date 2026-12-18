# ResearchVault | Protocol Zero

A first-person presentation of a single fictional manuscript. The game runs in a local browser and uses the same privacy and citation workspaces as the professional interfaces. The game has no file uploads, publication endpoint or persistent mission history.

## Run the game

Use the [project setup](../README.md) and install Node.js with npm (22.12+ or a current LTS). Use a desktop browser with WebGL 2 and hardware acceleration. From the repository root run `./start.sh --game` on macOS or `.\start.cmd --game` in Windows PowerShell. Keep the terminal open. The first run downloads the locked npm packages. Later builds can run offline.

The launcher builds the TypeScript app, reuses compatible running services and starts any missing ones. The game opens on [port 8767](http://127.0.0.1:8767/). The [privacy workspace](http://127.0.0.1:8765/) and [citation workspace](http://127.0.0.1:8766/) remain available. Spark runs on loopback port 18088. Use `--game --check` to build and exercise the two local model operations without calling a cloud editor.

## Rehearse the three-minute pitch

- **0:00 to 0:20**. Start the mission. Move with WASD or the arrow keys. Move the mouse over the scene to look around, or swipe on a touchscreen. Double-click for unlimited turning and press Escape to release the cursor. Press **E** to travel to the current objective, then **E** again to interact. The button at the bottom works by touch too.
- **0:20 to 1:20**. Run the privacy scan. Mark Maya Chen, RV-481, Cedar Clinic and 8 March 2026. Leave the finding and program visible. Review the masked paragraph. Choose **Simulate edit locally** to rehearse. Restore the private values on this device and return to the facility.
- **1:20 to 2:35**. Check both claims in the archive. Keep Reed's enrollment of 80 outpatients. Open Lin's PDF to show the original result on page 1. Correct the 30% figure to 13%. A wrong choice gives a hint and allows another attempt.
- **2:35 to 3:00**. Return to the vault, unlock it and inspect the revised local copy. Clearance is fictional. No document is published.

**Live editing is optional.** Follow [the cloud setup instructions](../MEDICAL_DEMO.md) before presenting. Only **Send once to OpenAI** sends the previewed prompt using the signed-in account and consumes quota. Review the entire prompt and confirm it contains fictional data. Closing or resetting after a send cannot retract it. A failed edit never retries automatically. Local masking can miss sensitive details. The fixed answer key and manual review are specific to this fictional exercise.

## Show how the services work

Click **Systems** or press **G** from the title screen, either station or the facility. **B** opens the database directly. The panel pauses movement and cinematics. A request already in flight can still finish. **Esc** returns you to the same point in the mission.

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
