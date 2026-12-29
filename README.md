# Shape Ninja · Motion Arcade

**Shape Ninja is still a prototype. More updates are coming.**

Port of a Processing 3D sketch to p5.js WEBGL. One player can use one or two hands. All camera processing takes place in the browser. The game does not save or upload video. Only the best score is stored in the browser's localStorage.

## Running on a laptop

1. Extract the ZIP. Open the **ShapeNinja** folder in VS Code.
2. In the Terminal in that folder, run `python3 start.py` (macOS/Linux) or `py -3 start.py` (Windows). Use Python 3.9+ without any additional packages. Python only starts a local server, while the game and MediaPipe run in JavaScript. The Play.command and Play.bat launchers are also available.
3. Open the address printed in the Terminal using desktop Chrome with graphics acceleration enabled. The address is usually http://127.0.0.1:8000/. If the port is in use, use the new address printed in the Terminal. Keep the terminal open. Press Ctrl+C when you're done.
4. As an alternative without Python, if you already have VS Code Live Server, right-click index.html and select **Open with Live Server**. Use localhost or 127.0.0.1.
5. Do not open index.html via file://. The model, WASM, fonts, and libraries are already available locally. You don't need to run npm install or have an internet connection to play.

If you want to host the game, keep the folder structure, use HTTPS, and serve .wasm files as application/wasm, .js files as text/javascript, and .task files as application/octet-stream. Open the page directly to prevent an iframe from restricting webcam access.

## How to play

- Press **F** or click the fullscreen icon. **How to play** explains the rules. Click **Play with camera**, then allow camera access. The game uses the default webcam without the microphone.
- Position your hand inside the dashed outline in the preview at the top right. Make sure light falls on your hand from the front. The preview works like a mirror. Use your palm to position the cursor, not your fingertips.
- Move your hand slowly to guide the cursor. Swipe quickly across the practice ball. The countdown starts after the first hit. Practice costs no HP.
- Within 60 seconds, slice blue balls, yellow cubes, or green prisms. Objects split along the direction of your swipe. Each regular object you miss or red bomb you hit costs 1 of your 3 HP. Let bombs pass. The round ends when you lose all your HP or run out of time.
- Each hand has its own trail and combo. Make consecutive cuts in one motion with no more than 300 ms between hits. Total points per combo are 1, 3, 5, 8, 15, then +3 per additional hit before multipliers.
- Ringed objects grant Freeze (slow motion for 5 seconds), 2× Score (8 seconds), +1 HP (+3 base points at full HP), +5 seconds, or Shield to block one hit. You can safely miss them.
- Every 20 regular cuts, Frenzy lasts 5 seconds. There are no bombs, points double, and you can safely miss objects that are active during Frenzy. With 2× Score, the multiplier becomes 4×.
- If both hands disappear from the camera view, the game pauses. Show your hand again and hold it still briefly to resume. When you pause manually or the game ends, hold the cursor over a button for 1 second or click it. The × button at the top right ends the camera session and returns you to the menu.

| Key | Function |
| --- | --- |
| F | Fullscreen |
| P | Pause or resume |
| M | Audio on/off |
| D | Current rendering FPS and round average |
| Esc | Exit fullscreen depending on the browser or pause |

## Display and performance

The arena adapts to the desktop viewport size, including 1366×768, 1440×900, and 1920×1080. Target placement leaves room on the right for the camera. The aspect ratio is unlocked. The maximum internal rendering resolution is about 2.07 MP. Lite mode automatically lowers the internal resolution if tracking results are repeatedly delayed or the frame rate is low. The HUD and cursor position still use viewport coordinates. Press D to see the active mode. Reload to return to the initial mode.

The camera requests 640×480 at up to about 30 frames per second, depending on the device. Frames are scaled down to 480 pixels wide before detection. A Web Worker runs MediaPipe with at most one frame in processing at a time. Camera frames and game rendering update separately. The displayed FPS is the game's rendering FPS, not the number of hand detections per second.

If the game has trouble detecting your hands, avoid backlighting, make sure your entire palm is visible, and keep your hands apart. When hands cross or are obscured, their identities may switch. After losing tracking, the game establishes a new starting position before accepting a swipe. To fix camera issues, check site permissions and camera permissions in your system settings, then close other apps using the camera.

## Code structure

- src/sketch.js manages p5, the menu, tutorial, HUD, fullscreen, pause, results, and state transitions.
- src/hands.js manages the webcam, hand overlay, smoothing, mapping, identities of both hands, and swipe speed threshold.
- src/tracker.worker.js runs Hand Landmarker.
- src/geometry.js builds meshes, detects intersections between segments and object projections, splits meshes, caps cut surfaces, and manages shaders. Cuts very close to an edge are shifted slightly inward so both parts are visible.
- src/arcade.js manages the game loop, gravity, rotation, scoring, power-ups, visual effects, and Web Audio sound.
- src/scenery.js and ninja.svg contain the background and menu illustration.
- tests/game.mjs contains logic tests. To run them, use Node.js 18+ and run `node tests/game.mjs` from the project folder. Node is not required to play.

## Team testing checklist

Use the target laptop and record the device model, browser, resolution, lighting, and Lite mode. Perform 20 directional swipes, for example 5 horizontal, 5 vertical, and 5 diagonal in each of the two directions. Separately record the number of registered cuts and the number of cuts that match the swipe direction out of 20 attempts. Repeat using both hands, including two different targets and hands moving in and out of the frame. Press D and record the average FPS at the end of the round. To measure end-to-end delay, use an external recording that shows the hands and screen at the same time, with the participants' consent. Measure the time between the hand crossing the target and the first cut appearing on screen. Automated tests do not determine whether the PRD's performance and UX targets are met.

## Third-party components

- p5.js 1.11.11, p5 contributors, LGPL 2.1. Source and license are included in vendor. https://github.com/processing/p5.js/tree/v1.11.11
- Google MediaPipe Tasks Vision 0.10.21, Apache 2.0. The vision_bundle.cjs file from the npm package was copied as vision.js. https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.21
- Google MediaPipe Hand Landmarker float16/1. https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
- Barlow Condensed and Space Grotesk from Fontsource 5.2.6. The SIL OFL license is available in fonts.
