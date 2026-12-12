const fs = require("node:fs");
const path = require("node:path");
const Packager = require("@turbowarp/packager");
const JSZip = require("@turbowarp/jszip");
const NodeVM = require("node:vm");

const root = path.resolve(__dirname, "..");
const outputDir = path.join(root, "app", "src", "main", "assets", "games");
const projects = [
  { source: "Amandi the Adventurer mobile ripoff V 1.7 DEMO (1).sb3", output: "tape1.html", title: "Amandi - Tape 1 Demo 1.7" },
  { source: "Amandi the Adventurer mobile ripoff tape 2 (1).sb3", output: "tape2.html", title: "Amandi - Tape 2" },
  { source: "Amandi the Adventurer mobile ripoff tape 3 (1).sb3", output: "tape3.html", title: "Amandi - Tape 3" }
];

const customCss = `
  html, body {
    position: absolute !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    min-width: 100% !important;
    min-height: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: hidden !important;
    background: #280185 !important;
  }
  #app {
    position: absolute !important;
    inset: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    overflow: hidden !important;
    background: #280185 !important;
  }
  /* Let TurboWarp Scaffolding own .layers and renderer canvas geometry.
     Forcing their dimensions/backgrounds caused the blank-violet stage. */
  #app .root {
    width: 100% !important;
    height: 100% !important;
  }
  #launch { display: none !important; }

  /* Blue-violet VHS static while the local Scratch project is prepared. */
  #loading {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: #280185 !important;
    color: #ffffff;
  }
  #loading::before {
    content: "";
    position: absolute;
    inset: -35%;
    pointer-events: none;
    opacity: .42;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.72'/%3E%3C/svg%3E");
    background-size: 230px 154px;
    animation: amandi-vhs-noise .16s steps(2, end) infinite;
  }
  #loading::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      repeating-linear-gradient(to bottom,
        rgba(255,255,255,.055) 0px,
        rgba(255,255,255,.055) 1px,
        rgba(0,0,0,.13) 2px,
        transparent 4px),
      linear-gradient(to bottom,
        transparent 0%,
        rgba(132,145,255,.12) 48%,
        transparent 51%);
    background-size: 100% 4px, 100% 220%;
    animation: amandi-vhs-roll 1.7s linear infinite;
  }
  @keyframes amandi-vhs-noise {
    0% { transform: translate(0,0); }
    25% { transform: translate(-2%,1%); }
    50% { transform: translate(1%,-2%); }
    75% { transform: translate(2%,2%); }
    100% { transform: translate(-1%,-1%); }
  }
  @keyframes amandi-vhs-roll {
    from { background-position: 0 0, 0 -220%; }
    to { background-position: 0 0, 0 220%; }
  }

  /* Full-screen overlay for the original title screen only.
     The shader is rendered in WebGL and removed when Play is pressed. */
  #amandi-vhs-title-overlay {
    position: fixed !important;
    inset: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    z-index: 2147483645 !important;
    display: block !important;
    border: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    pointer-events: none !important;
    opacity: .72;
    mix-blend-mode: screen;
    background: transparent !important;
  }

  /* Replacement for the original Scratch Play sprite: a floating circular control. */
  .amandi-external-play {
    position: fixed !important;
    z-index: 2147483647 !important;
    left: 12px !important;
    top: 10px !important;
    transform: none !important;
    width: 42px !important;
    height: 42px !important;
    min-width: 42px !important;
    min-height: 42px !important;
    margin: 0 !important;
    padding: 0 !important;
    display: grid !important;
    place-items: center !important;
    border: 1px solid rgba(155, 169, 190, .62) !important;
    border-radius: 50% !important;
    background: rgba(9, 13, 22, .88) !important;
    color: #fff !important;
    box-shadow: 0 2px 12px rgba(0,0,0,.55) !important;
    font: 700 19px/1 sans-serif !important;
    cursor: pointer !important;
    touch-action: manipulation !important;
    -webkit-tap-highlight-color: transparent !important;
    user-select: none !important;
    -webkit-user-select: none !important;
  }
  .amandi-external-play:active {
    background: rgba(48, 67, 100, .96) !important;
    transform: scale(.94) !important;
  }
`;

