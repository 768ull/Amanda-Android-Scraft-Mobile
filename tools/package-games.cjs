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
    visibility: hidden !important;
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
  const installAmandiPlay = () => {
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
          // The Android loading overlay was already removed when the project became ready.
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
    }, 420);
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

  // The supplied .sb3 files have two empty event_broadcast inputs in Sprite1:
  // the Play click never sends "Menu glich", and the MainRoom transition never
  // sends "MainRoom Items appear". Resolve both messages by reusing the IDs
  // from the receiver hats already present in the same original project.
  const broadcastReceivers = new Map();
  for (const target of (project.targets || [])) {
    for (const [id, block] of Object.entries(target.blocks || {})) {
      if (block.opcode !== "event_whenbroadcastreceived") continue;
      const field = block.fields && block.fields.BROADCAST_OPTION;
      if (field && field[0] && field[1]) broadcastReceivers.set(field[0], field[1]);
    }
  }

  const clickBlock = clickHats[0];
  const scriptChain = [];
  let chainId = clickBlock.next;
  const chainVisited = new Set();
  while (chainId && !chainVisited.has(chainId)) {
    chainVisited.add(chainId);
    const block = blocks[chainId];
    if (!block) break;
    scriptChain.push({ id: chainId, block });
    chainId = block.next;
  }
  const broadcastBlocks = scriptChain.filter(entry => entry.block.opcode === "event_broadcast");
  if (broadcastBlocks.length !== 1) {
    throw new Error("Expected one broadcast in the original Play click chain in " +
      item.source + ", found " + broadcastBlocks.length);
  }

  const menuGlichId = broadcastReceivers.get("Menu glich");
  if (!menuGlichId) {
    throw new Error("Original project has no 'Menu glich' receiver in " + item.source);
  }

  const menuGlichMenuId = "amandi_menu_glich_" + item.output.replace(/[^a-z0-9]/gi, "_");
  blocks[menuGlichMenuId] = {
    opcode: "event_broadcast_menu",
    next: null,
    parent: broadcastBlocks[0].id,
    inputs: {},
    fields: { BROADCAST_OPTION: ["Menu glich", menuGlichId] },
    shadow: true,
    topLevel: false
  };
  broadcastBlocks[0].block.inputs = broadcastBlocks[0].block.inputs || {};
  broadcastBlocks[0].block.inputs.BROADCAST_INPUT = [1, menuGlichMenuId];
  console.log("REPAIRED ORIGINAL PLAY BROADCAST: Menu glich");

  const menuGlichHat = Object.values(blocks).find(block =>
    block.opcode === "event_whenbroadcastreceived" &&
    block.fields?.BROADCAST_OPTION?.[0] === "Menu glich"
  );
  if (!menuGlichHat) throw new Error("Menu glich receiver script not found in " + item.source);

  let transitionBlockId = menuGlichHat.next;
  const transitionVisited = new Set();
  let mainRoomBackdropBlock = null;
  let followupBroadcast = null;
  while (transitionBlockId && !transitionVisited.has(transitionBlockId)) {
    transitionVisited.add(transitionBlockId);
    const block = blocks[transitionBlockId];
    if (!block) break;
    if (block.opcode === "looks_switchbackdropto") {
      const input = block.inputs?.BACKDROP;
      const childId = Array.isArray(input) ? input.find(value => typeof value === "string") : null;
      const child = childId && blocks[childId];
      const name = child?.fields?.BACKDROP?.[0] || block.fields?.BACKDROP?.[0];
      if (name === "MainRoom") mainRoomBackdropBlock = block;
    }
    if (block.opcode === "event_broadcast") followupBroadcast = { id: transitionBlockId, block };
    transitionBlockId = block.next;
  }
  if (!mainRoomBackdropBlock || !followupBroadcast) {
    throw new Error("Could not locate the original MainRoom transition and follow-up broadcast in " + item.source);
  }

  const itemsAppearId = broadcastReceivers.get("MainRoom Items appear");
  if (!itemsAppearId) {
    throw new Error("Original project has no 'MainRoom Items appear' receivers in " + item.source);
  }
  const itemsAppearMenuId = "amandi_mainroom_items_" + item.output.replace(/[^a-z0-9]/gi, "_");
  blocks[itemsAppearMenuId] = {
    opcode: "event_broadcast_menu",
    next: null,
    parent: followupBroadcast.id,
    inputs: {},
    fields: { BROADCAST_OPTION: ["MainRoom Items appear", itemsAppearId] },
    shadow: true,
    topLevel: false
  };
  followupBroadcast.block.inputs = followupBroadcast.block.inputs || {};
  followupBroadcast.block.inputs.BROADCAST_INPUT = [1, itemsAppearMenuId];
  console.log("REPAIRED ORIGINAL ROOM BROADCAST: MainRoom Items appear");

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
