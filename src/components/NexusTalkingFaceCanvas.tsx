import React, { useEffect, useRef } from 'react';

export interface FacialAudioMetrics {
  /** Overall vocal RMS amplitude 0..1 */
  amplitude: number;
  /** Low-mid vowel formant energy (F1: 250-1000Hz) -> drives jaw open 0..1 */
  vowelEnergy: number;
  /** High-mid consonant/fricative balance -1..+1 -> lip spread vs roundness */
  lipSpread: number;
  /** True while AI audio chunks are actively playing */
  isSpeaking: boolean;
  /** Subtle listening attention level from user mic 0..1 */
  listeningLevel: number;
}

interface NexusTalkingFaceCanvasProps {
  imageUrl: string;
  alt: string;
  status: 'idle' | 'connecting' | 'live';
  metricsRef: React.MutableRefObject<FacialAudioMetrics>;
  portraitPreset?: 'marble_gold' | 'cyber_titanium';
}

const VERTEX_SHADER_SRC = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

// Exact UV-space facial deformation shader tailored to the front-facing 1344x756 NeXuS portraits:
// Eye centers ~(0.400, 0.386) and ~(0.596, 0.384), lip seam center ~(0.500, 0.7487).
const FRAGMENT_SHADER_SRC = `
  precision highp float;
  uniform sampler2D uTexture;
  uniform vec2 uResolution;
  uniform vec2 uImageSize;
  uniform float uJawOpen;
  uniform float uMouthSpread;
  uniform float uBlink;
  uniform float uCheekLift;
  uniform float uHeadPitch;
  uniform float uHeadYaw;
  uniform float uHeadRoll;
  uniform float uBreathY;
  uniform float uEyeGlow;
  uniform float uGazeX;
  uniform float uGazeY;
  uniform float uSpeechEnergy;

  varying vec2 vUv;

  vec2 computeCoverUv(vec2 screenUv, vec2 res, vec2 imgSz) {
    float canvasAspect = res.x / max(1.0, res.y);
    float imgAspect = imgSz.x / max(1.0, imgSz.y);
    vec2 uv = screenUv;
    if (canvasAspect > imgAspect) {
      float ratio = imgAspect / canvasAspect;
      uv.y = (screenUv.y - 0.5) * ratio + 0.50;
    } else {
      float ratio = canvasAspect / imgAspect;
      uv.x = (screenUv.x - 0.5) * ratio + 0.5;
    }
    return uv;
  }

  vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    vec2 d = p - pivot;
    return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  }

  float eyeBlinkSample(inout vec2 uv, vec2 eyeCenter, float blink) {
    if (blink <= 0.005) return 0.0;
    vec2 d = (uv - eyeCenter) / vec2(0.072, 0.036);
    float dist = length(d);
    if (dist < 1.0) {
      float horizFade = smoothstep(1.0, 0.14, abs(d.x));
      float lidClose = blink * horizFade;
      if (uv.y < eyeCenter.y + 0.028 * lidClose) {
        uv.y = mix(uv.y, eyeCenter.y - 0.035, lidClose * 0.94);
      }
      float crease = exp(-pow((uv.y - (eyeCenter.y - 0.002 + 0.017 * lidClose)) / 0.0055, 2.0));
      return crease * lidClose * 0.52;
    }
    return 0.0;
  }

  void main() {
    vec2 baseUv = computeCoverUv(vUv, uResolution, uImageSize);

    // Head locked completely still per user preference (no pitch, yaw, roll, or vertical bobbing)
    vec2 uv = baseUv;

    // 2. Micro-gaze shift inside irises
    vec2 leftEye = vec2(0.400, 0.386);
    vec2 rightEye = vec2(0.596, 0.384);
    float irisMaskL = smoothstep(0.044, 0.012, length((uv - leftEye) * vec2(1.0, 1.35)));
    float irisMaskR = smoothstep(0.044, 0.012, length((uv - rightEye) * vec2(1.0, 1.35)));
    float irisMask = max(irisMaskL, irisMaskR);
    uv -= vec2(uGazeX * 0.007, uGazeY * 0.005) * irisMask * (1.0 - uBlink);

    // 3. Natural Eyelid Blinking
    float blinkShadow = 0.0;
    blinkShadow += eyeBlinkSample(uv, leftEye, uBlink);
    blinkShadow += eyeBlinkSample(uv, rightEye, uBlink);

    // 4. Expressive Brow & Cheek Muscle Lift synchronized with vocal phrasing
    vec2 browL = vec2(0.39, 0.308);
    vec2 browR = vec2(0.606, 0.308);
    float browW = max(
      smoothstep(0.13, 0.0, length((uv - browL) * vec2(1.0, 2.1))),
      smoothstep(0.13, 0.0, length((uv - browR) * vec2(1.0, 2.1)))
    );
    uv.y += uCheekLift * 0.013 * browW;

    vec2 cheekL = vec2(0.365, 0.585);
    vec2 cheekR = vec2(0.635, 0.585);
    float cheekW = max(
      smoothstep(0.15, 0.0, length(uv - cheekL)),
      smoothstep(0.15, 0.0, length(uv - cheekR))
    );
    uv.y += uCheekLift * 0.015 * cheekW;

    // 5. Phoneme-Synchronized Lip & Jaw Articulation
    vec2 mouthCenter = vec2(0.500, 0.7487);
    float dx = uv.x - mouthCenter.x;
    float dy = uv.y - mouthCenter.y;

    // Anatomical lip corner curve strictly bounded inside the real lip corners
    float lipCornerDist = abs(dx) / 0.092;
    float lipProfile = pow(max(0.0, 1.0 - lipCornerDist * lipCornerDist), 1.65);

    // Anatomical lower jaw & chin zone
    float jawHoriz = smoothstep(0.22, 0.03, abs(dx));

    // Dynamic lip corner spread ("ee / s") vs rounding/pucker ("oo / oh")
    float cornerBand = smoothstep(0.075, 0.008, abs(dy)) * smoothstep(0.015, 0.050, abs(dx)) * smoothstep(0.135, 0.068, abs(dx));
    uv.x -= sign(dx) * uMouthSpread * 0.016 * cornerBand;

    // Natural jaw opening & upper lip arch driven cleanly by vocal F1/RMS energy
    float jawDrop = uJawOpen * 0.068;
    float upperLift = uJawOpen * 0.016;
    float upperBoundary = mouthCenter.y - upperLift * lipProfile;
    float lowerBoundary = mouthCenter.y + jawDrop * lipProfile;

    float inMouthGap = 0.0;
    float toothReflect = 0.0;
    float lipEdgeAO = 0.0;

    if (uJawOpen > 0.015 && lipProfile > 0.025 && uv.y >= upperBoundary && uv.y <= lowerBoundary) {
      float gapSpan = max(0.001, lowerBoundary - upperBoundary);
      float tGap = (uv.y - upperBoundary) / gapSpan;
      float edgeSoft = smoothstep(0.0, 0.14, tGap) * smoothstep(1.0, 0.85, tGap) * smoothstep(0.025, 0.24, lipProfile);
      inMouthGap = edgeSoft;
      // Subtle realistic upper teeth / inner lip specular highlight when mouth parts
      toothReflect = smoothstep(0.20, 0.65, uJawOpen)
        * exp(-pow((tGap - 0.25) / 0.13, 2.0))
        * smoothstep(0.068, 0.012, abs(dx))
        * 0.36;
    } else if (uv.y > lowerBoundary) {
      float lowerFalloff = jawHoriz * smoothstep(lowerBoundary - 0.006, lowerBoundary + 0.036, uv.y) * smoothstep(0.995, 0.78, uv.y);
      float rimProximity = smoothstep(0.24, 0.0, uv.y - lowerBoundary);
      float localDrop = jawDrop * lipProfile * rimProximity + jawDrop * 0.52 * lowerFalloff;
      uv.y -= min(uv.y - mouthCenter.y, localDrop);
      lipEdgeAO = smoothstep(0.014, 0.0, uv.y - lowerBoundary) * lipProfile * smoothstep(0.05, 0.5, uJawOpen) * 0.22;
    } else if (uv.y < upperBoundary && uv.y > mouthCenter.y - 0.105) {
      float upProximity = smoothstep(0.105, 0.0, upperBoundary - uv.y);
      uv.y += upperLift * lipProfile * upProximity * 0.85;
    }

    vec2 safeUv = clamp(uv, vec2(0.002), vec2(0.998));
    vec4 texColor = texture2D(uTexture, safeUv);

    if (inMouthGap > 0.005) {
      vec3 cavityColor = vec3(0.025, 0.030, 0.048);
      cavityColor += vec3(0.78, 0.85, 0.96) * toothReflect;
      texColor.rgb = mix(texColor.rgb, cavityColor, clamp(inMouthGap * 0.98, 0.0, 0.98));
    } else if (lipEdgeAO > 0.001) {
      texColor.rgb *= (1.0 - lipEdgeAO);
    }

    texColor.rgb *= (1.0 - blinkShadow);

    // Vibrant cybernetic iris focus + live vocal cadence luminescence
    float irisBoost = irisMask * (1.0 - uBlink) * (0.16 * uEyeGlow + 0.32 * uSpeechEnergy);
    texColor.rgb += vec3(0.10, 0.48, 0.82) * irisBoost;

    gl_FragColor = texColor;
  }
`;

