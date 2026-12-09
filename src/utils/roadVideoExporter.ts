import * as THREE from 'three';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { BASE_ELEV_REF, type RoadStation } from '../data/roadProjectData';

export type VideoPresetId =
  | 'corridor_flythrough'
  | 'driver_pov'
  | 'station_orbit'
  | 'bridge3_orbit';

export type VideoResolutionId = '720p' | '1080p';

export interface VideoExportOptions {
  preset: VideoPresetId;
  resolution: VideoResolutionId;
  durationSec: number;
  fps: number;
  includeHudOverlay: boolean;
  fileName: string;
}

export interface VideoHudContext {
  projectTitle: string;
  stageLabel: string;
  googleOrthoAttribution: string | null;
}

export interface VideoExportProgress {
  active: boolean;
  percent: number;
  currentFrame: number;
  totalFrames: number;
  statusText: string;
}

export interface VideoExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  byteSize: number;
  durationSec: number;
}

export interface ScriptedVideoRenderContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  stations: RoadStation[];
  activeStationIndex: number;
  verticalExaggeration: number;
  hudContext: VideoHudContext;
  onSyncStationIndex?: (idx: number) => void;
}

const RESOLUTION_MAP: Record<VideoResolutionId, { width: number; height: number; bitrate: number }> = {
  '720p': { width: 1280, height: 720, bitrate: 6_000_000 },
  '1080p': { width: 1920, height: 1080, bitrate: 10_000_000 },
};

/**
 * Samples the roadway alignment at an exact arc-length chainage (meters),
 * extrapolating smoothly along the start/end tangent when slightly beyond [startCh, endCh].
 */
function sampleCorridorByChainage(
  stations: RoadStation[],
  targetChainage: number
): {
  x: number;
  z: number;
  designElev: number;
  groundElev: number;
  dirX: number;
  dirZ: number;
  station: RoadStation;
} {
  const n = stations.length;
  const first = stations[0];
  const last = stations[n - 1];

  // Smooth tangent helper at segment index i (between stations[i] and stations[i+1])
  const segDir = (i: number): { dx: number; dz: number } => {
    const a = stations[Math.max(0, Math.min(n - 2, i))];
    const b = stations[Math.max(1, Math.min(n - 1, i + 1))];
    const dx = b.localX - a.localX;
    const dz = b.localZ - a.localZ;
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dz: dz / len };
  };

  if (targetChainage <= first.chainage) {
    const { dx, dz } = segDir(0);
    const delta = targetChainage - first.chainage; // negative
    return {
      x: first.localX + dx * delta,
      z: first.localZ + dz * delta,
      designElev: first.designElev,
      groundElev: first.groundElev,
      dirX: dx,
      dirZ: dz,
      station: first,
    };
  }

  if (targetChainage >= last.chainage) {
    const { dx, dz } = segDir(n - 2);
    const delta = targetChainage - last.chainage; // positive
    return {
      x: last.localX + dx * delta,
      z: last.localZ + dz * delta,
      designElev: last.designElev,
      groundElev: last.groundElev,
      dirX: dx,
      dirZ: dz,
      station: last,
    };
  }

  // Binary search for segment [i0, i0+1] bracketing targetChainage
  let lo = 0;
  let hi = n - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (stations[mid + 1].chainage < targetChainage) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const s0 = stations[lo];
  const s1 = stations[lo + 1];
  const span = Math.max(1e-4, s1.chainage - s0.chainage);
  const frac = THREE.MathUtils.clamp((targetChainage - s0.chainage) / span, 0, 1);

  const x = THREE.MathUtils.lerp(s0.localX, s1.localX, frac);
  const z = THREE.MathUtils.lerp(s0.localZ, s1.localZ, frac);
  const designElev = THREE.MathUtils.lerp(s0.designElev, s1.designElev, frac);
  const groundElev = THREE.MathUtils.lerp(s0.groundElev, s1.groundElev, frac);

  // Smoothly interpolate tangent direction across adjacent segments so curves stay silky
  const dPrev = segDir(Math.max(0, lo - 1));
  const dCur = segDir(lo);
  const dNext = segDir(Math.min(n - 2, lo + 1));
  const wPrev = (1 - frac) * 0.25;
  const wNext = frac * 0.25;
  let dirX = dPrev.dx * wPrev + dCur.dx * 0.75 + dNext.dx * wNext;
  let dirZ = dPrev.dz * wPrev + dCur.dz * 0.75 + dNext.dz * wNext;
  const dLen = Math.hypot(dirX, dirZ) || 1;
  dirX /= dLen;
  dirZ /= dLen;

  return {
    x,
    z,
    designElev,
    groundElev,
    dirX,
    dirZ,
    station: frac < 0.5 ? s0 : s1,
  };
}

function drawEngineeringHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hud: VideoHudContext,
  station: RoadStation,
  presetLabel: string
): void {
  const scale = width / 1280;
  const pad = Math.round(24 * scale);

  // Top-left engineering title bar (clean semi-opaque card)
  const topH = Math.round(52 * scale);
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(pad, pad, Math.round(560 * scale), topH, Math.round(8 * scale));
  ctx.fill();

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(pad, pad + Math.round(10 * scale), Math.round(4 * scale), topH - Math.round(20 * scale));

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(15 * scale)}px "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`;
  ctx.fillText(hud.projectTitle, pad + Math.round(16 * scale), pad + Math.round(23 * scale));

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 ${Math.round(12 * scale)}px "JetBrains Mono", "Noto Sans TC", monospace`;
  ctx.fillText(
    `${presetLabel}  ·  ${hud.stageLabel}`,
    pad + Math.round(16 * scale),
    pad + Math.round(41 * scale)
  );

  // Bottom-left live station telemetry bar
  const botW = Math.round(520 * scale);
  const botH = Math.round(44 * scale);
  const botY = height - pad - botH;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(pad, botY, botW, botH, Math.round(8 * scale));
  ctx.fill();

  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${Math.round(15 * scale)}px "JetBrains Mono", monospace`;
  ctx.fillText(station.label, pad + Math.round(14 * scale), botY + Math.round(27 * scale));

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `500 ${Math.round(13 * scale)}px "Noto Sans TC", "JetBrains Mono", sans-serif`;
  ctx.fillText(
    `${station.roadSegment}  |  設計高程 ${station.designElev.toFixed(2)}m  |  原地面 ${station.groundElev.toFixed(2)}m`,
    pad + Math.round(112 * scale),
    botY + Math.round(27 * scale)
  );

  // Accurate orthophoto attribution when satellite/aerial orthophoto is visible in the recorded frame
  if (hud.googleOrthoAttribution) {
    const text = hud.googleOrthoAttribution;
    ctx.font = `500 ${Math.round(11 * scale)}px "Noto Sans TC", system-ui, sans-serif`;
    const metrics = ctx.measureText(text);
    const pillW = Math.ceil(metrics.width + 20 * scale);
    const pillH = Math.round(24 * scale);
    const px = width - pad - pillW;
    const py = height - pad - pillH;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, Math.round(5 * scale));
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillText(text, px + Math.round(10 * scale), py + Math.round(16 * scale));
  }

  ctx.restore();
}

function getPresetDisplayName(preset: VideoPresetId): string {
  switch (preset) {
    case 'corridor_flythrough':
      return '全線 3D 空拍飛越 (1k+625 → 2k+925.50)';
    case 'driver_pov':
      return '道路駕駛第一視角漫遊';
    case 'bridge3_orbit':
      return '三號橋 (2k+240) 360° 環繞檢視';
    case 'station_orbit':
      return '目前樁號 360° 環繞檢視';
  }
}

async function pickSupportedAvcConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  // Try Main Profile L4.2 -> Baseline L4.0 -> Baseline L3.1
  const candidates = ['avc1.4d002a', 'avc1.420028', 'avc1.42001f', 'avc1.640028'];
  for (const codec of candidates) {
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      avc: { format: 'avc' },
    };
    try {
      const support = await VideoEncoder.isConfigSupported(cfg);
      if (support.supported) {
        return cfg;
      }
    } catch {
      // Try next profile
    }
  }
  return null;
}

/**
 * Renders a deterministic, frame-accurate MP4 (H.264/AVC) flythrough video
 * from the active Three.js roadway scene using WebCodecs + mp4-muxer,
 * with automatic MediaRecorder fallback for browsers without WebCodecs AVC.
 */
