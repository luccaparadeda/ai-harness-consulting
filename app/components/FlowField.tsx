"use client";

import { useEffect, useRef } from "react";

export function FlowField() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0;
    let H = 0;

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas!.width = W * dpr;
      canvas!.height = H * dpr;
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = "#0c0805";
      ctx!.fillRect(0, 0, W, H);
    }
    resize();
    window.addEventListener("resize", resize);

    const seed = Math.random() * 1000;
    const hash = (x: number, y: number) => {
      const h = Math.sin(x * 127.1 + y * 311.7 + seed) * 43758.5453;
      return h - Math.floor(h);
    };
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const noise = (x: number, y: number) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const a = hash(xi, yi);
      const b = hash(xi + 1, yi);
      const c = hash(xi, yi + 1);
      const d = hash(xi + 1, yi + 1);
      const u = smooth(xf);
      const v = smooth(yf);
      return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    };

    type P = { x: number; y: number; life: number; maxLife: number; hue: number; l: number; alpha: number; speed: number };
    const PARTICLES = 180;
    const ps: P[] = [];
    const spawn = (p: P) => {
      p.x = Math.random() * W;
      p.y = Math.random() * H;
      p.life = 0;
      p.maxLife = 200 + Math.random() * 600;
      p.hue = 30 + Math.random() * 30;
      p.l = 50 + Math.random() * 20;
      p.alpha = 0.04 + Math.random() * 0.10;
      p.speed = 0.5 + Math.random() * 0.8;
    };
    for (let i = 0; i < PARTICLES; i++) {
      const p = { x: 0, y: 0, life: 0, maxLife: 0, hue: 0, l: 0, alpha: 0, speed: 0 } as P;
      spawn(p);
      p.life = Math.random() * p.maxLife;
      ps.push(p);
    }

    let t = 0;
    let running = true;
    const onVis = () => {
      running = !document.hidden;
      if (running) loop();
    };
    document.addEventListener("visibilitychange", onVis);

    const step = () => {
      ctx!.fillStyle = "rgba(12, 8, 5, 0.045)";
      ctx!.fillRect(0, 0, W, H);
      const scale = 0.0024;
      const drift = 0.0006;
      t += 1;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        const n = noise(p.x * scale, p.y * scale + t * drift);
        const angle = n * Math.PI * 4;
        const vx = Math.cos(angle) * p.speed;
        const vy = Math.sin(angle) * p.speed;
        const x2 = p.x + vx;
        const y2 = p.y + vy;
        const hue = p.hue + Math.sin((p.life + i) * 0.01) * 8;
        ctx!.strokeStyle = `hsla(${hue}, 70%, ${p.l}%, ${p.alpha})`;
        ctx!.lineWidth = 0.7;
        ctx!.beginPath();
        ctx!.moveTo(p.x, p.y);
        ctx!.lineTo(x2, y2);
        ctx!.stroke();
        p.x = x2;
        p.y = y2;
        p.life++;
        if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20 || p.life > p.maxLife) spawn(p);
      }
    };
    const loop = () => {
      if (!running) return;
      step();
      requestAnimationFrame(loop);
    };
    loop();

    return () => {
      running = false;
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas id="bg-canvas" ref={ref} />;
}
