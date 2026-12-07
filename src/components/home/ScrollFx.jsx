'use client';

import { useEffect, useRef } from 'react';

/* Effets liés au défilement de l'accueil : barre de lecture en haut de page
   (--sp) et parallaxe du hero (--sy, posée sur le hero seul pour ne pas
   recalculer toute la page). Une seule écriture par frame. */
export default function ScrollFx({ heroId = 'accueil' }) {
  const bar = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const hero = document.getElementById(heroId);
    let frame = 0;
    let lastSy = -1;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.current?.style.setProperty('--sp', max > 0 ? Math.min(1, y / max).toFixed(4) : '0');
      if (hero) {
        const sy = Math.min(y, hero.offsetHeight);
        if (sy !== lastSy) { hero.style.setProperty('--sy', String(Math.round(sy))); lastSy = sy; }
      }
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [heroId]);

  return <div ref={bar} className="scroll-progress" aria-hidden="true" />;
}
