(() => {
  'use strict';
  const keys = document.querySelector('.air-keys');
  const play = document.getElementById('air-play');
  if (!keys || !play) return;

  // Chopin, Ballade No. 4 in F minor, Op. 52. Breitkopf & Härtel,
  // Friedrich Chopin's Werke, Band I (1878), plate C.I.4, p.35, system 4.
  // Public-domain score: https://imslp.org/wiki/Special:ImagefromIndex/113142
  // Fermata, dolcissimo run and rallentando. Each row gives the lower
  // and upper notes, time to next strike in ms, touch, and any upper grace.
  const score = [
    [[45,52],61,940,.65],
    [57,64,203,.48], [61,69,163,.52], [64,73,143,.56],
    [69,76,128,.58], [73,81,117,.59], [64,85,110,.60],
    [69,93,155,.61], [64,85,131,.50],
    [65,86,122,.56,88], [64,85,116,.48], [61,81,112,.48], [69,76,132,.52],
    [74,77,127,.57,79], [73,76,117,.49], [69,81,113,.52], [64,73,139,.46],
    [65,74,135,.54,76], [64,73,120,.46], [61,69,122,.45], [57,64,146,.44],
    [62,65,149,.53,67], [61,64,130,.45], [52,69,142,.43], [45,64,169,.42],
    [62,65,177,.47,67], [61,64,158,.41], [52,69,178,.39], [45,64,216,.37],
    [62,65,252,.42,67], [61,64,328,.36], [null,69,1260,.36]
  ];

  const low = 45, high = 93;
  const names = ['C','C sharp','D','D sharp','E','F','F sharp','G','G sharp','A','A sharp','B'];
  const keyboard = new Map(), lights = new Map();
  let audio, output, performanceBus, frame, run;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) { play.disabled = true; return; }

  function startAudio() {
    if (!audio) {
      audio = new Audio();
      output = audio.createGain();
      output.gain.value = .19;
      output.connect(audio.destination);
      // Short, diffuse room response, generated entirely on the device.
      const room = audio.createConvolver(), wet = audio.createGain();
      const impulse = audio.createBuffer(2, Math.round(.95 * audio.sampleRate), audio.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-7 * i / data.length);
        }
      }
      room.buffer = impulse;
      wet.gain.value = .16;
      output.connect(room).connect(wet).connect(audio.destination);
    }
    if (audio.state !== 'running') audio.resume().catch(stop);
  }

  // Two slightly detuned strings with fast-decaying upper partials.
  function strike(note, time, velocity, bus, hold = 1) {
    const hz = 440 * 2 ** ((note - 69) / 12);
    const length = Math.min(3.5, 2.65 * 2 ** ((60 - note) / 40)) * hold;
    const level = velocity * Math.min(1, (500 / hz) ** .25);
    const partials = [[1,.63], [1.0017,.37], [2.001,.36], [3.004,.16],
                      [4.012,.087], [5.024,.047], [6.041,.027], [7.065,.015]];
    for (const [ratio, strength] of partials) {
      if (hz * ratio >= audio.sampleRate * .46) break;
      const osc = audio.createOscillator(), env = audio.createGain();
      const peak = level * strength;
      const tail = length / (1 + .55 * (ratio - 1));
      osc.frequency.value = hz * ratio;
      env.gain.setValueAtTime(0, time);
      env.gain.linearRampToValueAtTime(peak, time + .004);
      env.gain.exponentialRampToValueAtTime(peak * .32, time + tail * .082);
      env.gain.exponentialRampToValueAtTime(.00001, time + tail);
      osc.connect(env).connect(bus);
      osc.start(time);
      osc.stop(time + tail + .01);
    }
  }
  function highlight(note, duration) {
    const key = keyboard.get(note);
    clearTimeout(lights.get(note));
    key.classList.add('sounding');
    lights.set(note, setTimeout(() => {
      key.classList.remove('sounding');
      lights.delete(note);
    }, duration));
  }
  function stop() {
    if (!run) return;
    run = null;
    cancelAnimationFrame(frame);
    const bus = performanceBus;
    bus.gain.setTargetAtTime(0, audio.currentTime, .012);
    setTimeout(() => bus.disconnect(), 100);
    for (const [note, timer] of lights) {
      clearTimeout(timer);
      keyboard.get(note).classList.remove('sounding');
    }
    lights.clear();
    play.textContent = 'Play a tune';
    play.setAttribute('aria-pressed','false');
  }
  function tick() {
    if (!run) return;
    const now = audio.currentTime;
    while (run.next < run.events.length && run.events[run.next].time < now + .15) {
      const event = run.events[run.next++];
      strike(event.note, event.time, event.velocity, performanceBus, event.hold);
    }
    while (run.lit < run.events.length && run.events[run.lit].time <= now) {
      const event = run.events[run.lit++];
      highlight(event.note, event.duration);
    }
    if (now >= run.end) stop();
    else frame = requestAnimationFrame(tick);
  }
  function perform() {
    if (run) { stop(); return; }
    startAudio();
    performanceBus = audio.createGain();
    performanceBus.connect(output);
    const events = [];
    let time = audio.currentTime + .045;
    for (const [bass, melody, ms, velocity, grace] of score) {
      if (grace) {
        events.push({note:grace, time:time - .044, velocity:velocity*.65, hold:.38, duration:60});
      }
      const duration = Math.min(800, Math.round(ms * .87));
      for (const note of [bass].flat()) {
        if (note !== null) events.push({note,time,velocity:velocity*.74,hold:1,duration});
      }
      events.push({note:melody,time:time+.004,velocity,hold:ms > 600 ? 1.28 : .9,duration});
      time += ms / 1000;
    }
    run = {events, next:0, lit:0, end:time+.7};
    play.textContent = 'Stop';
    play.setAttribute('aria-pressed','true');
    tick();
  }
  play.addEventListener('click', perform);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });

  function manual(note) {
    stop();
    startAudio();
    strike(note, audio.currentTime, .64, output);
    highlight(note, 220);
  }
  let whiteCount = 0;
  const pressed = new Map();
  for (let note = low; note <= high; note++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = note === 60 ? 0 : -1;
    const name = names[note % 12];
    button.setAttribute('aria-label', name + ' ' + (Math.floor(note/12) - 1));
    if (name.includes('sharp')) {
      button.className = 'sharp';
      button.style.left = 'calc(100% * ' + whiteCount + ' / var(--whites))';
    } else whiteCount++;
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      pressed.set(e.pointerId, note);
      manual(note);
    });
    button.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && !run && audio?.state === 'running' && !e.buttons) manual(note);
    });
    button.addEventListener('click', e => { if (!e.detail) manual(note); });
    button.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const next = keyboard.get(note + (e.key === 'ArrowLeft' ? -1 : 1));
      if (next) { button.tabIndex = -1; next.tabIndex = 0; next.focus(); }
    });
    keyboard.set(note,button);
    keys.append(button);
  }
  keys.style.setProperty('--whites',whiteCount);
  keys.addEventListener('pointermove', e => {
    if (!pressed.has(e.pointerId)) return;
    const target = document.elementFromPoint(e.clientX,e.clientY);
    for (const [note, key] of keyboard) {
      if (key === target && note !== pressed.get(e.pointerId)) {
        pressed.set(e.pointerId, note);
        manual(note);
        break;
      }
    }
  });
  for (const type of ['pointerup','pointercancel']) {
    window.addEventListener(type, e => pressed.delete(e.pointerId));
  }
})();
