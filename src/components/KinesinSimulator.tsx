import React, { useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ArrowLeft, Play, RotateCcw, HelpCircle, Activity, Award, HeartPulse, Sparkles, AlertTriangle } from 'lucide-react';

interface KinesinSimulatorProps {
  onBack: () => void;
}

interface NoteItem {
  time: number;
  lane: 'L' | 'R';
  el: HTMLDivElement;
  judged: boolean;
  spawn: number;
}

export default function KinesinSimulator({ onBack }: KinesinSimulatorProps) {
  const generationRefMatchDummyKeyForInitialSetupAndSkipStateChangesOnLSystem = 1;
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  
  // HUD states for reactive fallbacks, but primary values are updated via direct DOM for performance
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [distance, setDistance] = useState<number>(0);
  const [misses, setMisses] = useState<number>(0);

  // References
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beatVizRef = useRef<HTMLDivElement | null>(null);
  
  // Game Loop States & Web Audio API
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  
  const nextNoteTime = useRef<number>(0);
  const gameTimeRef = useRef<number>(0);
  const noteLaneToggle = useRef<'L' | 'R'>('L');
  const notesRef = useRef<NoteItem[]>([]);
  
  const gameStats = useRef({
    atp: 60,
    combo: 0,
    score: 0,
    missCount: 0,
    distanceTraveled: 0,
    gameOver: false,
    started: false,
    hyperZoomTimer: 0
  });

  const legLPulseTime = useRef<number>(-999);
  const legRPulseTime = useRef<number>(-999);

  // Constants
  const BPM = 132;
  const beatDur = 60 / BPM;
  const fallDur = beatDur * 2.1;
  const hitLineFrac = 0.78;
  const HIT_WINDOW_GOOD = 0.16;
  const HIT_WINDOW_PERFECT = 0.07;
  const STEP_DIST = 5.2;
  const TUBE_RADIUS = 6;
  const BASE_FOV = 60;
  const OUTLINE_COLOR = 0x0e2224;
  const BLOOM_LAYER = 1;

  // Three.js instances
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const bloomComposerRef = useRef<EffectComposer | null>(null);
  const finalComposerRef = useRef<EffectComposer | null>(null);
  const bloomPassRef = useRef<UnrealBloomPass | null>(null);
  
  const kinesinRef = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Mesh | null>(null);
  const earLRef = useRef<THREE.Mesh | null>(null);
  const earRRef = useRef<THREE.Mesh | null>(null);
  const tailRef = useRef<THREE.Mesh | null>(null);
  const legLMeshRef = useRef<THREE.Mesh | null>(null);
  const legRMeshRef = useRef<THREE.Mesh | null>(null);
  
  const motesMintRef = useRef<THREE.Points | null>(null);
  const motesAmberRef = useRef<THREE.Points | null>(null);
  const fillLightRef = useRef<THREE.PointLight | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const skyRef = useRef<THREE.Mesh | null>(null);

  // Web Audio Initializer
  const initAudio = () => {
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtxClass();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.45;
      
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);
      
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      masterGainRef.current = masterGain;
      
      // Initialize clocks
      gameTimeRef.current = 0;
      nextNoteTime.current = 0.5;
      
      // Auto-resume if suspended
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
    } catch (err) {
      console.warn('Web Audio API is not supported or blocked in this frame:', err);
      gameTimeRef.current = 0;
      nextNoteTime.current = 0.5;
    }
  };

  const playClick = (time: number, accent: boolean) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !masterGainRef.current || ctx.state !== 'running') return;
    
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = accent ? 'triangle' : 'sine';
      osc.frequency.value = accent ? 220 : 440;
      
      const playTime = Math.max(ctx.currentTime, time);
      
      gain.gain.setValueAtTime(0.0001, playTime);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.75 : 0.45, playTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, playTime + 0.14);
      
      osc.connect(gain);
      gain.connect(masterGainRef.current);
      
      osc.start(playTime);
      osc.stop(playTime + 0.16);
    } catch (e) {
      console.warn('Failed playing oscillator click sound:', e);
    }
  };

  // Setup dynamic 3D sky texture
  const drawSierpinski = (
    ctx: CanvasRenderingContext2D,
    x1: number, y1: number,
    x2: number, y2: number,
    x3: number, y3: number,
    depth: number,
    colorA: string, colorB: string
  ) => {
    if (depth <= 0) {
      ctx.fillStyle = Math.random() < 0.5 ? colorA : colorB;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
      return;
    }
    const mx12 = (x1 + x2) / 2, my12 = (y1 + y2) / 2;
    const mx23 = (x2 + x3) / 2, my23 = (y2 + y3) / 2;
    const mx31 = (x3 + x1) / 2, my31 = (y3 + y1) / 2;
    
    drawSierpinski(ctx, x1, y1, mx12, my12, mx31, my31, depth - 1, colorA, colorB);
    drawSierpinski(ctx, mx12, my12, x2, y2, mx23, my23, depth - 1, colorA, colorB);
    drawSierpinski(ctx, mx31, my31, mx23, my23, x3, y3, depth - 1, colorA, colorB);
  };

  const makeFractalSkyTexture = () => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#10302e');
    grad.addColorStop(0.55, '#0c2426');
    grad.addColorStop(1, '#26160b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    
    const tiles = 2;
    const tileSize = size / tiles;
    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        const ox = tx * tileSize, oy = ty * tileSize;
        drawSierpinski(
          ctx,
          ox + tileSize / 2, oy + 8,
          ox + 8, oy + tileSize - 8,
          ox + tileSize - 8, oy + tileSize - 8,
          3,
          'rgba(130, 240, 210, 0.12)',
          'rgba(255, 166, 77, 0.08)'
        );
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    return tex;
  };

  const makeMicrotubuleTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#94ebcf';
    ctx.fillRect(0, 0, 128, 256);
    
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = (y / 16) % 2 === 0 ? 'rgba(75, 210, 170, 0.45)' : 'rgba(210, 255, 240, 0.35)';
      ctx.fillRect(0, y, 128, 8);
    }
    ctx.strokeStyle = 'rgba(50, 150, 120, 0.35)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 128; x += 128 / 11) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 400);
    return tex;
  };

  const buildFractalFrondGeometry = (iterations: number, segLen: number, angleDeg: number, maxSegments: number) => {
    const rules: Record<string, string> = { X: 'F+[[X]-X]-F[-FX]+X', F: 'FF' };
    let str = 'X';
    for (let i = 0; i < iterations; i++) {
      let next = '';
      for (const ch of str) {
        next += rules[ch] !== undefined ? rules[ch] : ch;
      }
      str = next;
    }
    
    const angle = (angleDeg * Math.PI) / 180;
    let pos = new THREE.Vector3(0, 0, 0);
    let dir = new THREE.Vector3(0, 1, 0);
    const stack: { p: THREE.Vector3; d: THREE.Vector3 }[] = [];
    const axisZ = new THREE.Vector3(0, 0, 1);
    const unitGeo = new THREE.CylinderGeometry(1, 1, 1, 5);
    const geoms: THREE.BufferGeometry[] = [];
    let segCount = 0;
    
    for (const ch of str) {
      if (segCount > maxSegments) break;
      if (ch === 'F') {
        const start = pos.clone();
        const end = pos.clone().addScaledVector(dir, segLen);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        const radius = 0.1 * Math.pow(0.85, segCount * 0.2);
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        const mat4 = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(radius, segLen, radius));
        const g = unitGeo.clone();
        g.applyMatrix4(mat4);
        geoms.push(g);
        pos = end;
        segCount++;
      } else if (ch === '+') {
        dir.applyAxisAngle(axisZ, angle);
      } else if (ch === '-') {
        dir.applyAxisAngle(axisZ, -angle);
      } else if (ch === '[') {
        stack.push({ p: pos.clone(), d: dir.clone() });
      } else if (ch === ']') {
        const s = stack.pop();
        if (s) {
          pos = s.p;
          dir = s.d;
        }
      }
    }
    
    return geoms.length ? mergeGeometries(geoms, false) : unitGeo;
  };

  const makeParticleField = (count: number, spread: number, color: number, size: number) => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = Math.random() * 40 - 6;
      positions[i * 3 + 2] = -Math.random() * 8000;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, mat);
  };

  const makeLabelSprite = (text: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(12, 28, 26, 0.85)';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#ffcc99';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 32);
    
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false }));
    sprite.scale.set(6, 3, 1);
    return sprite;
  };

  const withOutline = (mesh: THREE.Mesh, scaleFactor: number, outlineColor: number) => {
    const outlineMat = new THREE.MeshBasicMaterial({ color: outlineColor, side: THREE.BackSide });
    const outline = new THREE.Mesh(mesh.geometry, outlineMat);
    outline.scale.multiplyScalar(scaleFactor);
    outline.layers.enable(BLOOM_LAYER);
    mesh.add(outline);
    return outline;
  };

  const triggerLegLift = (side: 'L' | 'R') => {
    const t = performance.now() / 1000;
    if (side === 'L') {
      legLPulseTime.current = t;
    } else {
      legRPulseTime.current = t;
    }
  };

  const getLegLiftAmount = (pulseTime: number, nowSec: number) => {
    const elapsed = nowSec - pulseTime;
    if (elapsed < 0 || elapsed > LEG_LIFT_DURATION) return 0;
    return Math.sin(Math.PI * (elapsed / LEG_LIFT_DURATION));
  };

  const LEG_LIFT_DURATION = 0.3;
  const LEG_LIFT_HEIGHT = 1.0;
  const LEG_STEP_FORWARD = 0.9;
  const hipL = new THREE.Vector3(-0.8, 1.4, 0.15);
  const hipR = new THREE.Vector3(0.8, 1.4, 0.15);

  const computeFootPulse = (hip: THREE.Vector3, liftAmt: number) => {
    const restY = -0.35;
    const fy = restY + liftAmt * LEG_LIFT_HEIGHT;
    const fz = hip.z - liftAmt * LEG_STEP_FORWARD;
    return new THREE.Vector3(hip.x, fy, fz);
  };

  const updateLegGeometry = (legMesh: THREE.Mesh, hip: THREE.Vector3, footTarget: THREE.Vector3) => {
    const control = hip.clone().add(footTarget).multiplyScalar(0.5);
    control.y += 0.65; // Arch Height
    const curve = new THREE.CatmullRomCurve3([hip, control, footTarget]);
    const newGeo = new THREE.TubeGeometry(curve, 12, 0.22, 8, false);
    
    legMesh.geometry.dispose();
    legMesh.geometry = newGeo;
  };

  // --- Start Game ---
  const handleStartGame = () => {
    setIsPlaying(true);
    setIsGameOver(false);
    gameStats.current.started = true;
    gameStats.current.gameOver = false;
    gameStats.current.combo = 0;
    gameStats.current.score = 0;
    gameStats.current.missCount = 0;
    gameStats.current.distanceTraveled = 0;
    gameStats.current.atp = 60;
    
    setScore(0);
    setCombo(0);
    setDistance(0);
    setMisses(0);
    
    // Reset fallback clocks
    gameTimeRef.current = 0;
    nextNoteTime.current = 0.5;
    
    initAudio();
  };

  // Rhythm scoring hit judger
  const judgeHit = (lane: 'L' | 'R') => {
    if (gameStats.current.gameOver) return;
    
    // Auto-resume if suspended
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
    
    const now = gameTimeRef.current;
    let best: NoteItem | null = null;
    let bestDt = Infinity;
    
    for (const n of notesRef.current) {
      if (n.judged) continue;
      const dt = Math.abs(n.time - now);
      if (dt < bestDt) {
        bestDt = dt;
        best = n;
      }
    }
    
    const targetAtpElement = document.getElementById('dom-atp-inner');
    const targetComboElement = document.getElementById('dom-combo-val');
    const targetScoreElement = document.getElementById('dom-score-val');
    const targetJudgeElement = document.getElementById('dom-judge-text');
    const targetMissElement = document.getElementById('dom-miss-val');
    
    if (!best || bestDt > HIT_WINDOW_GOOD + 0.05) {
      gameStats.current.combo = 0;
      setCombo(0);
      gameStats.current.atp = Math.max(0, gameStats.current.atp - 6);
      
      if (targetComboElement) targetComboElement.textContent = '0';
      if (targetAtpElement) targetAtpElement.style.width = `${gameStats.current.atp}%`;
      showJudgeText('MISS', '#ff7d7d', targetJudgeElement);
      
      handleRegisterMiss(targetMissElement);
      return;
    }
    
    if (best.lane !== lane) {
      best.judged = true;
      best.el.remove();
      
      gameStats.current.combo = 0;
      setCombo(0);
      gameStats.current.atp = Math.max(0, gameStats.current.atp - 10);
      
      if (targetComboElement) targetComboElement.textContent = '0';
      if (targetAtpElement) targetAtpElement.style.width = `${gameStats.current.atp}%`;
      showJudgeText('WRONG LANE', '#ffb27d', targetJudgeElement);
      
      handleRegisterMiss(targetMissElement);
      return;
    }
    
    best.judged = true;
    let quality = 'GOOD';
    let gain = 1.0;
    let colorHUD = '#c9fff0';
    let atpBonus = 4;
    let points = 80;
    
    if (bestDt <= HIT_WINDOW_PERFECT) {
      quality = 'PERFECT';
      gain = 1.35;
      colorHUD = '#7dffd9';
      atpBonus = 8;
      points = 150;
    }
    
    best.el.style.transition = 'opacity .18s, transform .18s';
    best.el.style.opacity = '0';
    best.el.style.transform += ' scale(1.6)';
    const capturedEl = best.el;
    setTimeout(() => capturedEl.remove(), 200);
    
    gameStats.current.atp = Math.min(100, gameStats.current.atp + atpBonus);
    gameStats.current.combo += 1;
    gameStats.current.score += points;
    
    setScore(gameStats.current.score);
    setCombo(gameStats.current.combo);
    
    if (targetComboElement) targetComboElement.textContent = String(gameStats.current.combo);
    if (targetScoreElement) targetScoreElement.textContent = String(gameStats.current.score);
    if (targetAtpElement) targetAtpElement.style.width = `${gameStats.current.atp}%`;
    showJudgeText(quality, colorHUD, targetJudgeElement);
    
    if (quality === 'PERFECT' && gameStats.current.combo > 0 && gameStats.current.combo % 10 === 0) {
      gameStats.current.hyperZoomTimer = 1.0;
    }
    
    const speedMul = 0.55 + Math.min(gameStats.current.combo, 30) * 0.02;
    gameStats.current.distanceTraveled += STEP_DIST * gain * speedMul;
    setDistance(Math.floor(gameStats.current.distanceTraveled));
  };

  const handleRegisterMiss = (targetMissElement: HTMLElement | null) => {
    gameStats.current.missCount += 1;
    setMisses(gameStats.current.missCount);
    if (targetMissElement) {
      targetMissElement.textContent = String(gameStats.current.missCount);
    }
    if (gameStats.current.missCount >= 50) {
      triggerGameOver();
    }
  };

  const triggerGameOver = () => {
    gameStats.current.gameOver = true;
    setIsPlaying(false);
    setIsGameOver(true);
  };

  const showJudgeText = (text: string, color: string, el: HTMLElement | null) => {
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    
    const timerId = (el as any)._timer;
    if (timerId) clearTimeout(timerId);
    
    (el as any)._timer = setTimeout(() => {
      el.style.opacity = '0';
    }, 280);
  };

  const pulseKeycap = (laneId: string) => {
    const el = document.getElementById(laneId);
    if (!el) return;
    el.style.transform = 'translateY(1px) scale(0.95)';
    setTimeout(() => {
      el.style.transform = '';
    }, 80);
  };

  // WebGL Render loop & dynamic model transformations
  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;
    
    // 1. Setup scene
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0e2224, 90, 380);
    sceneRef.current = scene;
    
    // 2. Setup camera
    const camera = new THREE.PerspectiveCamera(BASE_FOV, container.clientWidth / container.clientHeight, 0.1, 1200);
    cameraRef.current = camera;
    
    // 3. WebGL Renderer
    const renderer = new THREE.WebGLRenderer({ canvas: container, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    rendererRef.current = renderer;
    
    // 4. Lights
    scene.add(new THREE.HemisphereLight(0xcdfaee, 0x1c3630, 1.3));
    const sunLight = new THREE.DirectionalLight(0xfff2df, 1.25);
    sunLight.position.set(30, 60, 20);
    scene.add(sunLight);
    sunLightRef.current = sunLight;
    
    const fillLight = new THREE.PointLight(0xffb884, 1.1, 40);
    scene.add(fillLight);
    fillLightRef.current = fillLight;
    
    // 5. Sky & Environment
    const skyGeo = new THREE.SphereGeometry(900, 32, 32);
    const skyMat = new THREE.MeshBasicMaterial({ map: makeFractalSkyTexture(), side: THREE.BackSide, fog: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);
    skyRef.current = sky;
    
    // 6. Drift Particles
    const motesMint = makeParticleField(500, 90, 0x9ffce6, 0.9);
    const motesAmber = makeParticleField(260, 100, 0xffb884, 1.1);
    scene.add(motesMint, motesAmber);
    motesMintRef.current = motesMint;
    motesAmberRef.current = motesAmber;
    
    // 7. Microtubule Tube track
    const tubeGeo = new THREE.CylinderGeometry(TUBE_RADIUS, TUBE_RADIUS, 16000, 28, 1, true);
    const tubeMat = new THREE.MeshStandardMaterial({
      map: makeMicrotubuleTexture(),
      roughness: 0.45,
      metalness: 0.15,
      emissive: 0x2fe0b8,
      emissiveIntensity: 0.4,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0, -7900);
    scene.add(tube);
    
    // 8. L-System Fractal branch decorations
    const frondGeoA = buildFractalFrondGeometry(3, 0.9, 22, 50);
    const frondGeoB = buildFractalFrondGeometry(3, 0.85, 27, 50);
    const frondMatMint = new THREE.MeshStandardMaterial({
      color: 0x1c5347,
      emissive: 0x7dffd9,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.1,
    });
    const frondMatAmber = new THREE.MeshStandardMaterial({
      color: 0x5a3a1c,
      emissive: 0xffa64d,
      emissiveIntensity: 0.75,
      roughness: 0.35,
      metalness: 0.1,
    });
    
    const propGroup = new THREE.Group();
    scene.add(propGroup);
    
    for (let i = 0; i < 150; i++) {
      const z = -8 - i * 52;
      const ang = Math.random() * Math.PI * 2;
      const distR = TUBE_RADIUS + 2 + Math.random() * 5;
      const useMint = Math.random() < 0.6;
      const geo = Math.random() < 0.5 ? frondGeoA : frondGeoB;
      const mat = useMint ? frondMatMint : frondMatAmber;
      
      const mesh = new THREE.Mesh(geo, mat);
      const px = Math.cos(ang) * distR;
      const py = Math.sin(ang) * distR * 0.6 + 4;
      mesh.position.set(px, py, z);
      
      const radialDir = new THREE.Vector3(px, py - 4, 0.0001).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), radialDir);
      mesh.rotateY(Math.random() * Math.PI * 2);
      mesh.scale.setScalar(0.7 + Math.random() * 1.3);
      propGroup.add(mesh);
    }
    
    // 9. Distance marker banners
    const markerGroup = new THREE.Group();
    scene.add(markerGroup);
    for (let i = 1; i <= 140; i++) {
      const z = -i * 50;
      const label = makeLabelSprite(`${i * 50}m`);
      label.position.set(0, TUBE_RADIUS + 6, z);
      markerGroup.add(label);
    }
    
    // 10. Kinesin Molecular Core assembly (Only bloom-glowing mesh group)
    const kinesin = new THREE.Group();
    scene.add(kinesin);
    kinesinRef.current = kinesin;
    kinesin.position.set(0, TUBE_RADIUS, 0);
    
    // Body Mesh
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.05,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
    });
    const bodyGeo = new THREE.SphereGeometry(1.3, 24, 24);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.scale.set(1, 1.05, 1.1);
    body.position.set(0, 1.85, 0);
    body.layers.enable(BLOOM_LAYER);
    kinesin.add(body);
    withOutline(body, 1.06, OUTLINE_COLOR);
    bodyRef.current = body;
    
    // Ears (Small active heads)
    const earMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.1,
      emissive: 0xffffff,
      emissiveIntensity: 0.65,
    });
    const earGeo = new THREE.SphereGeometry(0.36, 16, 16);
    const earL = new THREE.Mesh(earGeo, earMat);
    earL.position.set(-0.5, 2.7, 0.5);
    earL.layers.enable(BLOOM_LAYER);
    
    const earR = new THREE.Mesh(earGeo, earMat);
    earR.position.set(0.5, 2.7, 0.5);
    earR.layers.enable(BLOOM_LAYER);
    
    kinesin.add(earL, earR);
    withOutline(earL, 1.15, OUTLINE_COLOR);
    withOutline(earR, 1.15, OUTLINE_COLOR);
    earLRef.current = earL;
    earRRef.current = earR;
    
    // Tail
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.05,
      emissive: 0xffffff,
      emissiveIntensity: 0.5,
    });
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), tailMat);
    tail.position.set(0, 1.7, 1.15);
    tail.layers.enable(BLOOM_LAYER);
    kinesin.add(tail);
    withOutline(tail, 1.18, OUTLINE_COLOR);
    tailRef.current = tail;
    
    // Arching tubular legs
    const legLMesh = new THREE.Mesh(new THREE.BufferGeometry(), frondMatMint);
    legLMesh.layers.enable(BLOOM_LAYER);
    kinesin.add(legLMesh);
    legLMeshRef.current = legLMesh;
    
    const legRMesh = new THREE.Mesh(new THREE.BufferGeometry(), frondMatMint);
    legRMesh.layers.enable(BLOOM_LAYER);
    kinesin.add(legRMesh);
    legRMeshRef.current = legRMesh;
    
    // 11. Selective Bloom Composer rendering stack
    const bloomComposer = new EffectComposer(renderer);
    bloomComposer.renderToScreen = false;
    bloomComposer.addPass(new RenderPass(scene, camera));
    
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.55, 0.45, 0.35);
    bloomComposer.addPass(bloomPass);
    bloomPassRef.current = bloomPass;
    bloomComposerRef.current = bloomComposer;
    
    const mixPass = new ShaderPass(
      new THREE.ShaderMaterial({
        uniforms: {
          baseTexture: { value: null },
          bloomTexture: { value: bloomComposer.renderTarget2.texture },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D baseTexture;
          uniform sampler2D bloomTexture;
          varying vec2 vUv;
          void main() {
            vec4 base = texture2D(baseTexture, vUv);
            vec4 bloom = texture2D(bloomTexture, vUv);
            gl_FragColor = base + bloom;
          }
        `,
      }),
      'baseTexture'
    );
    mixPass.needsSwap = true;
    
    const finalComposer = new EffectComposer(renderer);
    finalComposer.addPass(new RenderPass(scene, camera));
    finalComposer.addPass(mixPass);
    finalComposerRef.current = finalComposer;
    
    // Selective render utilities
    const bloomLayer = new THREE.Layers();
    bloomLayer.set(BLOOM_LAYER);
    
    const hideNonBloomed = (obj: any) => {
      const isRenderable = obj.isMesh || obj.isPoints || obj.isSprite || obj.isLine;
      if (isRenderable && bloomLayer.test(obj.layers) === false) {
        obj.userData.__bloomHidden = true;
        obj.visible = false;
      }
    };
    
    const restoreVisibility = (obj: any) => {
      if (obj.userData && obj.userData.__bloomHidden) {
        obj.visible = true;
        delete obj.userData.__bloomHidden;
      }
    };
    
    const renderWithSelectiveBloom = () => {
      scene.traverse(hideNonBloomed);
      bloomComposer.render();
      scene.traverse(restoreVisibility);
      finalComposer.render();
    };
    
    // 12. Primary Animation frame loop
    const clock = new THREE.Clock();
    let animationId: number;
    
    const animate = () => {
      animationId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      
      const isPlayingLocal = gameStats.current.started && !gameStats.current.gameOver;
      
      // Scheduler ticking
      if (isPlayingLocal) {
        // Sync with AudioContext if it's running, otherwise use frame-based delta increment
        if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
          gameTimeRef.current = audioCtxRef.current.currentTime;
        } else {
          gameTimeRef.current += dt;
        }
        
        const now = gameTimeRef.current;
        
        // Rhythmic spawn scheduler
        while (nextNoteTime.current < now + 0.6) {
          const accent = noteLaneToggle.current === 'L';
          playClick(nextNoteTime.current, accent);
          
          // Spawn DOM tile overlay
          const laneChar = noteLaneToggle.current;
          const laneContainer = document.getElementById(laneChar === 'L' ? 'lane-l-container' : 'lane-r-container');
          
          if (laneContainer) {
            const el = document.createElement('div');
            el.className = `tile ${laneChar === 'L' ? 'tileL' : 'tileR'}`;
            laneContainer.appendChild(el);
            
            notesRef.current.push({
              time: nextNoteTime.current,
              lane: laneChar,
              el,
              judged: false,
              spawn: now,
            });
          }
          
          noteLaneToggle.current = noteLaneToggle.current === 'L' ? 'R' : 'L';
          nextNoteTime.current += beatDur;
        }
        
        // Expire timed-out notes
        const targetAtpElement = document.getElementById('dom-atp-inner');
        const targetComboElement = document.getElementById('dom-combo-val');
        const targetMissElement = document.getElementById('dom-miss-val');
        
        for (let i = notesRef.current.length - 1; i >= 0; i--) {
          const n = notesRef.current[i];
          if (!n.judged && now - n.time > HIT_WINDOW_GOOD + 0.05) {
            n.judged = true;
            n.el.remove();
            
            gameStats.current.combo = 0;
            setCombo(0);
            gameStats.current.atp = Math.max(0, gameStats.current.atp - 8);
            
            if (targetComboElement) targetComboElement.textContent = '0';
            if (targetAtpElement) targetAtpElement.style.width = `${gameStats.current.atp}%`;
            
            handleRegisterMiss(targetMissElement);
            notesRef.current.splice(i, 1);
            continue;
          }
          if (n.judged) {
            notesRef.current.splice(i, 1);
          }
        }
        
        // Move rhythmic tiles along lane height
        const laneHeight = laneContainerRef.current?.clientHeight || 400;
        for (const n of notesRef.current) {
          const progress = 1 - (n.time - now) / fallDur;
          n.el.style.top = `${progress * (laneHeight * hitLineFrac)}px`;
        }
        
        // Beat sound Visualizer spectrum
        if (analyserRef.current && beatVizRef.current && audioCtxRef.current && audioCtxRef.current.state === 'running') {
          const data = new Uint8Array(analyserRef.current.frequencyBinCount);
          analyserRef.current.getByteFrequencyData(data);
          const childBars = beatVizRef.current.children;
          for (let bIdx = 0; bIdx < childBars.length; bIdx++) {
            const barEl = childBars[bIdx] as HTMLElement;
            if (barEl) {
              const v = data[bIdx % data.length] / 255;
              barEl.style.height = `${4 + v * 42}px`;
              barEl.style.opacity = String(0.4 + v * 0.6);
            }
          }
        }
        
        // Drain ATP over time
        gameStats.current.atp = Math.max(0, gameStats.current.atp - dt * 0.6);
        if (targetAtpElement) targetAtpElement.style.width = `${gameStats.current.atp}%`;
        if (gameStats.current.atp <= 0) {
          triggerGameOver();
        }
      }
      
      // Leg movement interpolation
      const nowSec = performance.now() / 1000;
      const liftL = getLegLiftAmount(legLPulseTime.current, nowSec);
      const liftR = getLegLiftAmount(legRPulseTime.current, nowSec);
      
      const footL = computeFootPulse(hipL, liftL);
      const footR = computeFootPulse(hipR, liftR);
      
      if (legLMeshRef.current) updateLegGeometry(legLMeshRef.current, hipL, footL);
      if (legRMeshRef.current) updateLegGeometry(legRMeshRef.current, hipR, footR);
      
      const bounce = Math.max(liftL, liftR);
      if (bodyRef.current) bodyRef.current.position.y = 1.85 + bounce * 0.12;
      if (earLRef.current) earLRef.current.position.y = 2.7 + bounce * 0.12;
      if (earRRef.current) earRRef.current.position.y = 2.7 + bounce * 0.12;
      if (tailRef.current) tailRef.current.position.y = 1.7 + bounce * 0.12;
      
      // Swaying forward camera alignment
      const sway = Math.sin(gameStats.current.distanceTraveled * 0.025) * 2.0;
      kinesin.position.x = sway;
      kinesin.position.z = -gameStats.current.distanceTraveled;
      
      motesMint.rotation.y += dt * 0.01;
      motesAmber.rotation.y -= dt * 0.008;
      
      if (fillLightRef.current) {
        fillLightRef.current.position.set(sway, TUBE_RADIUS + 3, kinesin.position.z + 4);
      }
      
      // Hyper Zoom camera fov modifier
      if (gameStats.current.hyperZoomTimer > 0) {
        gameStats.current.hyperZoomTimer = Math.max(0, gameStats.current.hyperZoomTimer - dt * 1.4);
      }
      const fovTarget = BASE_FOV - gameStats.current.hyperZoomTimer * 16;
      camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-10 * dt));
      camera.updateProjectionMatrix();
      
      if (bloomPassRef.current) {
        bloomPassRef.current.strength = 0.55 + gameStats.current.hyperZoomTimer * 0.9;
      }
      
      const camDist = 11 - gameStats.current.hyperZoomTimer * 3;
      const camTargetPos = new THREE.Vector3(sway, TUBE_RADIUS + 4.6, kinesin.position.z + camDist);
      camera.position.lerp(camTargetPos, 1 - Math.exp(-8 * dt));
      
      const lookTarget = new THREE.Vector3(sway, TUBE_RADIUS + 1.6, kinesin.position.z - 12);
      camera.lookAt(lookTarget);
      
      sky.position.copy(camera.position);
      
      if (sunLightRef.current) {
        sunLightRef.current.position.set(sway + 30, 60, kinesin.position.z + 20);
        sunLightRef.current.target.position.set(sway, 0, kinesin.position.z);
        sunLightRef.current.target.updateMatrixWorld();
      }
      
      // Dual-pass composite rendering
      renderWithSelectiveBloom();
    };
    
    animate();
    
    // Window Resizer bind
    const handleResize = () => {
      if (!rendererRef.current || !cameraRef.current || !bloomComposerRef.current || !finalComposerRef.current) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      
      cameraRef.current.aspect = width / height;
      cameraRef.current.updateProjectionMatrix();
      
      rendererRef.current.setSize(width, height);
      bloomComposerRef.current.setSize(width, height);
      finalComposerRef.current.setSize(width, height);
    };
    
    window.addEventListener('resize', handleResize);
    
    // Cleanups
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [generationRefMatchDummyKeyForInitialSetupAndSkipStateChangesOnLSystem]);

  // Track lanes dimension ref
  const laneContainerRef = useRef<HTMLDivElement | null>(null);

  // Key event bindings
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isPlaying || isGameOver) return;
      const key = e.key.toLowerCase();
      if (key === 'a') {
        judgeHit('L');
        pulseKeycap('cap-l');
        triggerLegLift('L');
      } else if (key === 'd') {
        judgeHit('R');
        pulseKeycap('cap-r');
        triggerLegLift('R');
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPlaying, isGameOver]);

  return (
    <div className="flex flex-col min-h-screen text-slate-100 bg-[#0d2224] relative overflow-hidden">
      {/* GL Canvas Frame background */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block z-0" />

      {/* Head HUD Overlay */}
      <div className="absolute top-4 left-4 right-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 z-10 pointer-events-none">
        
        {/* Left Side: Stats and ATP */}
        <div className="flex flex-col gap-3 w-full md:w-auto">
          {/* Back Action button (Accepts mouse clicks) */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              onClick={onBack}
              className="p-2.5 bg-[#18282c]/80 hover:bg-[#1f353a] text-emerald-400 border border-emerald-500/20 rounded-xl transition-colors backdrop-blur flex items-center gap-1.5 font-semibold text-xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>대시보드</span>
            </button>
            <div className="px-3 py-1 bg-[#18282c]/80 backdrop-blur border border-emerald-500/20 rounded-xl text-[11px] text-emerald-300 font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 animate-spin text-amber-400" />
              <span>Kinesin 3D Runner</span>
            </div>
          </div>

          {/* ATP Gauge bar panel */}
          <div className="w-64 p-3 bg-[#18282c]/65 border border-emerald-500/15 rounded-xl backdrop-blur">
            <div className="flex justify-between items-center text-[10px] tracking-wider text-emerald-300/80 mb-1.5 font-bold">
              <span>ATP ENERGY GAUGE</span>
              <span className="font-mono text-amber-400">DDS DRIVE</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-950/70 overflow-hidden border border-slate-900">
              <div
                id="dom-atp-inner"
                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300 transition-all duration-150 shadow-[0_0_12px_rgba(251,191,36,0.6)]"
                style={{ width: '60%' }}
              />
            </div>
          </div>
        </div>

        {/* Center Flash Judge Text */}
        <div className="absolute top-[320%] left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            id="dom-judge-text"
            className="text-4xl font-extrabold tracking-widest uppercase transition-opacity duration-75 text-center font-mono"
            style={{ opacity: 0, textShadow: '0 0 20px currentColor' }}
          >
            PERFECT
          </div>
        </div>

        {/* Right Side Score Panel */}
        <div className="flex items-center gap-3 self-end md:self-auto">
          {/* Miss indicators and Distance */}
          <div className="p-3 bg-[#18282c]/65 border border-emerald-500/15 rounded-xl backdrop-blur flex flex-col items-end text-right min-w-[140px]">
            <span className="text-[10px] tracking-widest text-emerald-300/80 uppercase font-bold">Distance & Misses</span>
            <div className="text-sm font-extrabold mt-1">
              <span className="text-amber-300 font-mono text-md">{distance}</span>m
              <span className="text-slate-500 mx-2">·</span>
              <span className="text-rose-400 font-mono text-xs">MISS <span id="dom-miss-val">0</span>/50</span>
            </div>
          </div>

          {/* Combo & Score Counter */}
          <div className="p-3 bg-[#18282c]/65 border border-emerald-500/15 rounded-xl backdrop-blur flex flex-col items-end text-right min-w-[140px]">
            <span className="text-[10px] tracking-widest text-emerald-300/80 uppercase font-bold">RHYTHM MULTIPLIER</span>
            <div id="dom-combo-val" className="text-2xl font-black text-emerald-300 leading-tight font-mono">
              0
            </div>
            <div className="text-[10px] text-slate-400 font-bold tracking-widest uppercase mt-0.5">
              COMBO · SCORE <span id="dom-score-val" className="text-emerald-400 font-mono">{score}</span>
            </div>
          </div>
        </div>

      </div>

      {/* Falling Lanes Frame - Accepts click interactions directly to bypass iframe keyboard focus issues! */}
      <div
        ref={laneContainerRef}
        className="absolute inset-0 flex justify-center pointer-events-none z-10"
      >
        {/* Lane Left (A key) */}
        <div className="w-24 border-r border-emerald-500/10 bg-emerald-500/03 h-full relative flex flex-col items-center pointer-events-auto">
          {/* Overlay click block trigger to simulate A key */}
          <div
            onClick={() => {
              judgeHit('L');
              pulseKeycap('cap-l');
              triggerLegLift('L');
            }}
            className="absolute inset-0 cursor-pointer hover:bg-emerald-500/05 active:bg-emerald-500/10 transition-colors"
          />
          
          <div id="lane-l-container" className="absolute top-0 bottom-[22%] w-full" />
          
          {/* Hitline target */}
          <div className="absolute w-full h-[3px] bg-emerald-400 bottom-[22%] shadow-[0_0_10px_#10b981] opacity-70" />
          
          {/* Virtual keycap for visual feedbacks */}
          <div
            id="cap-l"
            className="absolute bottom-[10%] w-12 h-12 rounded-xl border-2 border-emerald-400 bg-slate-950/80 flex items-center justify-center font-black text-xl text-emerald-300 font-mono transition-transform duration-75"
          >
            A
          </div>
        </div>

        {/* Lane Right (D key) */}
        <div className="w-24 border-l border-amber-500/10 bg-amber-500/03 h-full relative flex flex-col items-center pointer-events-auto">
          {/* Overlay click block trigger to simulate D key */}
          <div
            onClick={() => {
              judgeHit('R');
              pulseKeycap('cap-r');
              triggerLegLift('R');
            }}
            className="absolute inset-0 cursor-pointer hover:bg-amber-500/05 active:bg-amber-500/10 transition-colors"
          />

          <div id="lane-r-container" className="absolute top-0 bottom-[22%] w-full" />
          
          {/* Hitline target */}
          <div className="absolute w-full h-[3px] bg-amber-400 bottom-[22%] shadow-[0_0_10px_#fbbf24] opacity-70" />
          
          {/* Virtual keycap for visual feedbacks */}
          <div
            id="cap-r"
            className="absolute bottom-[10%] w-12 h-12 rounded-xl border-2 border-amber-400 bg-slate-950/80 flex items-center justify-center font-black text-xl text-amber-300 font-mono transition-transform duration-75"
          >
            D
          </div>
        </div>
      </div>

      {/* Sound spectrum visualizer container */}
      <div
        ref={beatVizRef}
        className="absolute bottom-4 left-[20%] right-[20%] h-12 flex items-end gap-0.5 justify-center pointer-events-none z-10 opacity-70"
      >
        {Array.from({ length: 48 }).map((_, i) => (
          <div key={i} className="flex-1 bg-emerald-300 rounded-t-sm h-1 transition-all duration-75" style={{ opacity: 0.5 }} />
        ))}
      </div>

      {/* Guide Help info bar */}
      <div className="absolute bottom-4 left-4 right-4 bg-[#14282a]/75 border border-emerald-500/15 backdrop-blur-md rounded-2xl p-3 flex items-center justify-between gap-4 text-xs text-slate-300 z-10">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-emerald-400" />
          <p>
            타일이 히트라인에 도달하는 즉시 <strong className="text-white">A 또는 D 키</strong>를 누르거나 <strong className="text-white">라인을 직접 탭</strong>하여 전진 속도와 에너지를 충전하세요.
          </p>
        </div>
        <span className="text-[10px] text-emerald-400 font-mono hidden md:inline-block">BPM 132 · Molecular Grid</span>
      </div>

      {/* 1. START OVERLAY */}
      {!isPlaying && !isGameOver && (
        <div className="absolute inset-0 bg-slate-950/90 backdrop-blur flex flex-col items-center justify-center text-center p-6 z-40">
          <div className="max-w-md bg-[#102528] border border-emerald-500/20 p-8 rounded-3xl shadow-2xl">
            <div className="w-16 h-16 bg-emerald-950/50 border border-emerald-500/30 text-emerald-400 rounded-2xl flex items-center justify-center mb-6 mx-auto shadow-lg shadow-emerald-500/10">
              <DnaIcon className="w-8 h-8 animate-spin" />
            </div>
            
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight mb-3">
              FRACTAL KINESIN 3D
            </h1>
            
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              민트빛 미세소관 궤도와 주황빛으로 빛나는 나노 키네신 분자의 가동 경로를 따라, 리듬에 맞춰 A / D 건반을 탭하여 세포 속을 성큼성큼 나아가게 하세요!
            </p>
            
            <button
              onClick={handleStartGame}
              className="px-8 py-3 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 active:scale-95 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition-all cursor-pointer"
            >
              실험 가동 개시 (SPACE / CLICK)
            </button>
          </div>
        </div>
      )}

      {/* 2. GAME OVER OVERLAY */}
      {isGameOver && (
        <div className="absolute inset-0 bg-slate-950/95 backdrop-blur flex flex-col items-center justify-center text-center p-6 z-40">
          <div className="max-w-md bg-slate-900 border border-rose-500/20 p-8 rounded-3xl shadow-2xl">
            <div className="w-16 h-16 bg-rose-950/50 border border-rose-500/30 text-rose-500 rounded-2xl flex items-center justify-center mb-6 mx-auto shadow-lg">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <h1 className="text-2xl md:text-3xl font-black text-rose-400 tracking-tight mb-2">
              MISSION COMPLETED / SUSPENDED
            </h1>
            
            <p className="text-xs text-slate-400 leading-relaxed mb-6">
              놓친 타이밍이 허용 범위를 초과하여 키네신 나노 캡슐 모터 가동이 정지되었습니다.
            </p>

            <div className="grid grid-cols-2 gap-4 bg-slate-950/60 p-4 rounded-2xl border border-slate-800 mb-6">
              <div className="text-center">
                <span className="text-[10px] text-slate-500 uppercase font-bold">최종 전진 거리</span>
                <p className="text-lg font-black text-amber-400 mt-1 font-mono">{distance}m</p>
              </div>
              <div className="text-center">
                <span className="text-[10px] text-slate-500 uppercase font-bold">최종 획득 스코어</span>
                <p className="text-lg font-black text-emerald-400 mt-1 font-mono">{score}점</p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={onBack}
                className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                연구실 퇴장
              </button>
              <button
                onClick={handleStartGame}
                className="flex-1 py-3 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 active:scale-95 text-white text-xs font-bold rounded-xl shadow-lg transition-all cursor-pointer"
              >
                실험 재시도
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Custom Micro Inline Icons
function DnaIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      {...props}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12a7.5 7.5 0 0015 0m-15 0a7.5 7.5 0 1115 0m-15 0H3m16.5 0H21m-1.5 0H12m-8.457 3.077l1.41-.513m14.095-5.128l1.41-.513M5.106 17.785l1.15-.827m11.488-8.27l1.15-.827M8.14 21.27l.707-1.03m10.306-15.02l.707-1.03m-4.813 18.05l-.34-1.21m-4.813-17.14l-.34-1.21M17.07 19.33l-1.15-.827m-11.488-8.27l-1.15-.827m14.095 5.128l-1.41-.513m-14.095-5.128l-1.41-.513" />
    </svg>
  );
}