export async function exportRoadwayVideoMp4(
  ctx: ScriptedVideoRenderContext,
  options: VideoExportOptions,
  onProgress: (p: VideoExportProgress) => void,
  signal: AbortSignal
): Promise<VideoExportResult> {
  const { width, height, bitrate } = RESOLUTION_MAP[options.resolution];
  const fps = Math.max(24, Math.min(30, options.fps || 30));
  const totalFrames = Math.max(30, Math.round(options.durationSec * fps));
  const presetLabel = getPresetDisplayName(options.preset);

  // Save current renderer & camera state so we restore seamlessly afterward
  const { renderer, camera, scene, stations, verticalExaggeration } = ctx;
  const origSize = new THREE.Vector2();
  renderer.getSize(origSize);
  const origPixelRatio = renderer.getPixelRatio();
  const origAspect = camera.aspect;
  const origCamPos = camera.position.clone();
  const origCamQuat = camera.quaternion.clone();
  const origFov = camera.fov;

  // Offscreen 2D compositing canvas (exact target resolution, even dimensions required by H.264)
  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d', { alpha: false });
  if (!compCtx) {
    throw new Error('無法建立影片合成畫布 (2D Context)');
  }

  // Determine orbit anchor station if orbiting
  const bridge3Idx = Math.max(
    0,
    stations.findIndex((s) => s.isBridge3)
  );
  const orbitStation =
    options.preset === 'bridge3_orbit'
      ? stations[bridge3Idx] ?? stations[0]
      : stations[ctx.activeStationIndex] ?? stations[0];

  const startCh = stations[0].chainage;
  const endCh = stations[stations.length - 1].chainage;

  const poseCameraAtProgress = (u: number): RoadStation => {
    const ch = THREE.MathUtils.lerp(startCh, endCh, THREE.MathUtils.clamp(u, 0, 1));

    if (options.preset === 'corridor_flythrough') {
      // Strictly follow roadway centerline at constant arc-length speed (zero sideways drift!)
      const cur = sampleCorridorByChainage(stations, ch);
      const camPt = sampleCorridorByChainage(stations, ch - 34);
      const lookPt = sampleCorridorByChainage(stations, ch + 26);

      const camY = (camPt.designElev - BASE_ELEV_REF) * verticalExaggeration + 24;
      const lookY = (lookPt.designElev - BASE_ELEV_REF) * verticalExaggeration + 1.2;

      camera.fov = 44;
      camera.position.set(camPt.x, camY, camPt.z);
      camera.lookAt(lookPt.x, lookY, lookPt.z);
      camera.updateProjectionMatrix();
      return cur.station;
    }

    if (options.preset === 'driver_pov') {
      const cur = sampleCorridorByChainage(stations, ch);
      const ahead = sampleCorridorByChainage(stations, ch + 28);
      const y = (cur.designElev - BASE_ELEV_REF) * verticalExaggeration;
      const aheadY = (ahead.designElev - BASE_ELEV_REF) * verticalExaggeration;

      // Drive steadily along outer right lane (+2.1m offset from centerline)
      const rightX = -cur.dirZ;
      const rightZ = cur.dirX;
      const aheadRightX = -ahead.dirZ;
      const aheadRightZ = ahead.dirX;
      camera.fov = 52;
      camera.position.set(cur.x + rightX * 2.1, y + 2.2, cur.z + rightZ * 2.1);
      camera.lookAt(ahead.x + aheadRightX * 2.0, aheadY + 1.65, ahead.z + aheadRightZ * 2.0);
      camera.updateProjectionMatrix();
      return cur.station;
    }

    // 360-degree orbit around Bridge #3 or active station
    const angle = u * Math.PI * 2 + Math.PI * 0.25;
    const radius = options.preset === 'bridge3_orbit' ? 62 : 52;
    const heightOff = options.preset === 'bridge3_orbit' ? 30 : 25;
    const baseY = (orbitStation.designElev - BASE_ELEV_REF) * verticalExaggeration;
    camera.fov = 42;
    camera.position.set(
      orbitStation.localX + Math.cos(angle) * radius,
      baseY + heightOff,
      orbitStation.localZ + Math.sin(angle) * radius
    );
    camera.lookAt(orbitStation.localX, baseY + 1.5, orbitStation.localZ);
    camera.updateProjectionMatrix();
    return orbitStation;
  };

  const renderFrameToCompCanvas = (u: number) => {
    const st = poseCameraAtProgress(u);
    renderer.render(scene, camera);
    compCtx.drawImage(renderer.domElement, 0, 0, width, height);
    if (options.includeHudOverlay) {
      drawEngineeringHud(compCtx, width, height, ctx.hudContext, st, presetLabel);
    }
    return st;
  };

  const cleanBaseName = (options.fileName || 'RoadBIM_Flythrough')
    .trim()
    .replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]+/g, '_');

  try {
    // Resize WebGL renderer temporarily to exact export resolution (pixelRatio=1)
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const avcConfig = await pickSupportedAvcConfig(width, height, fps, bitrate);

    if (avcConfig) {
      // PRIMARY PATH: True H.264 ISO MP4 via WebCodecs + mp4-muxer
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
        },
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });

      encoder.configure(avcConfig);

      const frameDurationUs = Math.round(1_000_000 / fps);

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        if (signal.aborted) {
          encoder.close();
          throw new DOMException('使用者已取消 MP4 錄製', 'AbortError');
        }
        if (encoderError) {
          throw encoderError;
        }

        // Backpressure control so encoder queue never overflows memory
        while (encoder.encodeQueueSize > 8) {
          await new Promise((r) => setTimeout(r, 8));
          if (signal.aborted) {
            encoder.close();
            throw new DOMException('使用者已取消 MP4 錄製', 'AbortError');
          }
        }

        const u = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
        const st = renderFrameToCompCanvas(u);

        const timestampUs = frameIdx * frameDurationUs;
        const videoFrame = new VideoFrame(compCanvas, {
          timestamp: timestampUs,
          duration: frameDurationUs,
        });
        const keyFrame = frameIdx % fps === 0;
        encoder.encode(videoFrame, { keyFrame });
        videoFrame.close();

        if (frameIdx % 3 === 0 || frameIdx === totalFrames - 1) {
          onProgress({
            active: true,
            percent: Math.round(((frameIdx + 1) / totalFrames) * 95),
            currentFrame: frameIdx + 1,
            totalFrames,
            statusText: `正在編碼 H.264 MP4 (${frameIdx + 1}/${totalFrames} 幀 · ${st.label})`,
          });
          // Yield to UI so progress bar and Cancel button stay responsive
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      onProgress({
        active: true,
        percent: 98,
        currentFrame: totalFrames,
        totalFrames,
        statusText: '正在封裝 MP4 影音容器...',
      });

      await encoder.flush();
      encoder.close();
      muxer.finalize();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      return {
        blob,
        filename: `${cleanBaseName || 'RoadBIM_Flythrough'}.mp4`,
        mimeType: 'video/mp4',
        byteSize: blob.size,
        durationSec: options.durationSec,
      };
    }

    // FALLBACK PATH: MediaRecorder on compositing canvas (prefer video/mp4 if supported, else video/webm)
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('此瀏覽器不支援 MP4 影片編碼，請改用新版 Chrome / Edge / Safari。');
    }

    const mimeCandidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];
    const chosen =
      mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) ?? {
        mime: '',
        ext: 'webm',
      };

    const stream = compCanvas.captureStream(fps);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(
      stream,
      chosen.mime
        ? { mimeType: chosen.mime, videoBitsPerSecond: bitrate }
        : { videoBitsPerSecond: bitrate }
    );

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stopped = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: chosen.mime || 'video/webm' }));
      };
      recorder.onerror = (ev) => reject(ev);
    });

    recorder.start(250);
    const frameIntervalMs = 1000 / fps;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal.aborted) {
        recorder.stop();
        throw new DOMException('使用者已取消錄製', 'AbortError');
      }
      const t0 = performance.now();
      const u = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
      const st = renderFrameToCompCanvas(u);

      if (frameIdx % 3 === 0 || frameIdx === totalFrames - 1) {
        onProgress({
          active: true,
          percent: Math.round(((frameIdx + 1) / totalFrames) * 96),
          currentFrame: frameIdx + 1,
          totalFrames,
          statusText: `正在錄製影片 (${frameIdx + 1}/${totalFrames} 幀 · ${st.label})`,
        });
      }

      const elapsed = performance.now() - t0;
      await new Promise((r) => setTimeout(r, Math.max(4, frameIntervalMs - elapsed)));
    }

    recorder.stop();
    const blob = await stopped;
    return {
      blob,
      filename: `${cleanBaseName || 'RoadBIM_Flythrough'}.${chosen.ext}`,
      mimeType: chosen.mime || 'video/webm',
      byteSize: blob.size,
      durationSec: options.durationSec,
    };
  } finally {
    // Always restore original viewport size, pixelRatio, and camera pose cleanly
    renderer.setPixelRatio(origPixelRatio);
    renderer.setSize(origSize.x, origSize.y, false);
    camera.fov = origFov;
    camera.aspect = origAspect;
    camera.position.copy(origCamPos);
    camera.quaternion.copy(origCamQuat);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
}
