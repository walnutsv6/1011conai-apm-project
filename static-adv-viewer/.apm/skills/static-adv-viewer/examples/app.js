(() => {
  const BASE_W = 1280;
  const BASE_H = 720;

  // Asset path resolvers (customize per project)
  const resolveBg = (name) => `./assets/bg/${name}.png`;
  const resolveImg = (name) => `./assets/img/${name}.png`;
  const resolveVoice = (name) => `./assets/voice/${name}.ogg`;

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const stageContainer = document.getElementById("stage-container");
  const msgWindow = document.getElementById("msg-window");
  const msgSpeaker = document.getElementById("msg-speaker");
  const msgText = document.getElementById("msg-text");
  const transBadge = document.getElementById("trans-badge");
  const statusText = document.getElementById("status-text");

  const selScene = document.getElementById("sel-scene");
  const selChapter = document.getElementById("sel-chapter");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnSkipTrans = document.getElementById("btn-skip-trans");
  const btnOpenCg = document.getElementById("btn-open-cg");
  const btnOpenCgFloat = document.getElementById("btn-open-cg-float");
  const btnToggleMsg = document.getElementById("btn-toggle-msg");
  const btnVoiceToggle = document.getElementById("btn-voice-toggle");
  const voiceVolumeSlider = document.getElementById("voice-volume");
  const btnVoiceReplay = document.getElementById("btn-voice-replay");

  const imageViewerEl = document.getElementById("image-viewer");
  const imageViewerBar = document.getElementById("image-viewer-bar");
  const ivFit = document.getElementById("iv-fit");
  const iv100 = document.getElementById("iv-100");
  const iv150 = document.getElementById("iv-150");
  const ivClose = document.getElementById("iv-close");

  // Split chapter loader (file:// safe dynamic <script> loader + cache)
  const chapterCache = new Map();
  const pendingLoads = new Map();
  let loadToken = 0;

  function chapterKey(sceneId, chapterId) {
    return `${sceneId}::${chapterId}`;
  }

  window.ADV_REGISTER_CHAPTER = (sceneId, chapterId, steps) => {
    chapterCache.set(chapterKey(sceneId, chapterId), Array.isArray(steps) ? steps : []);
  };

  function loadChapterSteps(sceneMeta, chapterMeta) {
    const key = chapterKey(sceneMeta.id, chapterMeta.id);
    if (chapterCache.has(key)) return Promise.resolve(chapterCache.get(key));
    if (Array.isArray(chapterMeta.steps)) {
      chapterCache.set(key, chapterMeta.steps);
      return Promise.resolve(chapterMeta.steps);
    }
    if (pendingLoads.has(key)) return pendingLoads.get(key);

    const promise = new Promise((resolve, reject) => {
      if (!chapterMeta.file) {
        resolve([]);
        return;
      }
      const script = document.createElement("script");
      script.src = chapterMeta.file;
      script.onload = () => {
        pendingLoads.delete(key);
        resolve(chapterCache.get(key) || []);
      };
      script.onerror = () => {
        pendingLoads.delete(key);
        reject(new Error(`Failed to load chapter file: ${chapterMeta.file}`));
      };
      document.head.appendChild(script);
    });

    pendingLoads.set(key, promise);
    return promise;
  }

  // Image cache
  const imgCache = new Map();
  function getImage(src) {
    if (imgCache.has(src)) return imgCache.get(src);
    const im = new Image();
    im.src = src;
    imgCache.set(src, im);
    return im;
  }
  const getPic = (name) => getImage(resolveImg(name));
  const getBg = (name) => getImage(resolveBg(name));

  // Voice controller
  let voiceEnabled = true;
  let voiceVolume = 0.9;
  let currentVoiceAudio = null;

  function stopVoice() {
    if (currentVoiceAudio) {
      currentVoiceAudio.pause();
      currentVoiceAudio.currentTime = 0;
      currentVoiceAudio = null;
    }
  }

  function playVoice(voiceName) {
    stopVoice();
    if (!voiceEnabled || !voiceName) return;
    const audio = new Audio(resolveVoice(voiceName));
    audio.volume = voiceVolume;
    currentVoiceAudio = audio;
    audio.play().catch(() => {});
  }

  // Responsive fixed-resolution scaling
  function resizeStage() {
    const wrap = document.getElementById("viewport-wrap");
    const scale = Math.min((wrap.clientWidth - 16) / BASE_W, (wrap.clientHeight - 16) / BASE_H, 1);
    stageContainer.style.transform = `scale(${scale})`;
  }
  window.addEventListener("resize", resizeStage);
  resizeStage();

  // App state
  const manifest = window.ADV_MANIFEST || [];
  let currentSceneIdx = 0;
  let currentChapterIdx = 0;
  let currentStepIdx = 0;
  let currentSteps = [];
  let hideMsgWindow = false;
  let frameCount = 0;

  // Typewriter state
  let fullText = "";
  let shownChars = 0;
  let stepStartFrame = 0;

  // Black fade state
  let blackFade = { active: false, alpha: 0, target: 0, speed: 0.08, onDone: null };
  function fadeTo(targetAlpha, speed, onDone) {
    blackFade = { active: true, alpha: blackFade.alpha, target: targetAlpha, speed, onDone };
  }
  function transitionWithBlackFade(midAction) {
    fadeTo(1, 0.1, () => {
      midAction();
      fadeTo(0, 0.08, null);
    });
  }

  // Phase-driven transition state
  let transState = null;

  // Large image viewer state
  const viewer = {
    active: false,
    imgName: null,
    bg: null,
    scale: 1.0,
    offsetX: 0,
    offsetY: 0,
    isStandaloneStep: false,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
  };

  function getFitScale() {
    const im = viewer.imgName ? getPic(viewer.imgName) : null;
    if (!im || !im.naturalWidth || !im.naturalHeight) return 1.0;
    return Math.min(BASE_W / im.naturalWidth, BASE_H / im.naturalHeight);
  }

  function clampViewerOffsets() {
    const im = viewer.imgName ? getPic(viewer.imgName) : null;
    const iw = (im && im.naturalWidth ? im.naturalWidth : BASE_W) * viewer.scale;
    const ih = (im && im.naturalHeight ? im.naturalHeight : BASE_H) * viewer.scale;
    viewer.offsetX = iw <= BASE_W
      ? (BASE_W - iw) * 0.5
      : Math.min(0, Math.max(BASE_W - iw, viewer.offsetX));
    viewer.offsetY = ih <= BASE_H
      ? (BASE_H - ih) * 0.5
      : Math.min(0, Math.max(BASE_H - ih, viewer.offsetY));
  }

  function setViewerScale(newScale) {
    const prevScale = viewer.scale;
    const centerImgX = (BASE_W / 2 - viewer.offsetX) / prevScale;
    const centerImgY = (BASE_H / 2 - viewer.offsetY) / prevScale;
    viewer.scale = newScale;
    viewer.offsetX = BASE_W / 2 - centerImgX * newScale;
    viewer.offsetY = BASE_H / 2 - centerImgY * newScale;
    clampViewerOffsets();
    const fit = getFitScale();
    ivFit.classList.toggle("primary", Math.abs(newScale - fit) < 0.02);
    iv100.classList.toggle("primary", Math.abs(newScale - 1.0) < 0.02);
    iv150.classList.toggle("primary", Math.abs(newScale - 1.5) < 0.02);
  }

  function openImageViewer(imgName, bg, isStandaloneStep = false) {
    viewer.active = true;
    viewer.imgName = imgName;
    viewer.bg = bg || null;
    viewer.isStandaloneStep = isStandaloneStep;
    viewer.scale = 1.0;
    viewer.offsetX = 0;
    viewer.offsetY = 0;
    getPic(imgName);
    clampViewerOffsets();
    ivFit.classList.remove("primary");
    iv100.classList.add("primary");
    iv150.classList.remove("primary");
    ivClose.textContent = isStandaloneStep ? "▶ 次へ進む" : "✕ 会話に戻る";
    imageViewerEl.classList.add("visible");
    msgWindow.classList.remove("visible");
    btnOpenCgFloat.classList.remove("visible");
    transBadge.classList.remove("visible");
  }

  function closeImageViewer() {
    if (!viewer.active) return;
    const wasStandalone = viewer.isStandaloneStep;
    viewer.active = false;
    viewer.dragging = false;
    imageViewerEl.classList.remove("visible", "dragging");
    if (wasStandalone) {
      finishTransitionAndNext();
    } else {
      const step = getCurrentStep();
      if (step && step.type === "msg") {
        msgWindow.classList.toggle("visible", !hideMsgWindow);
        updateCgButtonVisibility(step);
      }
    }
  }

  function updateCgButtonVisibility(step) {
    const hasCg = !!(step && step.type === "msg" && step.cgImage && !viewer.active);
    btnOpenCg.style.display = hasCg ? "inline-block" : "none";
    btnOpenCgFloat.classList.toggle("visible", hasCg && !hideMsgWindow);
  }

  // Dropdowns
  function populateDropdowns() {
    selScene.innerHTML = "";
    manifest.forEach((sc, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = sc.name;
      selScene.appendChild(opt);
    });
    updateChapterDropdown();
  }

  function updateChapterDropdown() {
    const sc = manifest[currentSceneIdx];
    selChapter.innerHTML = "";
    if (!sc) return;
    sc.chapters.forEach((ch, idx) => {
      const opt = document.createElement("option");
      opt.value = idx;
      opt.textContent = ch.title;
      selChapter.appendChild(opt);
    });
    selScene.value = currentSceneIdx;
    selChapter.value = currentChapterIdx;
  }

  async function openChapter(sceneIdx, chapterIdx = 0, stepTarget = 0, useBlackFade = false) {
    const sc = manifest[sceneIdx];
    const ch = sc && sc.chapters[chapterIdx];
    if (!sc || !ch) {
      currentSteps = [];
      loadCurrentStep();
      return;
    }

    const token = ++loadToken;
    statusText.textContent = `${sc.name} / ${ch.title} を読み込み中...`;

    try {
      const steps = await loadChapterSteps(sc, ch);
      if (token !== loadToken) return;

      const applyChapter = () => {
        currentSceneIdx = sceneIdx;
        currentChapterIdx = chapterIdx;
        currentSteps = steps;
        currentStepIdx = stepTarget === "last"
          ? Math.max(0, steps.length - 1)
          : Math.min(stepTarget, Math.max(0, steps.length - 1));
        updateChapterDropdown();
        loadCurrentStep();
      };

      if (useBlackFade) transitionWithBlackFade(applyChapter);
      else applyChapter();
    } catch (err) {
      if (token !== loadToken) return;
      statusText.textContent = `読み込みエラー: ${ch.file}`;
      console.error(err);
    }
  }

  function getCurrentStep() {
    return currentSteps[currentStepIdx] || null;
  }

  function escapeHtml(text) {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function loadCurrentStep() {
    const sc = manifest[currentSceneIdx];
    const ch = sc && sc.chapters[currentChapterIdx];
    const step = getCurrentStep();

    stepStartFrame = frameCount;
    transState = null;
    viewer.active = false;
    imageViewerEl.classList.remove("visible", "dragging");
    transBadge.classList.remove("visible");
    btnOpenCg.style.display = "none";
    btnOpenCgFloat.classList.remove("visible");

    if (!step || !sc || !ch) {
      statusText.textContent = "ステップデータがありません";
      msgWindow.classList.remove("visible");
      return;
    }

    statusText.textContent = `${sc.name} / ${ch.title} (${currentStepIdx + 1}/${currentSteps.length})`;
    selScene.value = currentSceneIdx;
    selChapter.value = currentChapterIdx;

    if (step.type === "msg") {
      msgSpeaker.textContent = step.speaker || "";
      fullText = (step.lines || []).join("\n");
      shownChars = 0;
      msgText.innerHTML = "";
      msgWindow.classList.toggle("visible", !hideMsgWindow);
      updateCgButtonVisibility(step);
      if (step.bg) getBg(step.bg);
      (step.layers || []).forEach((l) => getPic(l.img));
      if (step.cgImage) getPic(step.cgImage);
      if (step.voice) playVoice(step.voice);
      else stopVoice();
    } else if (step.type === "transition") {
      stopVoice();
      msgWindow.classList.remove("visible");
      transBadge.textContent = `${step.label || "演出"} 再生中（クリックでスキップ）`;
      transBadge.classList.add("visible");
      startTransition(step);
    } else if (step.type === "image_viewer") {
      stopVoice();
      openImageViewer(step.img, step.bg, true);
    }
  }

  function startTransition(step) {
    if (step.bg) getBg(step.bg);
    const phases = step.phases || [];
    phases.forEach((ph) => {
      if (ph.img) getPic(ph.img);
    });
    transState = {
      bg: step.bg || null,
      phases,
      phaseIdx: 0,
      t: 0,
    };
  }

  function advanceStep() {
    if (viewer.active) return;
    const step = getCurrentStep();
    if (!step) return;

    if (step.type === "msg" && hideMsgWindow) {
      setMsgWindowHidden(false);
      return;
    }
    if (step.type === "transition" && transState) {
      finishTransitionAndNext();
      return;
    }
    if (step.type === "msg" && shownChars < fullText.length) {
      shownChars = fullText.length;
      msgText.innerHTML = escapeHtml(fullText);
      return;
    }

    moveToNextStep(true);
  }

  function finishTransitionAndNext() {
    transState = null;
    transBadge.classList.remove("visible");
    moveToNextStep(false);
  }

  function moveToNextStep(useFadeOnChapterChange) {
    const sc = manifest[currentSceneIdx];
    if (!sc) return;

    if (currentStepIdx + 1 < currentSteps.length) {
      currentStepIdx++;
      loadCurrentStep();
    } else if (currentChapterIdx + 1 < sc.chapters.length) {
      openChapter(currentSceneIdx, currentChapterIdx + 1, 0, useFadeOnChapterChange);
    }
  }

  function prevStep() {
    if (currentStepIdx > 0) {
      currentStepIdx--;
      loadCurrentStep();
    } else if (currentChapterIdx > 0) {
      openChapter(currentSceneIdx, currentChapterIdx - 1, "last", false);
    }
  }

  // Drawing helpers
  function drawBg(name) {
    if (!name) {
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      return;
    }
    const im = getBg(name);
    if (!im.complete || !im.naturalWidth) {
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      return;
    }
    ctx.drawImage(im, 0, 0, BASE_W, BASE_H);
  }

  function drawSceneMsg(step) {
    drawBg(step.bg);
    const elapsed = frameCount - stepStartFrame;
    for (const layer of step.layers || []) {
      const im = getPic(layer.img);
      if (!im.complete || !im.naturalWidth) continue;
      const cells = layer.cells || 1;
      if (cells > 1) {
        const pat = layer.pattern && layer.pattern.length ? layer.pattern : [1];
        const fpf = Math.max(1, layer.frame || 10);
        let idx = Math.floor(elapsed / fpf);
        idx = layer.loop ? idx % pat.length : Math.min(idx, pat.length - 1);
        const cell = pat[idx] || 1;
        const cw = im.naturalWidth / cells;
        const ch = im.naturalHeight;
        ctx.drawImage(im, (cell - 1) * cw, 0, cw, ch, Math.round(layer.x), Math.round(layer.y), cw, ch);
      } else {
        ctx.drawImage(im, Math.round(layer.x), Math.round(layer.y));
      }
    }
  }

  function drawTransition() {
    if (!transState) return;
    const ph = transState.phases[transState.phaseIdx];
    if (!ph) return;
    const dur = Math.max(1, ph.dur || 60);
    const p = Math.min(1, transState.t / dur);

    drawBg(transState.bg);

    if (ph.kind === "fade_in") {
      ctx.save();
      ctx.globalAlpha = p;
      ctx.fillStyle = ph.color || "#ffffff";
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      ctx.restore();
    } else if (ph.kind === "fade_out") {
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = ph.color || "#ffffff";
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      ctx.restore();
    } else if (ph.kind === "cutin") {
      ctx.fillStyle = ph.bgColor || "rgba(255,255,255,0.88)";
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      const im = ph.img ? getPic(ph.img) : null;
      if (im && im.complete && im.naturalWidth) {
        const startScale = ph.startScale ?? 0.8;
        let alpha = 1;
        let sc = 1;
        let x = ph.ex ?? 0;
        let y = ph.ey ?? 0;
        if (p < 0.35) {
          const u = p / 0.35;
          const ease = 1 - Math.pow(1 - u, 2);
          alpha = ease;
          sc = startScale + (1 - startScale) * ease;
          x = (ph.sx ?? 0) + ((ph.ex ?? 0) - (ph.sx ?? 0)) * ease;
          y = (ph.sy ?? 0) + ((ph.ey ?? 0) - (ph.sy ?? 0)) * ease;
        } else if (p > 0.78) {
          alpha = 1 - (p - 0.78) / 0.22;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.drawImage(im, x, y, im.naturalWidth * sc, im.naturalHeight * sc);
        ctx.restore();
      }
    } else if (ph.kind === "scroll") {
      ctx.fillStyle = ph.bgColor || "rgba(0,0,0,0.85)";
      ctx.fillRect(0, 0, BASE_W, BASE_H);
      const im = ph.img ? getPic(ph.img) : null;
      if (im && im.complete && im.naturalWidth) {
        const scrollP = Math.min(1, p / 0.85);
        const ease = 1 - Math.pow(1 - scrollP, 2);
        const x = (ph.sx ?? 0) + ((ph.ex ?? 0) - (ph.sx ?? 0)) * ease;
        const y = (ph.sy ?? 0) + ((ph.ey ?? 0) - (ph.sy ?? 0)) * ease;
        let alpha = 1;
        if (p < 0.1) alpha = p / 0.1;
        else if (p > 0.88) alpha = (1 - p) / 0.12;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.drawImage(im, x, y);
        ctx.restore();
      }
    }
  }

  function drawImageViewer() {
    drawBg(viewer.bg);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, BASE_W, BASE_H);
    const im = viewer.imgName ? getPic(viewer.imgName) : null;
    if (im && im.complete && im.naturalWidth) {
      clampViewerOffsets();
      ctx.drawImage(
        im,
        Math.round(viewer.offsetX),
        Math.round(viewer.offsetY),
        Math.round(im.naturalWidth * viewer.scale),
        Math.round(im.naturalHeight * viewer.scale)
      );
    }
  }

  // Fixed timestep: 60 logic frames/sec
  const STEP_MS = 1000 / 60;
  let lastTimestamp = null;
  let accumulator = 0;

  function stepLogic() {
    frameCount++;
    const step = getCurrentStep();
    if (step && step.type === "msg") {
      if (shownChars < fullText.length && frameCount % 2 === 0) {
        shownChars++;
        msgText.innerHTML = escapeHtml(fullText.slice(0, shownChars));
      }
    } else if (step && step.type === "transition" && transState) {
      const ph = transState.phases[transState.phaseIdx];
      if (!ph) {
        finishTransitionAndNext();
      } else {
        transState.t++;
        if (transState.t >= (ph.dur || 60)) {
          transState.phaseIdx++;
          transState.t = 0;
          if (transState.phaseIdx >= transState.phases.length) {
            finishTransitionAndNext();
          }
        }
      }
    }

    if (blackFade.active) {
      if (blackFade.alpha < blackFade.target) {
        blackFade.alpha = Math.min(blackFade.target, blackFade.alpha + blackFade.speed);
      } else if (blackFade.alpha > blackFade.target) {
        blackFade.alpha = Math.max(blackFade.target, blackFade.alpha - blackFade.speed);
      }
      if (blackFade.alpha === blackFade.target) {
        const cb = blackFade.onDone;
        blackFade.active = false;
        blackFade.onDone = null;
        if (cb) cb();
      }
    }
  }

  function tick(timestamp) {
    if (lastTimestamp === null) lastTimestamp = timestamp;
    const dt = Math.min(100, timestamp - lastTimestamp);
    lastTimestamp = timestamp;
    accumulator += dt;

    while (accumulator >= STEP_MS) {
      stepLogic();
      accumulator -= STEP_MS;
    }

    ctx.clearRect(0, 0, BASE_W, BASE_H);

    if (viewer.active) {
      drawImageViewer();
    } else {
      const step = getCurrentStep();
      if (step && step.type === "msg") {
        drawSceneMsg(step);
      } else if (step && step.type === "transition") {
        drawTransition();
      }
    }

    if (blackFade.alpha > 0) {
      ctx.fillStyle = `rgba(0,0,0,${blackFade.alpha})`;
      ctx.fillRect(0, 0, BASE_W, BASE_H);
    }

    requestAnimationFrame(tick);
  }

  function setMsgWindowHidden(hidden) {
    hideMsgWindow = hidden;
    btnToggleMsg.classList.toggle("active", hideMsgWindow);
    if (!viewer.active) {
      const step = getCurrentStep();
      if (step && step.type === "msg") {
        msgWindow.classList.toggle("visible", !hideMsgWindow);
        updateCgButtonVisibility(step);
      }
    }
  }

  // Event bindings
  stageContainer.addEventListener("click", () => advanceStep());
  stageContainer.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (viewer.active) {
      if (!viewer.isStandaloneStep) closeImageViewer();
      return;
    }
    const step = getCurrentStep();
    if (step && step.type === "msg") setMsgWindowHidden(!hideMsgWindow);
  });

  function openCgFromCurrentStep(e) {
    if (e) e.stopPropagation();
    const step = getCurrentStep();
    if (step && step.type === "msg" && step.cgImage) {
      openImageViewer(step.cgImage, step.bg, false);
    }
  }
  btnOpenCg.addEventListener("click", openCgFromCurrentStep);
  btnOpenCgFloat.addEventListener("click", openCgFromCurrentStep);

  imageViewerBar.addEventListener("click", (e) => e.stopPropagation());
  imageViewerEl.addEventListener("click", (e) => e.stopPropagation());
  ivFit.addEventListener("click", () => setViewerScale(getFitScale()));
  iv100.addEventListener("click", () => setViewerScale(1.0));
  iv150.addEventListener("click", () => setViewerScale(1.5));
  ivClose.addEventListener("click", () => closeImageViewer());

  imageViewerEl.addEventListener("wheel", (e) => {
    if (!viewer.active) return;
    e.preventDefault();
    if (e.ctrlKey) {
      const factor = e.deltaY < 0 ? 1.12 : 0.9;
      setViewerScale(Math.max(0.25, Math.min(2.5, viewer.scale * factor)));
    } else if (e.shiftKey) {
      viewer.offsetX -= e.deltaY;
      clampViewerOffsets();
    } else {
      viewer.offsetY -= e.deltaY;
      clampViewerOffsets();
    }
  }, { passive: false });

  imageViewerEl.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest("#image-viewer-bar")) return;
    viewer.dragging = true;
    viewer.dragStartX = e.clientX;
    viewer.dragStartY = e.clientY;
    viewer.origOffsetX = viewer.offsetX;
    viewer.origOffsetY = viewer.offsetY;
    imageViewerEl.classList.add("dragging");
  });

  window.addEventListener("mousemove", (e) => {
    if (!viewer.active || !viewer.dragging) return;
    const rect = stageContainer.getBoundingClientRect();
    const scaleRatio = BASE_W / rect.width;
    viewer.offsetX = viewer.origOffsetX + (e.clientX - viewer.dragStartX) * scaleRatio;
    viewer.offsetY = viewer.origOffsetY + (e.clientY - viewer.dragStartY) * scaleRatio;
    clampViewerOffsets();
  });

  window.addEventListener("mouseup", () => {
    if (viewer.dragging) {
      viewer.dragging = false;
      imageViewerEl.classList.remove("dragging");
    }
  });

  btnNext.addEventListener("click", () => (viewer.active ? closeImageViewer() : advanceStep()));
  btnPrev.addEventListener("click", () => (viewer.active && !viewer.isStandaloneStep ? closeImageViewer() : prevStep()));
  btnSkipTrans.addEventListener("click", () => { if (transState) finishTransitionAndNext(); });
  btnToggleMsg.addEventListener("click", () => setMsgWindowHidden(!hideMsgWindow));
  btnVoiceToggle.addEventListener("click", () => {
    voiceEnabled = !voiceEnabled;
    btnVoiceToggle.classList.toggle("active", voiceEnabled);
    btnVoiceToggle.textContent = voiceEnabled ? "🔊 ボイス ON" : "🔇 ボイス OFF";
    if (!voiceEnabled) stopVoice();
  });
  voiceVolumeSlider.addEventListener("input", () => {
    voiceVolume = Number(voiceVolumeSlider.value) / 100;
    if (currentVoiceAudio) currentVoiceAudio.volume = voiceVolume;
  });
  btnVoiceReplay.addEventListener("click", () => {
    const step = getCurrentStep();
    if (step && step.type === "msg" && step.voice) playVoice(step.voice);
  });

  selScene.addEventListener("change", () => openChapter(Number(selScene.value), 0, 0, true));
  selChapter.addEventListener("change", () => openChapter(currentSceneIdx, Number(selChapter.value), 0, true));

  window.addEventListener("keydown", (e) => {
    if (viewer.active) {
      const stepPx = 90;
      if (e.key === "ArrowDown" || e.key.toLowerCase() === "s") {
        viewer.offsetY -= stepPx; clampViewerOffsets(); e.preventDefault();
      } else if (e.key === "ArrowUp" || e.key.toLowerCase() === "w") {
        viewer.offsetY += stepPx; clampViewerOffsets(); e.preventDefault();
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
        viewer.offsetX -= stepPx; clampViewerOffsets(); e.preventDefault();
      } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
        viewer.offsetX += stepPx; clampViewerOffsets(); e.preventDefault();
      } else if (e.key === "Escape") {
        closeImageViewer(); e.preventDefault();
      }
      return;
    }

    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
      advanceStep(); e.preventDefault();
    } else if (e.key === "ArrowLeft") {
      prevStep(); e.preventDefault();
    } else if (e.key.toLowerCase() === "h") {
      btnToggleMsg.click();
    } else if (e.key.toLowerCase() === "m") {
      btnVoiceToggle.click();
    } else if (e.key.toLowerCase() === "r") {
      btnVoiceReplay.click();
    }
  });

  populateDropdowns();
  openChapter(0, 0, 0, false);
  requestAnimationFrame(tick);
})();
