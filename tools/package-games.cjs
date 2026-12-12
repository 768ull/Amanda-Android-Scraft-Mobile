const fs = require("node:fs");
const path = require("node:path");
const Packager = require("@turbowarp/packager");
const JSZip = require("@turbowarp/jszip");

const root = path.resolve(__dirname, "..");
const outputDir = path.join(root, "app", "src", "main", "assets", "games");
const projects = [
  { source: "Amandi the Adventurer mobile ripoff V 1.7 DEMO (1).sb3", output: "tape1.html", title: "Amandi - Tape 1 Demo 1.7" },
  { source: "Amandi the Adventurer mobile ripoff tape 2 (1).sb3", output: "tape2.html", title: "Amandi - Tape 2" },
  { source: "Amandi the Adventurer mobile ripoff tape 3 (1).sb3", output: "tape3.html", title: "Amandi - Tape 3" }
];

const customCss = `
  html, body {
    width: 100%;
    height: 100%;
    margin: 0;
    overflow: hidden;
    background: #280185;
  }
  #app { width: 100%; height: 100%; }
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

  /* VHS treatment for the game's original title/splash screen only.
     It is removed when the replacement Play button is pressed. */
  #amandi-vhs-title-overlay {
    position: fixed;
    inset: 0;
    z-index: 2147483645;
    pointer-events: none;
    overflow: hidden;
    opacity: .30;
    mix-blend-mode: screen;
    background:
      repeating-linear-gradient(to bottom,
        rgba(255,255,255,.11) 0px,
        rgba(255,255,255,.11) 1px,
        rgba(0,0,0,.12) 2px,
        transparent 4px);
  }
  #amandi-vhs-title-overlay::before {
    content: "";
    position: absolute;
    inset: -30%;
    opacity: .62;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 190px 126px;
    animation: amandi-vhs-grain .12s steps(2,end) infinite;
  }
  #amandi-vhs-title-overlay::after {
    content: "";
    position: absolute;
    left: -8%;
    width: 116%;
    height: 3px;
    top: 22%;
    opacity: .75;
    background: rgba(210,220,255,.8);
    box-shadow: 0 0 9px rgba(180,190,255,.8), 0 270px 5px rgba(190,205,255,.45);
    animation: amandi-vhs-tracking 2.8s linear infinite;
  }
  @keyframes amandi-vhs-grain {
    0% { transform: translate(0,0); }
    25% { transform: translate(-2%,1%); }
    50% { transform: translate(1%,-2%); }
    75% { transform: translate(2%,2%); }
    100% { transform: translate(-1%,-1%); }
  }
  @keyframes amandi-vhs-tracking {
    0% { transform: translateY(-30vh); opacity: .2; }
    45% { opacity: .75; }
    100% { transform: translateY(110vh); opacity: .25; }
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
    const overlay = document.createElement('div');
    overlay.id = 'amandi-vhs-title-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlay);
    window.amandiRemoveTitleStatic = () => {
      const current = document.getElementById('amandi-vhs-title-overlay');
      if (current) current.remove();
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
      if (window.amandiRemoveTitleStatic) window.amandiRemoveTitleStatic();
      const target = vm.runtime.getSpriteTargetByName('Sprite1');
      if (!target) return;
      target.setVisible(false);
      const threads = vm.runtime.startHats('event_whenthisspriteclicked', {}, target);
      if (threads && threads.length > 0) {
        button.disabled = true;
        button.remove();
      } else {
        console.error('[Amandi] Original Play click script could not be started.');
      }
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

async function prepareOriginalProject(sourceBytes, item) {
  const zip = await JSZip.loadAsync(sourceBytes);
  const projectFile = zip.file("project.json");
  if (!projectFile) throw new Error("Missing project.json in " + item.source);

  const project = JSON.parse(await projectFile.async("string"));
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
  // Expand the Scratch stage to the WebView's full edge-to-edge viewport,
  // avoiding 4:3 pillarboxing on ultrawide landscape phones.
  packager.options.resizeMode = "dynamic-resize";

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