const customJs = `
(() => {
  const installTitleStatic = () => {
    if (document.getElementById('amandi-vhs-title-overlay')) return;

    const canvas = document.createElement('canvas');
    canvas.id = 'amandi-vhs-title-overlay';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('role', 'presentation');
    document.body.appendChild(canvas);

    let gl = null;
    let animationFrame = 0;
    let disposed = false;
    let resizeHandler = null;
    let visibilityHandler = null;

    let fallbackCanvas = null;
    let fallbackTimer = 0;
    const fallbackStatic = () => {
      // Some Android WebViews restrict a second WebGL context while Scratch
      // already owns one. Use a real animated 2D noise buffer in that case,
      // not a flat purple fallback.
      canvas.remove();
      fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.id = 'amandi-vhs-title-overlay';
      fallbackCanvas.setAttribute('aria-hidden', 'true');
      fallbackCanvas.style.cssText =
        'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483645;' +
        'display:block;pointer-events:none;opacity:.72;mix-blend-mode:screen;';
      document.body.appendChild(fallbackCanvas);
      const ctx = fallbackCanvas.getContext('2d', { alpha: true });
      if (!ctx) {
        fallbackCanvas.style.background =
          'repeating-linear-gradient(0deg,rgba(255,255,255,.17) 0 1px,transparent 2px 4px)';
        return;
      }
      const noiseWidth = 384;
      const noiseHeight = 216;
      fallbackCanvas.width = noiseWidth;
      fallbackCanvas.height = noiseHeight;
      const pixels = ctx.createImageData(noiseWidth, noiseHeight);
      let frame = 0;
      const drawNoise = () => {
        if (disposed || document.hidden) return;
        frame++;
        const data = pixels.data;
        for (let y = 0; y < noiseHeight; y++) {
          const rowSeed = Math.random();
          const tear = rowSeed > .988;
          for (let x = 0; x < noiseWidth; x++) {
            const i = (y * noiseWidth + x) * 4;
            const grain = Math.random();
            const speck = grain > .965;
            const base = grain > .72 ? 180 + Math.floor(grain * 75) : 35 + Math.floor(grain * 105);
            data[i] = Math.min(255, base + (speck ? 30 : 0));
            data[i + 1] = Math.min(255, Math.floor(base * .82) + (speck ? 38 : 0));
            data[i + 2] = Math.min(255, Math.floor(base * 1.12));
            data[i + 3] = Math.floor((speck ? 120 : 25 + grain * 58) * (tear ? 1.6 : 1));
          }
        }
        ctx.clearRect(0, 0, noiseWidth, noiseHeight);
        ctx.putImageData(pixels, 0, 0);
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = 'rgba(220,225,255,.30)';
        for (let n = 0; n < 5; n++) {
          if (Math.random() > .58) {
            const y = Math.random() * noiseHeight;
            const width = 12 + Math.random() * noiseWidth * .72;
            ctx.fillRect(Math.random() * (noiseWidth - width), y, width, 1 + Math.random() * 2);
          }
        }
        ctx.fillStyle = 'rgba(8,0,32,.17)';
        for (let y = 0; y < noiseHeight; y += 3) ctx.fillRect(0, y, noiseWidth, 1);
        ctx.globalCompositeOperation = 'source-over';
        fallbackTimer = window.setTimeout(drawNoise, 85);
      };
      drawNoise();
      visibilityHandler = () => {
        if (document.hidden) {
          if (fallbackTimer) window.clearTimeout(fallbackTimer);
          fallbackTimer = 0;
        } else if (!disposed && !fallbackTimer) {
          drawNoise();
        }
      };
      document.addEventListener('visibilitychange', visibilityHandler);
      window.amandiVhsWebGl = false;
    };

    try {
      gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false
      });
      if (!gl) throw new Error('WebGL is not available');

      const vertexSource = [
        'attribute vec2 aPosition;',
        'varying vec2 vUv;',
        'void main(){',
        '  vUv = (aPosition + 1.0) * 0.5;',
        '  gl_Position = vec4(aPosition, 0.0, 1.0);',
        '}'
      ].join('\\n');

      // A WebGL 1.0 port of the two-pass VHS reference shader:
      // colored tape snow, horizontal smear, scanlines, head-switching noise,
      // tracking tears and irregular white signal dropouts.
      const fragmentSource = [
        'precision highp float;',
        'varying vec2 vUv;',
        'uniform vec2 uResolution;',
        'uniform float uTime;',
        'float hash(vec2 p, float seed){',
        '  return fract(sin(dot(p + vec2(seed), vec2(12.9898,78.233))) * 43758.5453);',
        '}',
        'void main(){',
        '  float frame = floor(uTime * 22.0);',
        '  float row = floor(vUv.y * uResolution.y);',
        '  float rowNoise = hash(vec2(row, 3.0), frame);',
        '  float tear = step(0.988, hash(vec2(row, 19.0), frame + 5.0));',
        '  float jump = (hash(vec2(row, 37.0), frame) - 0.5) * 0.085 * tear;',
        '  vec2 uv = vec2(clamp(vUv.x + jump, 0.0, 1.0), vUv.y);',
        '  vec2 pixel = floor(uv * uResolution);',
        '  float coarse = hash(floor(pixel / 2.0), frame + 1.0);',
        '  float fine = hash(pixel, frame + 9.0);',
        '  float dust = step(0.955, fine);',
        '  float snow = smoothstep(0.70, 1.0, coarse) * 0.40 + dust * 0.85;',
        '  float chroma = hash(pixel + vec2(4.0, 1.0), frame + 14.0);',
        '  float streakSeed = hash(vec2(row, 71.0), frame + 2.0);',
        '  float streak = step(0.984, streakSeed) * (0.3 + 0.7 * hash(vec2(row, 93.0), frame));',
        '  float streakWidth = step(0.12, hash(vec2(row, 101.0), frame + 3.0));',
        '  float scan = 0.90 + 0.10 * sin(vUv.y * uResolution.y * 3.14159265);',
        '  float bottomBand = 1.0 - smoothstep(0.025, 0.13, vUv.y);',
        '  float headSwitch = step(0.976, hash(vec2(row, 131.0), frame + 11.0)) * bottomBand;',
        '  float rollingBar = 1.0 - smoothstep(0.0, 0.009, abs(vUv.y - fract(uTime * 0.17)));',
        '  float fineGrain = (hash(pixel * 1.7, frame + 31.0) - 0.5) * 0.18;',
        '  vec3 chromaticSnow = vec3(0.62 + 0.25 * chroma, 0.48 + 0.28 * fine, 0.95);',
        '  vec3 noiseColor = chromaticSnow * (snow + fineGrain);',
        '  noiseColor += vec3(0.82, 0.86, 1.0) * streak * streakWidth;',
        '  noiseColor += vec3(0.30, 0.23, 0.65) * (headSwitch * 0.9 + rollingBar * 0.28);',
        '  float alpha = 0.13 + snow * 0.32 + streak * 0.42 + headSwitch * 0.20 + rollingBar * 0.11;',
        '  alpha *= scan;',
        '  gl_FragColor = vec4(clamp(noiseColor, 0.0, 1.0), clamp(alpha, 0.0, 0.68));',
        '}'
      ].join('\\n');

      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          const message = gl.getShaderInfoLog(shader) || 'unknown shader error';
          gl.deleteShader(shader);
          throw new Error(message);
        }
        return shader;
      };

      const vertex = compile(gl.VERTEX_SHADER, vertexSource);
      const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
      const program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'VHS shader link failed');
      }
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 1, -1, -1, 1, 1, 1
      ]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'aPosition');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      const resolutionLocation = gl.getUniformLocation(program, 'uResolution');
      const timeLocation = gl.getUniformLocation(program, 'uTime');
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      const resize = () => {
        if (disposed) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const width = Math.max(1, Math.min(1920, Math.floor(window.innerWidth * dpr)));
        const height = Math.max(1, Math.min(1080, Math.floor(window.innerHeight * dpr)));
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        gl.useProgram(program);
        gl.uniform2f(resolutionLocation, width, height);
      };

      const draw = (now) => {
        if (disposed || document.hidden) return;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform1f(timeLocation, now / 1000.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        animationFrame = window.requestAnimationFrame(draw);
      };

      resizeHandler = resize;
      visibilityHandler = () => {
        if (disposed) return;
        if (document.hidden) {
          if (animationFrame) window.cancelAnimationFrame(animationFrame);
          animationFrame = 0;
        } else if (!animationFrame) {
          animationFrame = window.requestAnimationFrame(draw);
        }
      };
      window.addEventListener('resize', resizeHandler, { passive: true });
      document.addEventListener('visibilitychange', visibilityHandler);
      resize();
      animationFrame = window.requestAnimationFrame(draw);
      window.amandiVhsWebGl = true;
    } catch (error) {
      console.warn('[Amandi] Falling back to CSS VHS static:', error);
      fallbackStatic();
    }

    window.amandiRemoveTitleStatic = () => {
      disposed = true;
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
      const current = document.getElementById('amandi-vhs-title-overlay');
      if (current) current.remove();
      if (fallbackCanvas) {
        fallbackCanvas.width = 1;
        fallbackCanvas.height = 1;
        fallbackCanvas = null;
      }
      window.amandiVhsWebGl = false;
    };
  };

  const installAmandiPlay = () => {
    installTitleStatic();
    const playTarget = vm.runtime.getSpriteTargetByName('Sprite1');
    if (!playTarget) {
      console.error('[Amandi] Original Play sprite Sprite1 was not found.');
      if (window.AmandiAndroid && window.AmandiAndroid.onPlayerError) {
        window.AmandiAndroid.onPlayerError('Não foi possível localizar o botão Play original.');
      }
      return;
    }

    // The original Play sprite is hidden in the packaged project data.
    // Its original click script is preserved and triggered by this replacement.
    playTarget.setVisible(false);

    if (document.getElementById('amandi-external-play')) return;
    const button = document.createElement('button');
    button.id = 'amandi-external-play';
    button.className = 'amandi-external-play';
    button.type = 'button';
    button.setAttribute('aria-label', 'Play');
    button.title = 'Iniciar a fita';
    button.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 4.8c0-.78.84-1.26 1.5-.85l10.4 6.2a1 1 0 010 1.7L8.5 18.05c-.66.4-1.5-.07-1.5-.85z" fill="currentColor"/></svg>';

    button.addEventListener('click', () => {
      if (button.disabled) return;
      const target = vm.runtime.getSpriteTargetByName('Sprite1');
      if (!target) {
        if (window.AmandiAndroid && window.AmandiAndroid.onPlayerError) {
          window.AmandiAndroid.onPlayerError('O botão Play original não foi encontrado nesta fita.');
        }
        return;
      }

      // Let the original click script change Start, broadcast "Menu glich",
      // and hide Sprite1 itself, in its original order.
      const stage = vm.runtime.getTargetForStage();
      const initialBackdrop = stage && stage.currentCostume;
      const threads = vm.runtime.startHats('event_whenthisspriteclicked', {}, target);
      if (!threads || threads.length === 0) {
        console.error('[Amandi] Original Play click script did not start.');
        if (window.AmandiAndroid && window.AmandiAndroid.onPlayerError) {
          window.AmandiAndroid.onPlayerError('Não foi possível iniciar a fita. Tente tocar novamente.');
        }
        return;
      }

      button.disabled = true;
      button.style.opacity = '.62';
      button.setAttribute('aria-label', 'Iniciando a fita');
      const deadline = performance.now() + 10000;
      const waitForOriginalTransition = () => {
        const currentStage = vm.runtime.getTargetForStage();
        if (currentStage && currentStage.currentCostume !== initialBackdrop) {
          // Remove title-only static after the original game changes its scene.
          if (window.amandiRemoveTitleStatic) window.amandiRemoveTitleStatic();
          button.remove();
          return;
        }
        if (performance.now() >= deadline) {
          // Leave a usable Play control instead of stranding the player on a
          // blank violet screen when the original transition did not happen.
          button.disabled = false;
          button.style.opacity = '1';
          button.setAttribute('aria-label', 'Play');
          console.warn('[Amandi] No original backdrop transition detected after Play.');
          return;
        }
        window.setTimeout(waitForOriginalTransition, 60);
      };
      window.setTimeout(waitForOriginalTransition, 60);
    });

    document.body.appendChild(button);
    // Let the packager hide its loading layer before removing the native VHS cover.
    setTimeout(() => {
      if (window.AmandiAndroid && window.AmandiAndroid.onPlayerReady) {
        window.AmandiAndroid.onPlayerReady();
      }
    }, 180);
  };

  vm.runtime.on('PROJECT_LOADED', installAmandiPlay);

  // Suspend the same Web Audio context used by Scratch while Android is in
  // the background. Resume only if this app suspended it, preserving the
  // playback position and preventing sound from continuing outside the app.
  let amandiAudioWasRunning = false;
  const amandiPausedMedia = new Set();
  const getAmandiAudioContext = () => {
    const engine = window.scaffolding && window.scaffolding.audioEngine;
    return engine && engine.audioContext;
  };

  window.amandiPauseGameAudio = () => {
    const context = getAmandiAudioContext();
    if (context && context.state === 'running') {
      amandiAudioWasRunning = true;
      context.suspend().catch(error => console.warn('[Amandi] Audio suspend:', error));
    }
    document.querySelectorAll('audio, video').forEach(media => {
      if (!media.paused && !media.ended) {
        amandiPausedMedia.add(media);
        media.pause();
      }
    });
  };

  window.amandiResumeGameAudio = () => {
    const context = getAmandiAudioContext();
    if (amandiAudioWasRunning && context && context.state === 'suspended') {
      amandiAudioWasRunning = false;
      context.resume().catch(error => console.warn('[Amandi] Audio resume:', error));
    }
    amandiPausedMedia.forEach(media => {
      if (media.isConnected && media.paused && !media.ended) {
        const result = media.play();
        if (result && result.catch) result.catch(() => {});
      }
    });
    amandiPausedMedia.clear();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) window.amandiPauseGameAudio();
    else window.amandiResumeGameAudio();
  });
  window.addEventListener('pagehide', window.amandiPauseGameAudio);
  window.addEventListener('pageshow', window.amandiResumeGameAudio);
})();
`;

