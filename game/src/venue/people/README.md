# Character references

The scene uses original, fictional adult faces. No attendee imagery or biometric data was used. The built-in ImageGen tool created `../maps/portraits.jpg` from the prompt below. Local MediaPipe Face Landmarker was used offline to fit the UV coordinates. No tracking or model inference runs during playback.

`mesh.json` adapts the [MediaPipe canonical face model](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) from the MediaPipe Authors under the [Apache 2.0 license](LICENSE.txt). Vertices were converted from centimetres to millimetres and rounded. The per-portrait UV coordinates, skull, hair and animation are specific to the venue.

## Blender actions

Open [HackFlows.blend](../../../art/HackFlows.blend) in Blender 4.5 LTS. Select **Attendee** in the Action Editor. The file opens on Walk. There are 30 frames per second, one metre per unit and the character faces +Y. The last key of a cycle duplicates the first. Preview a loop by ending playback one frame before that final key.

| Action | Use |
| --- | --- |
| Walk, Stroll | Two strides of 1.22 m and 1.13 m per full cycle |
| TurnLeft, TurnRight | Quarter turns in place. The game rotates the route heading |
| Idle, Listen | Asymmetric breathing, glances and changes in support |
| Wave, Talk, Explain, Nod, Point | Standing gestures with separate wrist and finger poses |
| Seated, SeatedListen | Keyboard work and attention at the LocalMind table |
| SeatedWave, SeatedTalk, SeatedNod, SeatedPoint | Desk-height gestures |

To update [attendee.glb](attendee.glb), select **Attendee** and **Traveller** only. Export selected objects as glTF Binary with +Y up, skinning, all compatible armature actions, frame sampling, animation start at zero, active vertex colors, images set to None and the armature object removed. Keep the Head joint. The game supplies each person's individual portrait and badge. For a standalone character include **Expression** and **Hairstyle** and enable images. The Blender scene includes a text block with the action ranges and the face license.

## Atlas prompt

Generate a high-resolution rectangular 3:2 RGB texture atlas for the faces of SIX unique fictional adult Chinese computer science conference attendees, 3 columns by 2 rows. Exactly six photorealistic color portraits with no neck visible except directly under chin, each centered in one square cell and shown from the chin to the top of the forehead, ears visible at the sides. Front facing like a standardized optometric scan. ALL six are ADULTS, each age 25 to 35. Plain warm-neutral matte light tan background. Top row left to right: slim man with broad cheekbones, woman with round face, man with oval face, fairly wide nose, slight stubble. Bottom row left to right: woman with a thin pointed chin, thoughtful man with high forehead, man with a strong square jaw. No glasses. Hair brushed back tightly and away from all faces, foreheads completely clear. Look directly at camera. Relaxed, lips together, eyes open. Natural slightly uneven skin texture, realistic brows, pores and small blemishes, no makeup or retouching. Even cross-polarized neutral white diffuse lighting with no hard shadows or specular, skin albedo should be well visible and correctly exposed. No clothes or shoulders within framing. Every face is front on, same scale and same vertical alignment, eyes at 45% height in each tile. No text or borders, no gaps or lines, no tile bleeding. Flat 2D texture source for UV projection on custom three-dimensional heads.
