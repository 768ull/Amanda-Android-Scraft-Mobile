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
  #app .root {
    width: 100% !important;
    height: 100% !important;
  }

  /* Replacement control for the original Scratch Play sprite.
     It is an Android-friendly floating circle at the same top edge as X. */
  .amandi-external-play {
    position: fixed !important;
    left: 12px !important;
    top: 10px !important;
    z-index: 2147483647 !important;
    width: 42px !important;
    height: 42px !important;
    min-width: 42px !important;
    min-height: 42px !important;
    margin: 0 !important;
    padding: 0 0 1px 3px !important;
    display: grid !important;
    place-items: center !important;
    box-sizing: border-box !important;
    border-radius: 50% !important;
    border: 1px solid rgba(127,137,154,.58) !important;
    background: rgba(9,13,22,.90) !important;
    color: #ffffff !important;
    font-family: Arial, sans-serif !important;
    font-size: 23px !important;
    line-height: 1 !important;
    font-weight: 700 !important;
    text-align: center !important;
    box-shadow: 0 2px 7px rgba(0,0,0,.36) !important;
    cursor: pointer !important;
    pointer-events: auto !important;
    touch-action: manipulation !important;
    -webkit-tap-highlight-color: transparent !important;
    user-select: none !important;
  }
  .amandi-external-play:active {
    transform: scale(.94) !important;
    background: rgba(48,67,100,.96) !important;
  }

  /* VHS noise belongs only to TurboWarp's temporary loading element. */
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
`;

const customJs = `
(() => {
  let playerReadySent = false;

  // Keep the Scratch click script, but replace only its artwork with a
  // circular button at the upper-left. The original script still performs
  // Start += 1, broadcasts Transision, and hides Sprite1 itself.
  const installExternalPlay = () => {
    if (document.getElementById('amandi-external-play')) return true;
    const target = vm.runtime.getSpriteTargetByName('Sprite1');
    if (!target) return false;

    // Hide the old in-game Play artwork; the click hat remains intact and is
    // invoked below through Scratch VM with the same target.
    target.setVisible(false);

    const button = document.createElement('button');
    button.id = 'amandi-external-play';
    button.className = 'amandi-external-play';
    button.type = 'button';
    button.setAttribute('aria-label', 'Play');
    button.setAttribute('title', 'Iniciar o jogo');
    button.innerHTML = '<span aria-hidden="true">▶</span>';

    button.addEventListener('click', () => {
      if (button.disabled) return;
      const threads = vm.runtime.startHats(
        'event_whenthisspriteclicked',
        {},
        target
      );

      if (!threads || threads.length === 0) {
        console.error('[Amandi] The original Scratch Play click script did not start.');
        button.disabled = false;
        return;
      }

      // The original Scratch script now takes over. The Android button is
      // removed only after it has successfully started that exact click hat.
      button.disabled = true;
      button.remove();
      console.info('[Amandi] Upper-left Play control started the original Scratch Play script.');
    });

    document.body.appendChild(button);
    return true;
  };

  // PROJECT_LOADED fires before TurboWarp Packager starts the green-flag
  // scripts. Wait until those original scripts have hidden the door and
  // initialized the tape/VCR before removing the Android loading cover.
  const waitForOriginalStartScripts = () => {
    const startedAt = performance.now();

    const poll = () => {
      if (playerReadySent) return;

      const stage = vm.runtime.getTargetForStage();
      const play = vm.runtime.getSpriteTargetByName('Sprite1');
      const tape = vm.runtime.getSpriteTargetByName('Tape 1');
      const player = vm.runtime.getSpriteTargetByName(' Tape Player');
      const door = vm.runtime.getSpriteTargetByName('door');

      // All three original projects set their Stage to costume index 2
      // (Menu / Menubackdrop9) on the green flag.
      const stageInitialised = !!stage && stage.currentCostume === 2;
      const playInitialised = !!play && play.visible === true;
      const tapeInitialised = !!tape && tape.visible === false;
      const playerInitialised = !!player && player.visible === false;
      const doorInitialised = !door || door.visible === false;
      const minimumCoverTimeElapsed = performance.now() - startedAt >= 900;

      if (stageInitialised && playInitialised && tapeInitialised &&
          playerInitialised && doorInitialised && minimumCoverTimeElapsed) {
        if (!installExternalPlay()) {
          window.setTimeout(poll, 50);
          return;
        }
        playerReadySent = true;
        if (window.AmandiAndroid && window.AmandiAndroid.onPlayerReady) {
          window.AmandiAndroid.onPlayerReady();
        }
        console.info('[Amandi] Original Scratch startup scripts completed; loading cover removed.');
        return;
      }

      // Fail-safe if an original project changes its initial sprite visibility.
      if (performance.now() - startedAt >= 12000) {
        playerReadySent = true;
        console.warn('[Amandi] Startup state timeout; releasing native loading cover.');
        if (window.AmandiAndroid && window.AmandiAndroid.onPlayerReady) {
          window.AmandiAndroid.onPlayerReady();
        }
        return;
      }
      window.setTimeout(poll, 50);
    };

    window.setTimeout(poll, 50);
  };

  vm.runtime.on('PROJECT_LOADED', waitForOriginalStartScripts);

  // Pause and resume the same Web Audio context used by Scratch while Android
  // is backgrounded and foregrounded.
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

// Validate injected JavaScript before packaging the three projects.
new NodeVM.Script(customJs, { filename: "amandi-player-custom.js" });

function findTopLevelHat(target, opcode, predicate = () => true) {
  return Object.values(target.blocks || {}).find(block =>
    block.topLevel && block.opcode === opcode && predicate(block)
  );
}

function findNextChain(target, startId) {
  const blocks = target.blocks || {};
  const found = [];
  const visited = new Set();
  let id = startId;
  while (id && !visited.has(id)) {
    visited.add(id);
    const block = blocks[id];
    if (!block) break;
    found.push(block);
    id = block.next;
  }
  return found;
}

function fieldValue(block, fieldName) {
  const value = block.fields && block.fields[fieldName];
  return Array.isArray(value) ? value[0] : value;
}

function broadcastValue(block) {
  const input = block.inputs && block.inputs.BROADCAST_INPUT;
  if (!Array.isArray(input)) return null;
  const nested = input[1];
  return Array.isArray(nested) ? nested[1] : null;
}

async function prepareOriginalProject(sourceBytes, item) {
  const zip = await JSZip.loadAsync(sourceBytes);
  const projectFile = zip.file("project.json");
  if (!projectFile) throw new Error("Missing project.json in " + item.source);

  const project = JSON.parse(await projectFile.async("string"));
  const targets = project.targets || [];
  const byName = new Map(targets.map(target => [target.name, target]));
  const stage = targets.find(target => target.isStage);
  const tape = byName.get("Tape 1");
  const player = byName.get(" Tape Player");
  const play = byName.get("Sprite1");

  if (!stage || !tape || !player || !play) {
    throw new Error("Required original Stage/Tape 1/Tape Player/Play sprites are missing in " + item.source);
  }

  const tapeClick = findTopLevelHat(tape, "event_whenthisspriteclicked");
  const playerClick = findTopLevelHat(player, "event_whenthisspriteclicked");
  const playClick = findTopLevelHat(play, "event_whenthisspriteclicked");
  if (!tapeClick || !playerClick || !playClick) {
    throw new Error("Original tape selection, VHS player or Play click script is missing in " + item.source);
  }

  const tapeChain = findNextChain(tape, tapeClick.next);
  const setsTapeSelection = tapeChain.some(block =>
    block.opcode === "data_changevariableby" &&
    fieldValue(block, "VARIABLE") === "Tape 1"
  );
  const hidesTapeAfterSelection = tapeChain.some(block => block.opcode === "looks_hide");
  if (!setsTapeSelection || !hidesTapeAfterSelection) {
    throw new Error("Original Tape 1 click mechanic is incomplete in " + item.source);
  }

  const playerBlocks = player.blocks || {};
  const playerChain = findNextChain(player, playerClick.next);
  const conditional = playerChain.find(block => block.opcode === "control_if");
  const yesTapeCostume = Object.values(playerBlocks).some(block =>
    block.opcode === "looks_costume" && fieldValue(block, "COSTUME") === "YesTape"
  );
  const checksTapeVariable = Object.values(playerBlocks).some(block =>
    block.opcode === "operator_equals" &&
    Array.isArray(block.inputs?.OPERAND1) &&
    Array.isArray(block.inputs.OPERAND1[1]) &&
    block.inputs.OPERAND1[1][1] === "Tape 1"
  );
  if (!conditional || !yesTapeCostume || !checksTapeVariable) {
    throw new Error("Original VHS player 'Tape 1' condition is incomplete in " + item.source);
  }

  const playChain = findNextChain(play, playClick.next);
  const originalTransition = playChain.some(block =>
    block.opcode === "event_broadcast" && broadcastValue(block) === "Transision"
  );
  if (!originalTransition) {
    throw new Error("Original Play -> Transision broadcast was changed in " + item.source);
  }

  // Tape 3's black door must remain hidden at startup and appear only at
  // the original 'At the store' scene. Do not alter either source script.
  const door = byName.get("door");
  if (door) {
    const doorFlag = findTopLevelHat(door, "event_whenflagclicked");
    const doorStore = findTopLevelHat(door, "event_whenbackdropswitchesto", block =>
      fieldValue(block, "BACKDROP") === "At the store"
    );
    const hiddenOnStart = findNextChain(door, doorFlag && doorFlag.next)
      .some(block => block.opcode === "looks_hide");
    const shownAtStore = findNextChain(door, doorStore && doorStore.next)
      .some(block => block.opcode === "looks_show");
    if (!hiddenOnStart || !shownAtStore) {
      throw new Error("Original door visibility rules changed in " + item.source);
    }
  }

  // Return the untouched original .sb3. No Sprite1, door, tape, VCR,
  // broadcast, backdrop or hitbox data is modified by the Android build.
  console.log("ORIGINAL GAMEPLAY VERIFIED " + item.source +
    ": Tape 1 click -> VHS player click preserved; Play -> Transision preserved; " +
    (door ? "door hidden until At the store" : "no door sprite in this tape") + ".");
  return sourceBytes;
}

async function packageProject(item) {
  const sourcePath = path.join(root, item.source);
  if (!fs.existsSync(sourcePath)) throw new Error("Project file not found: " + item.source);
  const sourceBytes = fs.readFileSync(sourcePath);
  console.log("Loading " + item.source + " (" + sourceBytes.length + " bytes)");

  const originalBytes = await prepareOriginalProject(sourceBytes, item);
  const loadedProject = await Packager.loadProject(originalBytes);
  const packager = new Packager.Packager();
  packager.project = loadedProject;
  packager.options.target = "html";
  packager.options.packagedRuntime = true;
  packager.options.app.windowTitle = item.title;
  packager.options.compiler.enabled = true;
  packager.options.resizeMode = "stretch";
  packager.options.autoplay = true;
  packager.options.controls.greenFlag.enabled = false;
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
  for (const required of ["#loading::before", "#loading::after", "Tape 1", "AmandiAndroid"]) {
    if (!html.includes(required)) throw new Error("Missing expected loading/game feature " + required);
  }
  if (html.includes("amandi-vhs-title-overlay")) {
    throw new Error("An extra static overlay was found inside the original game in " + item.output);
  }
  for (const required of ["amandi-external-play", "startHats", "event_whenthisspriteclicked"]) {
    if (!html.includes(required)) throw new Error("Missing upper-left Play replacement in " + item.output);
  }
  console.log("PACKAGED " + item.output + ": " + bytes +
    " bytes; upper-left Play replacement calls original Scratch click script; tape/VHS preserved; static is loading-only.");
}

(async () => {
  for (const project of projects) await packageProject(project);
  console.log("All three original Scratch projects packaged without rewriting gameplay or adding an in-game Play button.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