// Fail the packaging step early if the injected browser script contains a syntax error.
new NodeVM.Script(customJs, { filename: "amandi-player-custom.js" });


async function prepareOriginalProject(sourceBytes, item) {
  const zip = await JSZip.loadAsync(sourceBytes);
  const projectFile = zip.file("project.json");
  if (!projectFile) throw new Error("Missing project.json in " + item.source);

  const project = JSON.parse(await projectFile.async("string"));

  if (item.output === "tape1.html") {
    const inspectTargets = (project.targets || []).filter(target =>
      target.isStage || target.name === "Sprite1"
    );
    for (const target of inspectTargets) {
      const blocks = target.blocks || {};
      const scripts = [];
      for (const [hatId, hat] of Object.entries(blocks)) {
        if (!hat.topLevel) continue;
        let id = hatId;
        const chain = [];
        const visited = new Set();
        while (id && !visited.has(id)) {
          visited.add(id);
          const block = blocks[id];
          if (!block) break;
          const inputs = {};
          for (const [key, input] of Object.entries(block.inputs || {})) {
            const ids = Array.isArray(input) ? input.filter(v => typeof v === "string") : [];
            inputs[key] = ids.map(childId => blocks[childId]
              ? { opcode: blocks[childId].opcode, fields: blocks[childId].fields }
              : childId);
          }
          chain.push({ opcode: block.opcode, fields: block.fields, inputs });
          id = block.next;
        }
        scripts.push(chain);
      }
      console.log("ORIGINAL_FLOW " + target.name + ": " + JSON.stringify(scripts));
    }
  }
  const playTarget = (project.targets || []).find(target =>
    !target.isStage && target.name === "Sprite1"
  );
  if (!playTarget) {
    throw new Error("Original Play sprite Sprite1 was not found in " + item.source);
  }

  const blocks = playTarget.blocks || {};
  const clickHats = Object.values(blocks).filter(block =>
    block.opcode === "event_whenthisspriteclicked" && block.topLevel
  );
  if (clickHats.length !== 1) {
    throw new Error("Expected one original Play click script in " + item.source +
      ", found " + clickHats.length);
  }

  const flagHats = Object.values(blocks).filter(block =>
    block.opcode === "event_whenflagclicked" && block.topLevel
  );
  const showBlocks = [];
  for (const hat of flagHats) {
    let blockId = hat.next;
    const visited = new Set();
    while (blockId && !visited.has(blockId)) {
      visited.add(blockId);
      const block = blocks[blockId];
      if (!block) break;
      if (block.opcode === "looks_show") showBlocks.push(block);
      blockId = block.next;
    }
  }
  if (showBlocks.length !== 1) {
    throw new Error("Expected one original Play show block in a flag-start chain in " +
      item.source + ", found " + showBlocks.length);
  }

  // Keep the original click handler intact, but do not draw the old Play artwork.
  // The app's circular button calls this exact event hat through Scratch VM startHats().
  showBlocks[0].opcode = "looks_hide";
  zip.file("project.json", JSON.stringify(project));

  const preparedBytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });

  console.log("PREPARED " + item.source +
    ": hidden original Play artwork; preserved click script and Start/broadcast logic.");
  return preparedBytes;
}

