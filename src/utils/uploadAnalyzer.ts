import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { ClassifierModel, PoseData, PoseFrame, PosePrediction } from '../types';
import { classifyPose } from './poseClassifier';

/** MediaPipe 33-landmark indices corresponding to COCO-17 keypoints. */
const MP_TO_COCO17 = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

let landmarkerPromise: Promise<PoseLandmarker> | null = null;

async function getLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      return PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: './mediapipe/pose_landmarker_lite.task',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      });
    })();
  }
  return landmarkerPromise;
}

function waitForEvent(target: EventTarget, eventName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error(`Video ${eventName} failed`));
    };
    const cleanup = () => {
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
    };
    target.addEventListener(eventName, onOk, { once: true });
    target.addEventListener('error', onErr, { once: true });
  });
}

export async function analyzeUploadedVideo(
  videoUrl: string,
  frameDir: string,
  classifier: ClassifierModel | null,
  onProgress?: (ratio: number) => void,
): Promise<{ pose: PoseData; prediction: PosePrediction | null }> {
  const landmarker = await getLandmarker();

  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  await waitForEvent(video, 'loadedmetadata');

  const origW = video.videoWidth || 720;
  const origH = video.videoHeight || 1280;
  const rawDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4.0;
  const analyzeDuration = Math.min(rawDuration, 10.0);
  const totalSteps = Math.min(60, Math.max(12, Math.floor(analyzeDuration * 8)));
  const sampleFps = totalSteps / analyzeDuration;
  const stepSec = 1 / sampleFps;

  const shortSide = 256;
  const scale = shortSide / Math.min(origW, origH);
  const poseW = Math.round(origW * scale);
  const poseH = Math.round(origH * scale);

  const frames: PoseFrame[] = [];
  let prevTimestampMs = -1;

  for (let i = 0; i < totalSteps; i += 1) {
    const t = Math.min(analyzeDuration - 0.02, i * stepSec);
    video.currentTime = Math.max(0, t);
    await waitForEvent(video, 'seeked');

    let tsMs = Math.round(t * 1000);
    if (tsMs <= prevTimestampMs) {
      tsMs = prevTimestampMs + 1;
    }
    prevTimestampMs = tsMs;

    const result = landmarker.detectForVideo(video, tsMs);
    const lms = result.landmarks?.[0];

    const keypoints: [number, number, number][] = lms
      ? MP_TO_COCO17.map((mpIdx) => {
          const lm = lms[mpIdx];
          if (!lm) return [0, 0, 0];
          const vis = lm.visibility ?? 0.9;
          return [
            Math.round(lm.x * poseW * 10) / 10,
            Math.round(lm.y * poseH * 10) / 10,
            Math.round(Math.max(0, Math.min(1, vis)) * 1000) / 1000,
          ];
        })
      : Array.from({ length: 17 }, () => [0, 0, 0]);

    frames.push({
      t: Math.round(t * 1000) / 1000,
      keypoints,
    });

    onProgress?.((i + 1) / totalSteps);
  }

  video.removeAttribute('src');
  video.load();

  const pose: PoseData = {
    frameDir,
    width: poseW,
    height: poseH,
    originalWidth: origW,
    originalHeight: origH,
    fps: sampleFps,
    duration: rawDuration,
    frames,
  };

  const prediction = classifier ? classifyPose(pose, classifier) : null;
  return { pose, prediction };
}