export const NexusTalkingFaceCanvas: React.FC<NexusTalkingFaceCanvasProps> = ({
  imageUrl,
  alt,
  status,
  metricsRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusRef = useRef(status);
  const [frameReady, setFrameReady] = React.useState(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    setFrameReady(false);
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let disposed = false;
    let rafId = 0;

    // Load portrait image cleanly
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageUrl;

    // Initialize WebGL context (fallback cleanly to 2D canvas if WebGL is unavailable)
    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    const ctx2d = gl ? null : canvas.getContext('2d');

    let program: WebGLProgram | null = null;
    let texture: WebGLTexture | null = null;
    let buffer: WebGLBuffer | null = null;
    let imageReady = false;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(rect.width * dpr));
      const h = Math.max(320, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(container);
    resizeCanvas();

    const compileShader = (type: number, source: string): WebGLShader | null => {
      if (!gl) return null;
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    if (gl) {
      const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            program = null;
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }

      if (program) {
        gl.useProgram(program);
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const posLoc = gl.getAttribLocation(program, 'aPosition');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      }
    }

    img.onload = () => {
      if (disposed) return;
      imageReady = true;
      if (gl && texture) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      }
      setFrameReady(true);
    };

    // Organic facial dynamics & smoothing state
    let jawCur = 0;
    let spreadCur = 0;
    let cheekCur = 0;
    let blinkCur = 0;
    let headPitchCur = 0;
    let headYawCur = 0;
    let headRollCur = 0;
    let eyeGlowCur = 0;
    let speechEnergyCur = 0;
    let nextBlinkAt = performance.now() + 2600;
    let blinkPhaseStart = -1;

    const renderFrame = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(renderFrame);
      if (!imageReady) return;

      const t = now * 0.001;
      const m = metricsRef.current;
      const liveState = statusRef.current;

      // Responsive fast attack / smooth natural closing for vowel-driven jaw aperture
      const boostedVowel = m.vowelEnergy > 0.04 ? Math.min(1, Math.pow(m.vowelEnergy, 0.68) * 1.24) : 0;
      const targetJaw = m.isSpeaking ? boostedVowel : 0;
      const jawRate = targetJaw > jawCur ? 0.64 : 0.34;
      jawCur += (targetJaw - jawCur) * jawRate;

      const targetSpread = m.isSpeaking ? Math.max(-1, Math.min(1, m.lipSpread * 1.15)) : 0;
      spreadCur += (targetSpread - spreadCur) * 0.38;

      const targetCheek = m.isSpeaking ? Math.min(1, m.amplitude * 1.05) : m.listeningLevel * 0.4;
      cheekCur += (targetCheek - cheekCur) * 0.22;

      const targetEnergy = m.isSpeaking ? Math.min(1, m.amplitude * 1.15) : 0;
      speechEnergyCur += (targetEnergy - speechEnergyCur) * 0.32;

      // Natural autonomous human blinking every 2.8-5.4 seconds
      if (now >= nextBlinkAt && blinkPhaseStart < 0) {
        blinkPhaseStart = now;
      }
      if (blinkPhaseStart >= 0) {
        const elapsed = now - blinkPhaseStart;
        const blinkDur = 210;
        if (elapsed >= blinkDur) {
          blinkCur = 0;
          blinkPhaseStart = -1;
          nextBlinkAt = now + 2800 + Math.random() * 2600;
        } else {
          blinkCur = Math.sin((elapsed / blinkDur) * Math.PI);
        }
      } else {
        blinkCur = 0;
      }

      // Keep AI robot head completely stationary while keeping mouth/lips, eyes, and cheek articulation active
      headPitchCur = 0;
      headYawCur = 0;
      headRollCur = 0;

      const breathY = 0;
      const gazeX = Math.sin(t * 0.72) * 0.45 + Math.sin(t * 2.3) * 0.18;
      const gazeY = Math.cos(t * 0.91) * 0.25;

      const targetGlow = liveState === 'live' ? 0.4 + speechEnergyCur * 0.75 : 0.14;
      eyeGlowCur += (targetGlow - eyeGlowCur) * 0.16;

      if (gl && program) {
        gl.useProgram(program);
        gl.uniform2f(gl.getUniformLocation(program, 'uResolution'), canvas.width, canvas.height);
        gl.uniform2f(gl.getUniformLocation(program, 'uImageSize'), img.naturalWidth || 1344, img.naturalHeight || 756);
        gl.uniform1f(gl.getUniformLocation(program, 'uJawOpen'), jawCur);
        gl.uniform1f(gl.getUniformLocation(program, 'uMouthSpread'), spreadCur);
        gl.uniform1f(gl.getUniformLocation(program, 'uBlink'), blinkCur);
        gl.uniform1f(gl.getUniformLocation(program, 'uCheekLift'), cheekCur);
        gl.uniform1f(gl.getUniformLocation(program, 'uHeadPitch'), 0);
        gl.uniform1f(gl.getUniformLocation(program, 'uHeadYaw'), 0);
        gl.uniform1f(gl.getUniformLocation(program, 'uHeadRoll'), 0);
        gl.uniform1f(gl.getUniformLocation(program, 'uBreathY'), 0);
        gl.uniform1f(gl.getUniformLocation(program, 'uEyeGlow'), eyeGlowCur);
        gl.uniform1f(gl.getUniformLocation(program, 'uGazeX'), gazeX);
        gl.uniform1f(gl.getUniformLocation(program, 'uGazeY'), gazeY);
        gl.uniform1f(gl.getUniformLocation(program, 'uSpeechEnergy'), speechEnergyCur);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        const cw = canvas.width;
        const ch = canvas.height;
        const iw = img.naturalWidth || 1344;
        const ih = img.naturalHeight || 756;
        const scale = Math.max(cw / iw, ch / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = (cw - dw) * 0.5;
        const dy = (ch - dh) * 0.5;

        ctx2d.clearRect(0, 0, cw, ch);
        ctx2d.save();
        ctx2d.drawImage(img, dx, dy, dw, dh);

        if (jawCur > 0.02) {
          const dropPx = jawCur * dh * 0.068;
          const mouthY = dy + dh * 0.7487;
          ctx2d.fillStyle = 'rgba(10, 12, 18, 0.95)';
          ctx2d.beginPath();
          ctx2d.ellipse(dx + dw * 0.5, mouthY + dropPx * 0.42, dw * 0.075, Math.max(2, dropPx * 0.52), 0, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.drawImage(
            img,
            0, ih * 0.749, iw, ih * 0.251,
            dx, mouthY + dropPx, dw, dh * 0.251
          );
        }
        ctx2d.restore();
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      if (gl) {
        if (texture) gl.deleteTexture(texture);
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [imageUrl, metricsRef]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-slate-950 select-none">
      {/* Crisp static cover image underneath prevents any black flash during texture switch */}
      <img
        src={imageUrl}
        alt={alt}
        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
      />
      <canvas
        ref={canvasRef}
        aria-label={alt}
        className={`relative z-10 w-full h-full block transition-opacity duration-200 ${
          frameReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};
