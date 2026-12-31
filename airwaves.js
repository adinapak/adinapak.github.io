(() => {
  'use strict';
  const el = document.querySelector('.air-instrument');
  if (!el) return;
  const canvas = el.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const track = el.querySelector('a');
  const keys = el.querySelector('.air-keys');
  const play = document.getElementById('air-play');
  const progress = document.getElementById('dj-progress');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let audio, master, seed=0, phase=0, lastFrame=0, visible=true, playing=false;
  let width=0, height=0, impulse=0, origin=.5;
  function sound(button) {
    if (playing || !button) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio) {
      audio = new Audio();
      master = audio.createGain();
      master.gain.value = .12;
      master.connect(audio.destination);
    }
    if (audio.state === 'suspended') audio.resume().catch(()=>{});
    const now = audio.currentTime;
    const pitch = Number(button.dataset.note);
    const hz = 261.625565 * 2 ** (pitch / 12);
    // Individual key strikes, with upper partials that decay faster.
    [1,2.001,3.004,4.01,5.02,6.04].forEach((ratio,i)=>{
      const osc=audio.createOscillator(), gain=audio.createGain();
      osc.frequency.value=hz*ratio;
      const amplitude=[1,.38,.14,.075,.032,.019][i];
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(amplitude,now+.008);
      gain.gain.exponentialRampToValueAtTime(amplitude*.25,now+.18);
      gain.gain.exponentialRampToValueAtTime(.0001,now+2.45/(1+.4*i));
      osc.connect(gain).connect(master);
      osc.start(now);osc.stop(now+2.6);
    });
    el.classList.add('engaged');
    button.classList.add('sounding');
    setTimeout(()=>button.classList.remove('sounding'),240);
    origin=pitch/24;impulse=1;
  }
  const names=['C','C sharp','D','D sharp','E','F','F sharp','G','G sharp','A','A sharp','B'];
  let count=0;
  for(let i=0;i<=24;i++){
    const b=document.createElement('button');
    b.type='button';b.dataset.note=i;b.tabIndex=i===0?0:-1;
    b.setAttribute('aria-label',names[i%12]+' '+(4+Math.floor(i/12)));
    if(names[i%12].includes('sharp')){
      b.className='sharp';b.style.left=(100*count/15)+'%';
    }else count++;
    b.addEventListener('click',()=>sound(b));
    b.addEventListener('pointerenter',e=>{
      if (e.pointerType==='mouse' && (e.buttons===1 || audio?.state==='running')) sound(b);
    });
    b.addEventListener('keydown',e=>{
      if(e.key!=='ArrowLeft' && e.key!=='ArrowRight')return;
      e.stopPropagation();e.preventDefault();
      const next=e.key==='ArrowLeft'?b.previousElementSibling:b.nextElementSibling;
      if(next){b.tabIndex=-1;next.tabIndex=0;next.focus()}
    });
    keys.append(b);
  }
  play.addEventListener('click', () => {
    const first = keys.querySelector('[tabindex="0"]');
    first.focus({preventScroll:true});
    sound(first);
  });
  function resize(){
    width=el.clientWidth;height=el.clientHeight;
    const scale=Math.min(3,window.devicePixelRatio || 1);
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    paint();
  }
  // A visual signature derived from track metadata, not sampled audio.
  function paint(){
    if(!width||!height)return;
    ctx.clearRect(0,0,width,height);
    const t=phase, y=height/2;
    const fraction=playing&&progress.max>0?progress.value/progress.max:0;
    const lines=playing?13:8;
    for(let k=0;k<lines;k++){
      const layer=k/(lines-1);
      ctx.beginPath();ctx.lineWidth=k===0?.95:.65;
      ctx.strokeStyle='rgba(25,25,24,'+(k===0?.78:.35)+')';
      for(let x=0;x<=width;x++){
        const u=x/width;
        const envelope=Math.sin(Math.PI*u)**.83;
        const a=(.48+.52*Math.cos(13*u+layer*2+t*.73+seed)**2);
        const swell=impulse*Math.exp(-60*(u-origin)**2);
        const curve=Math.sin(u*(playing?43+seed:26)+t*1.35+layer*3.75)*a;
        const detail=Math.cos(19*u-t*.61-3*layer+seed);
        const offset=(curve*.72+detail*.28)*envelope*(y-2)*(1+swell*.25);
        ctx.lineTo(x,y+offset);
      }
      ctx.stroke();
    }
    if(playing){
      ctx.fillStyle='#222';ctx.beginPath();ctx.arc(Math.max(3,Math.min(width-3,width*fraction)),y,2.5,0,2*Math.PI);ctx.fill();
    }
  }
  function animate(ms){
    if(visible&&!document.hidden&&!reduced.matches&&ms-lastFrame>41){
      phase+=Math.min(65,ms-lastFrame)*.001;
      lastFrame=ms;impulse*=.91;paint();
    }
    requestAnimationFrame(animate);
  }
  new ResizeObserver(resize).observe(el);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting}).observe(el);
  function setTrack(url){
    playing=!!url;
    el.classList.toggle('idle',!playing);
    track.hidden=!playing;keys.hidden=playing;
    play.hidden=playing;
    if (playing) el.classList.remove('engaged');
    if(playing){
      track.href=url;
      seed=Array.from(url).reduce((v,c)=>(v*31+c.charCodeAt(0))%997,0)/150;
      track.setAttribute('aria-label','Listen to '+document.getElementById('dj-track').textContent+' on Spotify');
    }else{seed=0;track.removeAttribute('href')}
    paint();
  }
  el.addEventListener('airwave-track',e=>setTrack(e.detail));
  setTrack(el.dataset.track);
  resize();requestAnimationFrame(animate);
})();
