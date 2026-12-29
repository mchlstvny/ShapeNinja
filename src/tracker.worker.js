// Run the synchronous vision task away from p5's draw loop. Only one frame
// is ever in flight. No video leaves this browser.
self.exports = {};
let tracker;
async function init() {
  importScripts('../vendor/vision.js');
  const { FilesetResolver, HandLandmarker } = self.exports;
  const assets = new URL('../vendor/', self.location.href);
  const vision = await FilesetResolver.forVisionTasks(assets.href + 'wasm');
  tracker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: assets.href + 'hand_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.52,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  postMessage({ ready: true });
}
self.onmessage = ({ data: { bitmap, t } }) => {
  try {
    const output = tracker.detectForVideo(bitmap, t);
    const hands = output.landmarks.map((points, i) => ({
      points: points.map(({ x, y }) => [1 - x, y]),
      side: output.handedness[i]?.[0]?.categoryName || '',
    }));
    postMessage({ hands, t });
  } catch (e) {
    postMessage({ error: String(e) });
  } finally {
    bitmap.close?.();
  }
};
init().catch((e) => postMessage({ error: String(e) }));
