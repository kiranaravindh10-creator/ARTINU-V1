import * as React from 'react';
import { Logo } from '@/components/layout/Logo';
import { DEFS, PRINT, SCENES, type StoryScene } from './story-scenes';

/*
  The loading screen: a short painted story while the session is restored.

  A girl gets her first camera, photographs a deer in a forest, walks a city
  street, the photograph is printed and framed, and it hangs on a café wall.
  Five watercolour scenes (SVG drawn in code, a few KB, no images to fetch),
  each washing into the next like spilled water, on a loop.

  Light on the device: every scene is three still, painted layers that only
  drift and fade (transform and opacity, drawn on the GPU); the paint texture
  is a filter worked out once per layer, not every frame. People who ask for
  reduced motion get the last scene, still.
*/

const PHOTO_BOX: Record<string, { x: number; y: number; w: number; h: number }> = {
  s4: { x: 312, y: 122, w: 176, h: 220 },
  s5: { x: 348, y: 132, w: 104, h: 130 },
};

const FILTERS = `<filter id="ss-paint" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency="0.018 0.03" numOctaves="2" seed="13" result="m"/><feColorMatrix in="m" values="0.22 0 0 0 0.84  0.2 0 0 0 0.85  0.16 0 0 0 0.87  0 0 0 0 1" result="g"/><feBlend in="d" in2="g" mode="multiply" result="mb"/><feComposite in="mb" in2="d" operator="in" result="mott"/><feMorphology in="d" operator="erode" radius="1.6" result="er"/><feComposite in="d" in2="er" operator="out" result="edge"/><feColorMatrix in="edge" values="0.78 0 0 0 0  0 0.74 0 0 0  0 0 0.72 0 0  0 0 0 0.9 0" result="edged"/><feMerge><feMergeNode in="mott"/><feMergeNode in="edged"/></feMerge></filter><filter id="ss-bleed" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="1.2"/></filter>`;
const BLOB = 'M100,16 C128,12 158,26 170,52 C180,74 198,92 188,122 C178,150 160,176 128,184 C104,190 84,196 60,182 C36,168 14,150 12,118 C10,92 20,70 34,52 C52,30 72,18 100,16Z';
const STEP_MS = 4800;
const SPILL_FROM: [number, number][] = [[64, 58], [40, 70], [80, 66], [50, 42], [32, 60]];

const layer = (cls: string, body: string) =>
  `<svg class="ss-l ${cls}" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g filter="url(#ss-paint)">${body}</g></svg>`;

const sceneHTML = (s: StoryScene, i: number) => {
  const box = PHOTO_BOX[s.id];
  const photo = s.photo && box
    ? `<div class="ss-photo ss-photo-${s.id}" style="left:${(box.x / 8).toFixed(3)}%;top:${(box.y / 5).toFixed(3)}%;width:${(box.w / 8).toFixed(3)}%;height:${(box.h / 5).toFixed(3)}%">${PRINT('100%', '100%')}<i class="ss-sheen"></i></div>`
    : '';
  return `<div class="ss-scene${i === 0 ? ' on' : ''}">${layer('ss-back', s.back)}${layer('ss-mid', s.mid)}${photo}${layer('ss-front', s.front)}</div>`;
};

const STAGE = SCENES.map(sceneHTML).join('')
  + `<div class="ss-spill" aria-hidden="true"><svg viewBox="0 0 200 200"><g filter="url(#ss-bleed)"><path d="${BLOB}" class="ss-spill-fill"/><path d="${BLOB}" class="ss-spill-rim"/><circle cx="182" cy="40" r="7" class="ss-spill-fill"/><circle cx="24" cy="176" r="9" class="ss-spill-fill"/><circle cx="196" cy="160" r="5" class="ss-spill-fill"/></g></svg></div>`
  + '<div class="ss-flash" aria-hidden="true"></div><div class="ss-paper" aria-hidden="true"></div>';

const DOTS = SCENES.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('');

