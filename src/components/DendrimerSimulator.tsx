import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Play, Pause, RotateCcw, HelpCircle, Dna, Shield, AlertTriangle, Cpu, Layers } from 'lucide-react';

interface DendrimerSimulatorProps {
  onBack: () => void;
}

interface DrugMolecule {
  origR: number;
  theta: number;
  phi: number;
  x: number;
  y: number;
  z: number;
  escaped: boolean;
  escapeSpeed: number;
  escapeDir: { x: number; y: number; z: number };
}

export default function DendrimerSimulator({ onBack }: DendrimerSimulatorProps) {
  const [activeTab, setActiveTab] = useState<'theory' | 'simulator'>('theory');

  // Parameters
  const [generation, setGeneration] = useState<number>(3);
  const [drugType, setDrugType] = useState<'internal' | 'surface'>('internal');
  const [surfaceCharge, setSurfaceCharge] = useState<'positive' | 'neutral' | 'negative'>('neutral');
  const [hasLigand, setHasLigand] = useState<boolean>(false);

  // Simulation play state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [animTime, setAnimTime] = useState<number>(0);
  const [statusText, setStatusText] = useState<string>('대기 중');

  // 3D Canvas Transform States
  const rotX = useRef<number>(0.3);
  const rotY = useRef<number>(0.5);
  const scale = useRef<number>(1.0);
  const isDragging = useRef<boolean>(false);
  const lastMouseX = useRef<number>(0);
  const lastMouseY = useRef<number>(0);

  // Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameId = useRef<number | null>(null);
  const drugMolecules = useRef<DrugMolecule[]>([]);

  // Derived Specifications & Performance Matrix math
  const calculateStats = () => {
    const sizeMap = [0, 1.5, 2.5, 4.5, 7.2, 10.5];
    const size = sizeMap[generation];
    const branches = Math.pow(2, generation + 1);

    let capacityVal = 0;
    if (drugType === 'internal') {
      capacityVal = Math.max(5, (generation - 1) * 12);
    } else {
      capacityVal = branches * 0.8;
    }

    let toxicityVal = 10;
    if (surfaceCharge === 'positive') {
      toxicityVal = generation * 18 + 10;
    } else if (surfaceCharge === 'neutral') {
      toxicityVal = 5 + generation * 1.5;
    } else {
      toxicityVal = 12 + generation * 3;
    }

    let epr = 0;
    if (size < 2.0) epr = 20;
    else if (size < 4.0) epr = 65;
    else if (size <= 8.0) epr = 92;
    else epr = 75;

    if (surfaceCharge === 'neutral') epr += 8;

    let endo = 0;
    if (hasLigand) {
      endo = 95;
    } else {
      if (surfaceCharge === 'positive') endo = 72;
      else if (surfaceCharge === 'negative') endo = 40;
      else endo = 25;
    }

    let score = Math.round(epr * 0.45 + endo * 0.55);
    if (toxicityVal > 60) {
      score = Math.max(10, score - Math.round((toxicityVal - 60) * 0.5));
    }

    return {
      size,
      branches,
      capacity: Math.round(capacityVal),
      toxicity: Math.round(toxicityVal),
      epr: Math.min(100, Math.round(epr)),
      endo: Math.min(100, Math.round(endo)),
      score: Math.min(100, Math.round(score)),
    };
  };

  const stats = calculateStats();

  // Drug Molecule Initialization
  const generateDrugs = () => {
    const arr: DrugMolecule[] = [];
    const count = stats.capacity;

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);

      if (drugType === 'internal') {
        const r = (Math.random() * 0.4 + 0.15) * 120 * (generation / 3);
        arr.push({
          origR: r,
          theta,
          phi,
          x: r * Math.sin(phi) * Math.cos(theta),
          y: r * Math.sin(phi) * Math.sin(theta),
          z: r * Math.cos(phi),
          escaped: false,
          escapeSpeed: Math.random() * 2 + 1.5,
          escapeDir: {
            x: Math.sin(phi) * Math.cos(theta),
            y: Math.sin(phi) * Math.sin(theta),
            z: Math.cos(phi),
          },
        });
      } else {
        const r = 130 * (generation / 3) + 10;
        arr.push({
          origR: r,
          theta,
          phi,
          x: r * Math.sin(phi) * Math.cos(theta),
          y: r * Math.sin(phi) * Math.sin(theta),
          z: r * Math.cos(phi),
          escaped: false,
          escapeSpeed: Math.random() * 3 + 2,
          escapeDir: {
            x: Math.sin(phi) * Math.cos(theta),
            y: Math.sin(phi) * Math.sin(theta),
            z: Math.cos(phi),
          },
        });
      }
    }
    drugMolecules.current = arr;
  };

  // Re-generate drugs on design parameters change
  useEffect(() => {
    generateDrugs();
    setAnimTime(0);
    setIsPlaying(false);
    setStatusText('대기 중');
  }, [generation, drugType, surfaceCharge, hasLigand]);

  // Handle Resize of the Canvas
  const setupCanvasSize = () => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentNode) return;
    const parent = canvas.parentNode as HTMLElement;
    canvas.width = parent.clientWidth;
    canvas.height = parent.clientHeight || 480;
  };

  useEffect(() => {
    setupCanvasSize();
    window.addEventListener('resize', setupCanvasSize);
    return () => {
      window.removeEventListener('resize', setupCanvasSize);
    };
  }, [activeTab]);

  // Main canvas animation logic
  useEffect(() => {
    if (activeTab !== 'simulator') {
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let localAnimTime = animTime;

    const drawBackground = () => {
      // Draw cellular target
      ctx.beginPath();
      ctx.arc(canvas.width - 60, canvas.height / 2, 90, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.2)';
      ctx.lineWidth = 4;
      ctx.setLineDash([5, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.04)';
      ctx.fill();

      ctx.fillStyle = 'rgba(244, 63, 94, 0.6)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('표적 활성화 암 조직', canvas.width - 150, canvas.height / 2 + 110);
    };

    // 3D Tree Renderer - Parametric Signature Cleaned up
    const drawDendrimerTree = (
      x: number,
      y: number,
      z: number,
      theta: number,
      phi: number,
      curGen: number,
      maxGen: number,
      rxVal: number,
      ryVal: number
    ) => {
      if (curGen > maxGen) return;

      const rx1 = x;
      const ry1 = y * Math.cos(rxVal) - z * Math.sin(rxVal);
      const rz1 = y * Math.sin(rxVal) + z * Math.cos(rxVal);

      const rx2 = rx1 * Math.cos(ryVal) + rz1 * Math.sin(ryVal);
      const ry2 = ry1;
      const rz2 = -rx1 * Math.sin(ryVal) + rz1 * Math.cos(ryVal);

      const cx = canvas.width / 2 + rx2 * scale.current;
      const cy = canvas.height / 2 + ry2 * scale.current;
      const nodeSize = Math.max(1, (3 - curGen * 0.4) * (1 + rz2 * 0.002) * scale.current);

      let terminalColor = '#f59e0b'; // Positive: orange-yellow
      if (surfaceCharge === 'neutral') terminalColor = '#10b981'; // Neutral: emerald (PEGylated)
      if (surfaceCharge === 'negative') terminalColor = '#f43f5e'; // Negative: pink-red

      const coreColor = '#3b82f6';
      const branchColor = '#818cf8';

      ctx.beginPath();
      if (curGen === 0) {
        ctx.arc(cx, cy, 6 * scale.current, 0, Math.PI * 2);
        ctx.fillStyle = coreColor;
        ctx.shadowColor = coreColor;
        ctx.shadowBlur = 8;
      } else if (curGen === maxGen) {
        ctx.arc(cx, cy, 4.5 * scale.current, 0, Math.PI * 2);
        ctx.fillStyle = terminalColor;
        ctx.shadowColor = terminalColor;
        ctx.shadowBlur = 4;
      } else {
        ctx.arc(cx, cy, nodeSize, 0, Math.PI * 2);
        ctx.fillStyle = branchColor;
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;

      // Draw surface target ligand if checked
      if (curGen === maxGen && hasLigand && curGen % 2 === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, 8 * scale.current, 0, Math.PI * 2);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.2 * scale.current;
        ctx.stroke();
      }

      const numBranches = curGen === 0 ? 4 : 2;
      const len = 42 * (1.2 / (curGen + 1)) * (generation / 3);

      for (let i = 0; i < numBranches; i++) {
        let nextTheta, nextPhi;
        if (curGen === 0) {
          nextTheta = (Math.PI / 2) * i;
          nextPhi = Math.PI / 4 + (i % 2) * (Math.PI / 2);
        } else {
          nextTheta = theta + (i === 0 ? 0.45 : -0.45);
          nextPhi = phi + (i === 0 ? 0.45 : -0.45);
        }

        const nx = x + len * Math.sin(nextPhi) * Math.cos(nextTheta);
        const ny = y + len * Math.sin(nextPhi) * Math.sin(nextTheta);
        const nz = z + len * Math.cos(nextPhi);

        const nrx1 = nx;
        const nry1 = ny * Math.cos(rxVal) - nz * Math.sin(rxVal);
        const nrz1 = ny * Math.sin(rxVal) + nz * Math.cos(rxVal);

        const nrx2 = nrx1 * Math.cos(ryVal) + nrz1 * Math.sin(ryVal);
        const nry2 = nry1;

        const ncx = canvas.width / 2 + nrx2 * scale.current;
        const ncy = canvas.height / 2 + nry2 * scale.current;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ncx, ncy);
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.45)';
        ctx.lineWidth = Math.max(0.5, (3 - curGen * 0.6) * scale.current);
        ctx.stroke();

        // Recursive tree builder
        drawDendrimerTree(nx, ny, nz, nextTheta, nextPhi, curGen + 1, maxGen, rxVal, ryVal);
      }
    };

    // Draw active drugs (particles) escaping/released
    const drawDrugs = (rxVal: number, ryVal: number) => {
      drugMolecules.current.forEach((d) => {
        let dx = d.x;
        let dy = d.y;
        let dz = d.z;

        if (d.escaped) {
          const offset = localAnimTime * d.escapeSpeed;
          dx += d.escapeDir.x * offset;
          dy += d.escapeDir.y * offset;
          dz += d.escapeDir.z * offset;
        }

        const rx1 = dx;
        const ry1 = dy * Math.cos(rxVal) - dz * Math.sin(rxVal);
        const rz1 = dy * Math.sin(rxVal) + dz * Math.cos(rxVal);

        const rx2 = rx1 * Math.cos(ryVal) + rz1 * Math.sin(ryVal);
        const ry2 = ry1;

        const cx = canvas.width / 2 + rx2 * scale.current;
        const cy = canvas.height / 2 + ry2 * scale.current;

        let alpha = 1.0;
        if (d.escaped) {
          alpha = Math.max(0, 1 - localAnimTime / 120);
        }

        ctx.beginPath();
        ctx.arc(cx, cy, 3 * scale.current, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(52, 211, 153, ${alpha})`;
        ctx.shadowColor = '#34d399';
        ctx.shadowBlur = d.escaped ? 2 : 4;
        ctx.fill();
        ctx.shadowBlur = 0;
      });
    };

    const loop = () => {
      ctx.fillStyle = '#060a16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (!isDragging.current) {
        rotY.current += 0.003;
        rotX.current += 0.001;
      }

      drawBackground();
      drawDendrimerTree(0, 0, 0, 0, 0, 0, generation, rotX.current, rotY.current);

      if (isPlaying) {
        localAnimTime += 1;
        setAnimTime(localAnimTime);

        const releaseRate = drugType === 'surface' ? 0.04 : 0.015;

        drugMolecules.current.forEach((d) => {
          if (!d.escaped && Math.random() < releaseRate) {
            d.escaped = true;
          }
        });

        if (localAnimTime > 120) {
          setIsPlaying(false);
          setStatusText('평가 완료');
        }
      }

      drawDrugs(rotX.current, rotY.current);
      animFrameId.current = requestAnimationFrame(loop);
    };

    loop();

    return () => {
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);
    };
  }, [generation, drugType, surfaceCharge, hasLigand, isPlaying, activeTab, animTime]);

  // Drag handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDragging.current = true;
    lastMouseX.current = e.clientX;
    lastMouseY.current = e.clientY;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDragging.current) {
      const deltaX = e.clientX - lastMouseX.current;
      const deltaY = e.clientY - lastMouseY.current;
      rotY.current += deltaX * 0.007;
      rotX.current += deltaY * 0.007;
      lastMouseX.current = e.clientX;
      lastMouseY.current = e.clientY;
    }
  };

  const handleMouseUp = () => {
    isDragging.current = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    scale.current -= e.deltaY * 0.001;
    scale.current = Math.max(0.6, Math.min(1.8, scale.current));
  };

  // Touch Support
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      isDragging.current = true;
      lastMouseX.current = e.touches[0].clientX;
      lastMouseY.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (isDragging.current && e.touches.length === 1) {
      const deltaX = e.touches[0].clientX - lastMouseX.current;
      const deltaY = e.touches[0].clientY - lastMouseY.current;
      rotY.current += deltaX * 0.007;
      rotX.current += deltaY * 0.007;
      lastMouseX.current = e.touches[0].clientX;
      lastMouseY.current = e.touches[0].clientY;
    }
  };

  // Custom Inline SVG Spline Graph for Drug Release Accumulation Profile
  const renderAccumulationChart = () => {
    const dataPoints: number[] = [0];
    const peakVal = stats.score;

    for (let i = 1; i <= 10; i++) {
      const fraction = Math.sin((i / 10) * (Math.PI / 2));
      const variation = 0.88 + (Math.sin(i * 1.5) * 0.05); // deterministic pseudorandom wave
      dataPoints.push(Math.round(Math.min(100, peakVal * fraction * variation)));
    }

    // Map data points to SVG coordinates
    const chartWidth = 500;
    const chartHeight = 150;
    const padding = 20;

    const points = dataPoints.map((val, idx) => {
      const x = padding + (idx / 10) * (chartWidth - padding * 2);
      const y = chartHeight - padding - (val / 100) * (chartHeight - padding * 2);
      return { x, y, val };
    });

    // Generate spline path or polyline
    const pathD = points.reduce((acc, p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      // Smooth spline interpolation curve points
      const prev = points[idx - 1];
      const cpX1 = prev.x + (p.x - prev.x) / 2;
      const cpY1 = prev.y;
      const cpX2 = prev.x + (p.x - prev.x) / 2;
      const cpY2 = p.y;
      return `${acc} C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${p.x} ${p.y}`;
    }, '');

    // Fill path underneath
    const fillD = `${pathD} L ${points[points.length - 1].x} ${chartHeight - padding} L ${points[0].x} ${chartHeight - padding} Z`;

    return (
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-full">
        {/* Grid lines */}
        {[0, 25, 50, 75, 100].map((yVal) => {
          const y = chartHeight - padding - (yVal / 100) * (chartHeight - padding * 2);
          return (
            <g key={yVal}>
              <line
                x1={padding}
                y1={y}
                x2={chartWidth - padding}
                y2={y}
                stroke="rgba(71, 85, 105, 0.15)"
                strokeWidth={1}
              />
              <text x={2} y={y + 4} fill="#64748b" className="text-[9px] font-mono">
                {yVal}%
              </text>
            </g>
          );
        })}

        {/* Shaded Area Fill */}
        <path d={fillD} fill="url(#grad-blue)" opacity="0.15" />

        {/* Gradient Definition */}
        <defs>
          <linearGradient id="grad-blue" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Spline Curve Line */}
        <path d={pathD} fill="none" stroke="#6366f1" strokeWidth={2.5} strokeLinecap="round" />

        {/* Data points dots */}
        {points.map((p, idx) => (
          <g key={idx} className="group cursor-pointer">
            <circle
              cx={p.x}
              cy={p.y}
              r={4}
              fill="#060a16"
              stroke="#818cf8"
              strokeWidth={2}
            />
            {/* Tooltip on hover */}
            <title>{`시간대 ${idx * 2}s: 축적도 ${p.val}%`}</title>
          </g>
        ))}

        {/* Timeline bottom labels */}
        {points.map((p, idx) => (
          <text
            key={idx}
            x={p.x}
            y={chartHeight - 4}
            textAnchor="middle"
            fill="#475569"
            className="text-[9px] font-mono"
          >
            {idx * 2}s
          </text>
        ))}
      </svg>
    );
  };

  return (
    <div className="flex flex-col min-h-screen text-slate-100 bg-[#030610]">
      {/* Header Panel */}
      <header className="border-b border-slate-900 bg-slate-950/60 backdrop-blur-xl sticky top-0 z-40 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={onBack}
              className="p-2 bg-slate-850 hover:bg-slate-800 text-slate-200 rounded-lg transition-colors border border-slate-800"
              title="대시보드로 돌아가기"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Dna className="w-5 h-5 text-indigo-400" />
                <h1 className="text-lg md:text-xl font-extrabold tracking-tight text-white">
                  덴드리머 DDS 나노 연구 실험실
                </h1>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 hidden md:inline-block">
                  Interactive Lab
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                분기 고분자 설계 구조 변수 제어 및 생체막 적합성 시뮬레이터
              </p>
            </div>
          </div>

          <nav className="flex bg-slate-900/60 p-1 rounded-xl border border-slate-800/80 w-full sm:w-auto">
            <button
              onClick={() => setActiveTab('theory')}
              className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition-all duration-300 ${
                activeTab === 'theory' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              구조 및 원리 학습
            </button>
            <button
              onClick={() => setActiveTab('simulator')}
              className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition-all duration-300 ${
                activeTab === 'simulator' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              실험 시뮬레이터
            </button>
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-grow max-w-7xl w-full mx-auto p-4 md:p-6 lg:p-8">
        {/* =======================================
            TAB: THEORY & MEDICAL GUIDE
           ======================================= */}
        {activeTab === 'theory' && (
          <div className="space-y-8 animate-fadeIn">
            {/* Quick Entrance Callout */}
            <div className="max-w-4xl mx-auto flex flex-col items-center text-center py-8 bg-gradient-to-b from-indigo-950/25 to-slate-950/20 border border-indigo-500/10 rounded-3xl p-6 shadow-2xl">
              <span className="px-3 py-1 rounded-full text-[10px] font-bold tracking-wider bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 uppercase mb-3">
                Dendrimer DDS Lab
              </span>
              <h3 className="text-lg md:text-xl font-bold text-white mb-2">나노 가속 약물전달체 설계 연구실</h3>
              <p className="text-xs text-slate-400 max-w-lg leading-relaxed mb-6">
                기하학적 세대 발달과 말단 작용기에 따른 입체 장애 보호, 수용체 결합 유인성(EPR 효과)을 학습한 뒤 직접 제어 변수를 설정하는 가상 시뮬레이션을 가동할 수 있습니다.
              </p>
              <button
                onClick={() => setActiveTab('simulator')}
                className="px-8 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:scale-95 text-white text-xs font-bold rounded-xl shadow-xl shadow-indigo-500/20 transition-all flex items-center gap-2"
              >
                <Cpu className="w-4 h-4" />
                가상 약물설계실 즉시 입장하기
              </button>
            </div>

            {/* In-depth educational contents */}
            <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl p-6 md:p-8 shadow-xl max-w-4xl mx-auto">
              <h2 className="text-lg md:text-xl font-extrabold text-white mb-4">
                덴드리머(Dendrimer) 분자 아키텍처 원리
              </h2>
              <p className="text-slate-300 leading-relaxed text-sm mb-6">
                나무(Dendron) 구조에서 유래한 덴드리머는 나노스케일의 구형 고분자 설계에서 가장 대칭적이고 정교한 분지 나노전달체입니다. 일반 선형 사슬 나노 운반체들과는 달리 고도화된 단일 분산도(Monodispersity)와 예측 가능한 구형 성상을 지니고 있어 차세대 약물 표적전달(DDS) 설계에 핵심 자산이 됩니다.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
                <div className="p-5 bg-slate-950/40 rounded-xl border border-slate-800/80">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 mb-3">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-indigo-400 mb-2 uppercase tracking-wide">
                    1. 제어 기점 코어 (Core)
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    구형 성장 및 분열 결합의 시작점입니다. 분기를 사방으로 뿜어내며 전체 기둥 세대의 3D 토대를 결정합니다.
                  </p>
                </div>
                <div className="p-5 bg-slate-950/40 rounded-xl border border-slate-800/80">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-3">
                    <Shield className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-emerald-400 mb-2 uppercase tracking-wide">
                    2. 내부 나노 공동 (Internal Cavity)
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    구형 지오메트리 내부의 비어있는 화학적 빈 공간입니다. 친유성 약물 분자들을 안전하게 포집해 표적에 도달하기 전 유출을 제한합니다.
                  </p>
                </div>
                <div className="p-5 bg-slate-950/40 rounded-xl border border-slate-800/80">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400 mb-3">
                    <Dna className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-amber-400 mb-2 uppercase tracking-wide">
                    3. 다기능성 표면 말단기
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    수십, 수백 개의 펩타이드 표적 리간드, 면역 항체, 안전용 PEG 수용체를 화학적으로 조밀하게 결합시키는 분자 활성 단지입니다.
                  </p>
                </div>
              </div>
            </div>

            {/* Mechanisms comparison grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl p-6 shadow-xl">
                <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" /> 세대 분기 깊이와 입체 보호율
                </h3>
                <ul className="space-y-3.5 text-xs text-slate-300 leading-relaxed">
                  <li>
                    <strong className="text-indigo-400">G1 - G2 (평면형 타원체)</strong>: 입체 장벽(Steric hindrance) 밀도가 낮아 내부 약물이 외부 효소에 무방비 노출되어 보호 효율이 다소 하락합니다.
                  </li>
                  <li>
                    <strong className="text-emerald-400">G3 - G5 (치밀 구형 캡슐)</strong>: 기하학적 대칭 구조 한계치에 수렴해 완벽한 강체 구형을 구성합니다. 내포 유효 약물의 표적 장기 유지율과 안전성이 절정에 도달합니다.
                  </li>
                </ul>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl p-6 shadow-xl">
                <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-400" /> 수동적 표적(EPR) vs 능동적 수용체 이입
                </h3>
                <ul className="space-y-3.5 text-xs text-slate-300 leading-relaxed">
                  <li>
                    <strong className="text-indigo-400">수동적 EPR 효과</strong>: 미세 종양 조직 주위의 누출되기 쉬운 조밀하지 못한 혈관 기공망을 통과하며 림프 배출 제약으로 종양에 고농도 농축되는 나노입자 고유 특성입니다.
                  </li>
                  <li>
                    <strong className="text-rose-400">능동적 수용체 포획</strong>: 세포 외벽에 엽산(Folic acid) 등 타겟 리간드를 표면 개질하여, 암세포 표면 수용체와 직접 강제 결합해 빠른 흡수를 유도합니다.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* =======================================
            TAB: INTERACTIVE SIMULATOR LAB
           ======================================= */}
        {activeTab === 'simulator' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fadeIn">
            {/* Left Control Panel Column */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* Parameters Box */}
              <div className="bg-slate-900/40 border border-slate-800/60 rounded-2xl p-6 shadow-xl backdrop-blur-md">
                <div className="flex items-center gap-2 mb-6 border-b border-slate-800/60 pb-4">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-xs font-extrabold tracking-wider uppercase text-slate-300">
                    약물 전달체 설계 변수 (Design Parameters)
                  </h2>
                </div>

                {/* Slider: Generation */}
                <div className="mb-6">
                  <div className="flex justify-between items-center mb-2.5">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
                      덴드리머 세대 깊이 (Generation)
                    </label>
                    <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-indigo-500 text-white shadow-lg border border-indigo-400">
                      G{generation} ({generation}세대)
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={generation}
                    onChange={(e) => setGeneration(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-850 rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-2 font-medium">
                    <span>1세대 (저분기)</span>
                    <span>3세대</span>
                    <span>5세대 (구형 치밀체)</span>
                  </div>
                </div>

                {/* Segmented Control: Drug Type */}
                <div className="mb-6">
                  <label className="text-xs font-bold text-slate-400 flex items-center gap-2 mb-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    약물 포집 방식 (Encapsulation)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setDrugType('internal')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex flex-col items-center gap-1.5 transition-all ${
                        drugType === 'internal'
                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400'
                          : 'border-slate-800/80 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <Shield className="w-4 h-4" />
                      <span>내부 포접</span>
                    </button>
                    <button
                      onClick={() => setDrugType('surface')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex flex-col items-center gap-1.5 transition-all ${
                        drugType === 'surface'
                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400'
                          : 'border-slate-800/80 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <Dna className="w-4 h-4" />
                      <span>표면 결합</span>
                    </button>
                  </div>
                </div>

                {/* Segmented Control: Surface Charge */}
                <div className="mb-6">
                  <label className="text-xs font-bold text-slate-400 flex items-center gap-2 mb-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                    말단 화학 전하 종류 (Surface Charge)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => setSurfaceCharge('positive')}
                      className={`py-2 px-1 rounded-lg text-xs font-bold border transition-all ${
                        surfaceCharge === 'positive'
                          ? 'border-amber-500/30 bg-amber-500/5 text-amber-400'
                          : 'border-slate-800/80 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      양전하 (+)
                    </button>
                    <button
                      onClick={() => setSurfaceCharge('neutral')}
                      className={`py-2 px-1 rounded-lg text-xs font-bold border transition-all ${
                        surfaceCharge === 'neutral'
                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400'
                          : 'border-slate-800/80 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      중성 (PEG)
                    </button>
                    <button
                      onClick={() => setSurfaceCharge('negative')}
                      className={`py-2 px-1 rounded-lg text-xs font-bold border transition-all ${
                        surfaceCharge === 'negative'
                          ? 'border-rose-500/30 bg-rose-500/5 text-rose-400'
                          : 'border-slate-800/80 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      음전하 (-)
                    </button>
                  </div>
                </div>

                {/* Toggle: Target Ligand Decoration */}
                <div className="mb-6 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                    표적 전용 엽산 리간드 수식
                  </label>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasLigand}
                      onChange={(e) => setHasLigand(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:border-slate-400 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-rose-500"></div>
                  </label>
                </div>

                {/* Player Controls */}
                <div className="pt-4 border-t border-slate-800/60 flex gap-2">
                  <button
                    onClick={() => {
                      if (isPlaying) {
                        setIsPlaying(false);
                        setStatusText('일시 정지');
                      } else {
                        setIsPlaying(true);
                        setStatusText('약물 방출 진행 중');
                      }
                    }}
                    className="flex-1 py-3 px-4 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 active:scale-95 rounded-xl font-bold text-xs text-white flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/10 transition-all"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isPlaying ? '일시 정지' : '모의방출 시뮬레이션'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setAnimTime(0);
                      setStatusText('대기 중');
                      generateDrugs();
                    }}
                    className="py-3 px-4 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-xs text-slate-300 flex items-center justify-center transition-all"
                    title="초기화"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Chemical specs */}
              <div className="bg-slate-900/40 border border-slate-800/60 rounded-2xl p-6 shadow-xl backdrop-blur-md">
                <div className="flex items-center gap-2 mb-4">
                  <Cpu className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-xs font-bold tracking-wider uppercase text-slate-300">
                    나노 입자 물리학적 스펙 (Structural Specs)
                  </h2>
                </div>
                <div className="space-y-4 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">수력학적 등가 크기 (Hydrodynamic Diameter)</span>
                    <span className="font-bold text-indigo-400">~{stats.size} nm</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">외부 활성 말단기 수 (Active terminals)</span>
                    <span className="font-bold text-white">{stats.branches} 개</span>
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-slate-400">약물 적재 총 한도 용량 (Drug capacity)</span>
                      <span className="font-bold text-emerald-400">{stats.capacity} 분자</span>
                    </div>
                    <div className="w-full bg-slate-950 h-1 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, (stats.capacity / 50) * 100)}%` }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-slate-400">독성 유발 잠재성 (In vivo toxicity)</span>
                      <span
                        className={`font-bold ${
                          stats.toxicity < 20 ? 'text-emerald-400' : stats.toxicity < 50 ? 'text-amber-400' : 'text-rose-400'
                        }`}
                      >
                        {stats.toxicity < 20 ? '극도로 안전함' : stats.toxicity < 50 ? '안전 범주' : '유의(세포막 파괴)'}
                      </span>
                    </div>
                    <div className="w-full bg-slate-950 h-1 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          stats.toxicity < 20 ? 'bg-emerald-500' : stats.toxicity < 50 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${stats.toxicity}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Panel Screen (3D Canvas + Charts) */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* 3D Canvas Visualizer Container */}
              <div className="bg-slate-900/20 border border-slate-800/50 rounded-2xl overflow-hidden shadow-xl flex flex-col relative">
                {/* On-canvas overlays */}
                <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-2">
                  <span className="px-3 py-1.5 text-xs font-extrabold bg-indigo-600 border border-indigo-400 rounded-full text-white flex items-center gap-1.5 shadow-lg shadow-indigo-600/30">
                    <Dna className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '4s' }} />
                    현재: G{generation} 덴드리머 입자
                  </span>

                  <span className="px-3 py-1.5 text-[10px] font-bold bg-slate-950/70 backdrop-blur-md border border-slate-800 rounded-full text-slate-300">
                    3D 인터랙티브 실시간 모델 (회전/줌 대응)
                  </span>

                  <span
                    className={`px-3 py-1.5 text-[10px] font-bold bg-slate-950/70 backdrop-blur-md border border-slate-800 rounded-full flex items-center gap-1.5 ${
                      isPlaying ? 'text-indigo-400' : 'text-amber-400'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${isPlaying ? 'bg-indigo-500 animate-pulse' : 'bg-amber-500'}`}
                    ></span>
                    {statusText}
                  </span>
                </div>

                {/* Canvas Render Element */}
                <div className="w-full bg-[#030611]/80 relative" style={{ height: '480px' }}>
                  <canvas
                    ref={canvasRef}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onWheel={handleWheel}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleMouseUp}
                    className="w-full h-full block cursor-grab active:cursor-grabbing"
                  />

                  {/* Dynamic Interactive Legends */}
                  <div className="absolute bottom-4 left-4 right-4 bg-slate-950/85 backdrop-blur-lg border border-slate-900 rounded-xl p-3 flex flex-wrap justify-between items-center gap-3 text-[11px] text-slate-400">
                    <div className="flex flex-wrap gap-3.5">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>중심 코어
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-400"></span>내부 분지
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            surfaceCharge === 'neutral'
                              ? 'bg-[#10b981]'
                              : surfaceCharge === 'positive'
                              ? 'bg-[#f59e0b]'
                              : 'bg-[#f43f5e]'
                          }`}
                        ></span>
                        말단 작용기
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>포집 약물
                      </span>
                      {hasLigand && (
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-transparent border border-rose-500"></span>엽산 리간드
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-indigo-400 font-bold hidden sm:inline-block">
                      드래그: 회전 | 휠 스크롤: 줌 조절
                    </span>
                  </div>
                </div>
              </div>

              {/* Stats evaluation matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="bg-slate-900/30 border border-slate-800/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                  <p className="text-xs font-bold text-slate-400">EPR 누출 수동 표적성</p>
                  <div className="mt-3">
                    <h3 className="text-2xl font-extrabold text-indigo-400 tracking-tight">{stats.epr}%</h3>
                    <p className="text-[10px] text-slate-500 mt-1">체액 내 체류 및 모세혈관 누출력</p>
                  </div>
                </div>
                <div className="bg-slate-900/30 border border-slate-800/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                  <p className="text-xs font-bold text-slate-400">세포막 유입 및 투과율</p>
                  <div className="mt-3">
                    <h3 className="text-2xl font-extrabold text-emerald-400 tracking-tight">{stats.endo}%</h3>
                    <p className="text-[10px] text-slate-500 mt-1">Endocytosis 활성 및 표적 부착성</p>
                  </div>
                </div>
                <div className="bg-slate-900/30 border border-slate-800/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                  <p className="text-xs font-bold text-slate-400">약물 도달 적합치 (Therapy Score)</p>
                  <div className="mt-3">
                    <h3 className="text-2xl font-extrabold text-amber-400 tracking-tight">{stats.score}점</h3>
                    <p className="text-[10px] text-slate-500 mt-1">세포 독성 대 효능 가성비 종합치</p>
                  </div>
                </div>
              </div>

              {/* Dynamic SVG Custom Profiling Graph */}
              <div className="bg-slate-900/30 border border-slate-800/40 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4 border-b border-slate-850 pb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-400" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      표적 전달 반응 누적 프로파일링 곡선 (실시간 반영)
                    </h2>
                  </div>
                </div>
                <div className="w-full h-48 md:h-56 bg-[#040813] rounded-xl p-4 border border-slate-850">
                  {renderAccumulationChart()}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
