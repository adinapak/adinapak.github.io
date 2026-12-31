(() => {
  'use strict';
  const keys = document.querySelector('.air-keys');
  const play = document.getElementById('air-play');
  if (!keys || !play) return;

  // Rachmaninoff, Concerto No. 2, Op. 18, III, Maestoso, opening 11 bars.
  // Composer's two-piano score, A. Gutheil (1901), plate A.8104 G, p. 61.
  // https://imslp.org/wiki/Special:ImagefromIndex/105589
  // Each eighth-note slot pairs the solo piano with the orchestral reduction.
  // Doublings in unison share one key. Tied notes only strike on their onset.
  const bass = [24,36];
  const tonic = [52,55,60,64,67,72,76,79];
  const ninth = [53,55,58,61,65,67,70,73,77,79];
  const seventh = [50,58,60,64,70,72];
  const dominant = [50,56,59,62,65,71];
  const octaves = notes => [...notes.map(n => n - 24), ...notes];
  const ascent = [null, [43,48,53,65,67,72,77], [43,48,52,64,67,72,76],
    [43,48,53,65,67,72,77], [43,48,52,64,67,72,76]];
  const crest = octaves([76,79,84,88]);
  const peak = octaves([77,79,84,89]);
  const descent = [crest, ...[[72,76,79,84],[79,84],[72,79],[72,79],
    [67,72],[67,72],[60,67]].map(octaves)];
  const swell = [36,43,48,67,72,79];
  const broad = (root, chord, last = chord) => [root, null, chord, null, null, null, last];
  const score = [
    // [solo, second piano, quarter-note lengths in ms, dynamic]
    [broad(bass, tonic), [[36,43,48,60,64,72],[55,67,79],[60,72,84]], [550,500,545,485], .94],
    [broad(bass, ninth), [null,[58,70,82],[55,67,79],[53,65,77]], [505,490,475,465], .88],
    [[...ascent,crest,crest,octaves([75,79,84,87])], [swell], [510,462,468,490], .94],
    [descent, [null,[52,64,76],[53,65,77],[52,64,76]], [505,460,465,500], .87],
    [broad(bass, seventh), [[56,68,80],[55,67,79],[53,65,77],[52,64,76]], [545,492,480,485], .9],
    [broad(bass, dominant), [[55,67,79],[53,65,77],[52,64,76],[50,62,74]], [510,478,470,505], .84],
    [[...ascent,peak,crest,peak], [swell], [515,465,470,495], 1],
    [descent, [null,[48,60,72],[50,62,74],[51,63,75]], [510,455,470,525], .93],
    [broad([32,44], [52,59,62,64,71,74,76]), [[52,64,76]], [535,480,475,490], .89],
    [broad([33,45], [45,52,57,60,64], [52,57,60,69,72]), [null,[48,60,72],[52,64,76],[53,65,77]], [495,462,485,510], .86],
    [[[35,47], null, [43,50,53,55,62,65,67], null, bass, null, tonic], [[55,67,79],[53,65,77],[52,64,76]], [531,575,625,715], 1]
  ];

  const low = 41, high = 89;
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
      const master = audio.createDynamicsCompressor();
      master.threshold.value = -10;
      master.knee.value = 8;
      master.ratio.value = 5;
      master.attack.value = .002;
      master.release.value = .16;
      output.connect(master).connect(audio.destination);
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
      output.connect(room).connect(wet).connect(master);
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
    if (!key) return; // The score extends below the visible four octaves.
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
    performanceBus.gain.value = .67;
    performanceBus.connect(output);
    const events = [];
    let time = audio.currentTime + .045;
    for (const [index, [bar, theme, beats, dynamic]] of score.entries()) {
      const short = Boolean(bar[1]); // The eighth-note runs start on the upbeat.
      for (let slot = 0; slot < 8; slot++) {
        const beat = Math.floor(slot / 2);
        const ms = beats[beat];
        const solo = bar[slot] || [];
        const melody = slot % 2 ? [] : theme[beat] || [];
        const chord = [...new Set([...solo, ...melody])].sort((a,b) => a-b);
        const closing = index === score.length - 1 && slot === 6;
        // Roll the wide chords very slightly and bring out the upper voice.
        chord.forEach((note, i) => {
          const lead = note === melody[melody.length - 1];
          const weight = lead ? 1.14 : melody.includes(note) ? .77 :
            note < 41 ? .88 : short ? .49 : .62;
          const sustain = closing ? 2.15 : lead ? 1.72 : melody.includes(note) ? 1.26 :
            short ? .53 : 1.08;
          events.push({
            note, time: time + i * (short ? .0014 : .0028),
            velocity: dynamic * weight, hold: sustain,
            duration: closing ? 1350 : ms * (melody.includes(note) ? .93 : short ? .35 : .8)
          });
        });
        time += ms / 2000;
      }
    }
    run = {events, next:0, lit:0, end:time + 1.6};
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