const CSS = `.ss{min-height:100dvh;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px 16px;background:#f6f1e7;color:#2b211b;margin:0}
.ss-stage{position:relative;width:min(640px,92vw);aspect-ratio:8/5;overflow:hidden;background:#f3ebdd;
  -webkit-mask:var(--ss-deckle) center/100% 100% no-repeat;mask:var(--ss-deckle) center/100% 100% no-repeat;
  --ss-deckle:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500' preserveAspectRatio='none'%3E%3Cfilter id='f' x='-5%25' y='-5%25' width='110%25' height='110%25'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.035' numOctaves='3' seed='4'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='16' xChannelSelector='R' yChannelSelector='G'/%3E%3C/filter%3E%3Crect x='12' y='12' width='776' height='476' rx='26' filter='url(%23f)'/%3E%3C/svg%3E")}
.ss-scene{position:absolute;inset:0;opacity:0;transition:opacity .9s ease}
.ss-scene.on{opacity:1;animation:ss-zoom 4.8s ease-out both}
.ss-l{position:absolute;left:-2%;top:-2%;width:104%;height:104%}
.ss-scene.on .ss-back{animation:ss-back 4.8s linear both}
.ss-scene.on .ss-front{animation:ss-front 4.8s linear both}
@keyframes ss-zoom{from{transform:scale(1.05)}to{transform:scale(1)}}
@keyframes ss-back{from{transform:translateX(1%)}to{transform:translateX(-1%)}}
@keyframes ss-front{from{transform:translateX(-1.6%)}to{transform:translateX(1.6%)}}
.ss-photo{position:absolute;overflow:hidden;box-shadow:0 0 0 1px rgba(60,40,20,.08)}
.ss-photo svg{display:block;width:100%;height:100%}
.ss-scene.on .ss-photo-s4{animation:ss-print 1.5s .35s cubic-bezier(.2,.8,.2,1) both}
@keyframes ss-print{from{transform:translate(-40%,-130%) rotate(-14deg);opacity:0}40%{opacity:1}to{transform:none;opacity:1}}
.ss-sheen{position:absolute;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.6) 50%,transparent 65%);transform:translateX(-130%)}
.ss-scene.on .ss-sheen{animation:ss-sheen 1.3s 2.1s ease-in-out both}
@keyframes ss-sheen{to{transform:translateX(130%)}}
.ss-spill{position:absolute;width:62%;aspect-ratio:1;left:50%;top:50%;transform:translate(-50%,-50%) scale(0);opacity:0;pointer-events:none;z-index:3}
.ss-spill svg{display:block;width:100%;height:100%;overflow:visible}
.ss-spill-fill{fill:var(--wash,#e9c98f);opacity:.88}
.ss-spill-rim{fill:none;stroke:var(--wash,#e9c98f);stroke-width:6;opacity:.9;filter:brightness(.8)}
.ss-spill.go{animation:ss-spill 1.7s cubic-bezier(.25,.75,.3,1) forwards}
@keyframes ss-spill{0%{transform:translate(-50%,-50%) scale(.06) rotate(-8deg);opacity:.95}45%{opacity:.92}100%{transform:translate(-50%,-50%) scale(2.7) rotate(16deg);opacity:0}}
.ss-flash{position:absolute;inset:0;background:#fffdf4;opacity:0;pointer-events:none;z-index:4}
.ss-flash.go{animation:ss-flash .5s ease-out}
@keyframes ss-flash{0%{opacity:0}12%{opacity:.85}100%{opacity:0}}
.ss-paper{position:absolute;inset:0;pointer-events:none;z-index:5;opacity:.55;mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .45 0 0 0 0 .36 0 0 0 0 .26 0 0 0 .22 0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E")}
.ss-cap{margin:6px 0 0;font:italic 400 clamp(16px,2.4vw,20px)/1.4 var(--font-display);color:#4a3b30;text-align:center;min-height:1.4em;transition:opacity .45s ease,transform .45s ease}
.ss-cap.out{opacity:0;transform:translateY(5px)}
.ss-dots{display:flex;gap:7px}.ss-dots i{width:6px;height:6px;border-radius:50%;background:#d8cbb6;transition:background .5s,transform .5s}.ss-dots i.on{background:#b5854f;transform:scale(1.25)}
.ss-brand{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:6px}
@media (prefers-reduced-motion:reduce){.ss-scene,.ss-scene.on,.ss-scene.on *{animation:none!important;transition:none!important}}
`;

export function StorySplash() {
  const root = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = root.current;
    if (!el) return;
    const scenes = Array.from(el.querySelectorAll<HTMLElement>('.ss-scene'));
    const spill = el.querySelector<HTMLElement>('.ss-spill');
    const flash = el.querySelector<HTMLElement>('.ss-flash');
    const cap = el.querySelector<HTMLElement>('.ss-cap');
    const dots = Array.from(el.querySelectorAll<HTMLElement>('.ss-dots i'));
    if (!spill || !flash || !cap || scenes.length !== SCENES.length) return;

    const show = (i: number) => {
      scenes.forEach((s, j) => s.classList.toggle('on', j === i));
      dots.forEach((d, j) => d.classList.toggle('on', j === i));
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const last = SCENES.length - 1;
      show(last);
      cap.textContent = SCENES[last].caption;
      return;
    }

    let cur = 0;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    const restart = (node: HTMLElement) => { node.classList.remove('go'); void node.offsetWidth; node.classList.add('go'); };

    const go = (next: number) => {
      // the next scene's colour spills across the page, and the scene comes up through it
      spill.style.setProperty('--wash', SCENES[next].wash);
      spill.style.left = `${SPILL_FROM[next][0]}%`;
      spill.style.top = `${SPILL_FROM[next][1]}%`;
      restart(spill);
      cap.classList.add('out');
      later(() => {
        cur = next;
        show(next);
        // the forest and the street each get a shutter click
        if (next === 1 || next === 2) later(() => { if (cur === next) restart(flash); }, 1700);
      }, 420);
      later(() => { cap.textContent = SCENES[next].caption; cap.classList.remove('out'); }, 600);
    };

    const loop = window.setInterval(() => go((cur + 1) % SCENES.length), STEP_MS);
    return () => { window.clearInterval(loop); timers.forEach((t) => window.clearTimeout(t)); };
  }, []);

  return (
    <div ref={root} className="ss" role="status" aria-live="polite">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: FILTERS + DEFS }} />
      <div className="ss-stage" aria-hidden="true" dangerouslySetInnerHTML={{ __html: STAGE }} />
      <p className="ss-cap" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SCENES[0].caption }} />
      <div className="ss-dots" aria-hidden="true" dangerouslySetInnerHTML={{ __html: DOTS }} />
      <div className="ss-brand">
        <Logo size="large" asLink={false} />
        <span className="font-label text-[0.625rem] uppercase tracking-[0.18em] text-subtle">Preparing your space</span>
      </div>
    </div>
  );
}