async function packageProject(item) {
  const sourcePath = path.join(root, item.source);
  if (!fs.existsSync(sourcePath)) throw new Error("Project file not found: " + item.source);
  const sourceBytes = fs.readFileSync(sourcePath);
  console.log("Loading " + item.source + " (" + sourceBytes.length + " bytes)");

  const preparedBytes = await prepareOriginalProject(sourceBytes, item);
  const loadedProject = await Packager.loadProject(preparedBytes);
  const packager = new Packager.Packager();
  packager.project = loadedProject;
  packager.options.target = "html";
  packager.options.packagedRuntime = true;
  packager.options.app.windowTitle = item.title;
  packager.options.compiler.enabled = true;
  // Fill the complete landscape viewport. Stretch is intentional here:
  // the phone display is wider than the original 4:3 Scratch stage and the
  // Android collection must not leave side bars.
  packager.options.resizeMode = "stretch";

  // Start the game's original green-flag scripts automatically.
  // The original Play sprite is hidden, and its original click script is
  // activated only when the replacement circular Play control is tapped.
  packager.options.autoplay = true;
  packager.options.controls.greenFlag.enabled = false;

  // Keep a blue-violet VHS-static loading screen instead of the white flash.
  packager.options.loadingScreen.progressBar = false;
  packager.options.loadingScreen.text = "";
  packager.options.loadingScreen.image = null;
  packager.options.appearance.background = "#280185";
  packager.options.custom.css = customCss;
  packager.options.custom.js = customJs;

  const result = await packager.package();
  if (result.type !== "text/html") {
    throw new Error("Unexpected package type for " + item.source + ": " + result.type);
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, item.output);
  fs.writeFileSync(outputPath, Buffer.from(result.data));
  const bytes = fs.statSync(outputPath).size;
  if (bytes < 100000) throw new Error("Packaged player looks too small: " + item.output);
  const html = fs.readFileSync(outputPath, "utf8");
  for (const required of ["amandi-external-play", "event_whenthisspriteclicked", "#280185", "AmandiAndroid"]) {
    if (!html.includes(required)) throw new Error("Missing expected mobile control/loading feature " + required);
  }
  console.log("PACKAGED " + item.output + ": " + bytes + " bytes; custom Play and VHS loading verified.");
}

(async () => {
  for (const project of projects) await packageProject(project);
  console.log("All three Scratch projects were packaged with the original Play logic preserved.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
