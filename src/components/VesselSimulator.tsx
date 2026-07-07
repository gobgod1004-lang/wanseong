import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, RefreshCw, Zap, Shield, Play, HelpCircle, Activity, Info } from 'lucide-react';

interface VesselSimulatorProps {
  onBack: () => void;
}

interface DrawItem {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thick: number;
  depth: number;
}

export default function VesselSimulator({ onBack }: VesselSimulatorProps) {
  const [activeTab, setActiveTab] = useState<'v3' | 'v4'>('v3');

  // --- Tab 1 (v3): Angiogenesis State ---
  const [v3Vegf, setV3Vegf] = useState<number>(75);
  const [v3Thick, setV3Thick] = useState<number>(6);
  const [v3Depth, setV3Depth] = useState<number>(7);
  const [v3Speed, setV3Speed] = useState<number>(5);
  const [v3BranchCount, setV3BranchCount] = useState<number>(0);
  const [v3TargetPos, setV3TargetPos] = useState<{ x: number; y: number }>({ x: 400, y: 130 });
  const [v3IsRunning, setV3IsRunning] = useState<boolean>(true);

  // --- Tab 2 (v4): Chemotherapy State ---
  const [v4Drug, setV4Drug] = useState<number>(0);
  const [v4Depth, setV4Depth] = useState<number>(7);
  const [v4Speed, setV4Speed] = useState<number>(5);
  const [v4BranchCount, setV4BranchCount] = useState<number>(0);
  const [v4IsRunning, setV4IsRunning] = useState<boolean>(true);

  // Refs for Canvases & Animation IDs
  const v3CanvasRef = useRef<HTMLCanvasElement | null>(null);
  const v4CanvasRef = useRef<HTMLCanvasElement | null>(null);
  const v3AnimId = useRef<number | null>(null);
  const v4AnimId = useRef<number | null>(null);

  // Draw Queues
  const v3Queue = useRef<DrawItem[]>([]);
  const v4Queue = useRef<DrawItem[]>([]);

  // Track target coords as ref for immediate canvas update access
  const v3TargetRef = useRef<{ x: number; y: number }>({ x: 400, y: 130 });

  // Update v3 target ref when state changes
  useEffect(() => {
    v3TargetRef.current = v3TargetPos;
  }, [v3TargetPos]);

  // ==========================================
  // TAB 1 (v3) Angiogenesis Logic
  // ==========================================
  const startV3Simulation = () => {
    if (v3AnimId.current) {
      cancelAnimationFrame(v3AnimId.current);
      v3AnimId.current = null;
    }

    const canvas = v3CanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setV3IsRunning(true);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Initial Core
    drawV3Target(ctx, v3TargetRef.current.x, v3TargetRef.current.y);

    v3Queue.current = [];
    let tempBranchCount = 0;

    // Helper: Tree builder (fills queue)
    const generateV3Tree = (
      startX: number,
      startY: number,
      length: number,
      angle: number,
      thickness: number,
      vegf: number,
      currentDepth: number,
      maxDepth: number
    ) => {
      tempBranchCount++;

      const angleRad = (angle * Math.PI) / 180;
      const endX = startX + length * Math.cos(angleRad);
      const endY = startY - length * Math.sin(angleRad);

      v3Queue.current.push({
        x1: startX,
        y1: startY,
        x2: endX,
        y2: endY,
        thick: thickness,
        depth: currentDepth,
      });

      if (currentDepth >= maxDepth) return;

      let branchCount = 2;
      if (vegf > 85 && Math.random() < 0.4 && currentDepth > 1) {
        branchCount = 3;
      }

      for (let i = 0; i < branchCount; i++) {
        // Target Vector calculation
        const dx = v3TargetRef.current.x - endX;
        const dy = endY - v3TargetRef.current.y;
        let targetAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (targetAngle < 0) targetAngle += 360;

        const baseDeviation = (110 - vegf) * 0.4 + 10;
        let newAngle = angle;

        if (branchCount === 3) {
          if (i === 0) newAngle = angle - baseDeviation;
          else if (i === 1) newAngle = angle;
          else newAngle = angle + baseDeviation;
        } else {
          if (i === 0) newAngle = angle - baseDeviation;
          else newAngle = angle + baseDeviation;
        }

        const attractionFactor = (vegf / 100) * 0.35;
        let angleDiff = targetAngle - newAngle;
        while (angleDiff > 180) angleDiff -= 360;
        while (angleDiff < -180) angleDiff += 360;

        newAngle += angleDiff * attractionFactor;

        const lengthLoss = 0.72 + Math.random() * 0.08;
        const nextLength = length * lengthLoss;
        const nextThickness = Math.max(0.6, thickness * 0.72);

        generateV3Tree(
          endX,
          endY,
          nextLength,
          newAngle,
          nextThickness,
          vegf,
          currentDepth + 1,
          maxDepth
        );
      }
    };

    generateV3Tree(
      canvas.width / 2,
      canvas.height - 30,
      85,
      90,
      v3Thick,
      v3Vegf,
      0,
      v3Depth
    );

    setV3BranchCount(tempBranchCount);

    // Animation Tick
    const tick = () => {
      if (v3Queue.current.length === 0) {
        setV3IsRunning(false);
        return;
      }

      const batchSize = v3Speed;
      for (let k = 0; k < batchSize; k++) {
        if (v3Queue.current.length === 0) break;
        const item = v3Queue.current.shift()!;

        ctx.beginPath();
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);

        const ratio = item.depth / 8;
        const r = Math.floor(180 + ratio * 75);
        const g = Math.floor(20 + ratio * 80);
        const b = Math.floor(40 + ratio * 40);

        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.lineWidth = item.thick;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Keep target redrawn on top
      drawV3Target(ctx, v3TargetRef.current.x, v3TargetRef.current.y);

      v3AnimId.current = requestAnimationFrame(tick);
    };

    tick();
  };

  const drawV3Target = (ctx: CanvasRenderingContext2D, tx: number, ty: number) => {
    // Outer glow
    ctx.beginPath();
    ctx.arc(tx, ty, 26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Tumor cell core
    ctx.beginPath();
    ctx.arc(tx, ty, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#1c0101';
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pulse indicators
    ctx.beginPath();
    ctx.moveTo(tx - 35, ty);
    ctx.lineTo(tx + 35, ty);
    ctx.moveTo(tx, ty - 35);
    ctx.lineTo(tx, ty + 35);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '10px monospace';
    ctx.fillStyle = '#ef4444';
    ctx.fillText('VEGF SOURCE', tx - 33, ty - 42);
  };

  const handleV3CanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = v3CanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const newX = (e.clientX - rect.left) * scaleX;
    const newY = (e.clientY - rect.top) * scaleY;

    setV3TargetPos({ x: newX, y: newY });
  };

  // Run or restart v3 simulation on parameter updates
  useEffect(() => {
    if (activeTab === 'v3') {
      startV3Simulation();
    }
    return () => {
      if (v3AnimId.current) cancelAnimationFrame(v3AnimId.current);
    };
  }, [v3Vegf, v3Thick, v3Depth, v3Speed, v3TargetPos, activeTab]);


  // ==========================================
  // TAB 2 (v4) Chemotherapy Logic
  // ==========================================
  const startV4Simulation = () => {
    if (v4AnimId.current) {
      cancelAnimationFrame(v4AnimId.current);
      v4AnimId.current = null;
    }

    const canvas = v4CanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setV4IsRunning(true);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw tumor target at bottom
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height - 40, 25, 0, Math.PI * 2);
    ctx.fillStyle = '#220303';
    ctx.fill();

    v4Queue.current = [];
    let tempBranchCount = 0;

    const generateV4Tree = (
      startX: number,
      startY: number,
      length: number,
      angle: number,
      thickness: number,
      currentDepth: number,
      drug: number,
      maxDepth: number
    ) => {
      tempBranchCount++;

      const angleRad = (angle * Math.PI) / 180;
      const endX = startX + length * Math.cos(angleRad);
      const endY = startY - length * Math.sin(angleRad);

      v4Queue.current.push({
        x1: startX,
        y1: startY,
        x2: endX,
        y2: endY,
        thick: thickness,
        depth: currentDepth,
      });

      if (currentDepth >= maxDepth) return;

      const pruneChance = (drug / 100) * 0.75;

      if (currentDepth > 0 && Math.random() < pruneChance) {
        return; // Pruning chemotherapy effect
      }

      const angleVariance = 28 - (drug / 100) * 14;
      const lengthDecay = 0.72 - (drug / 100) * 0.12;

      // Left branch
      if (Math.random() >= pruneChance * 0.3) {
        generateV4Tree(
          endX,
          endY,
          length * lengthDecay,
          angle + angleVariance + (Math.random() * 8 - 4),
          thickness * 0.7,
          currentDepth + 1,
          drug,
          maxDepth
        );
      }

      // Right branch
      if (Math.random() >= pruneChance * 0.3) {
        generateV4Tree(
          endX,
          endY,
          length * lengthDecay,
          angle - angleVariance + (Math.random() * 8 - 4),
          thickness * 0.7,
          currentDepth + 1,
          drug,
          maxDepth
        );
      }
    };

    generateV4Tree(
      canvas.width / 2,
      canvas.height - 40,
      75,
      90,
      7,
      0,
      v4Drug,
      v4Depth
    );

    setV4BranchCount(tempBranchCount);

    const tick = () => {
      if (v4Queue.current.length === 0) {
        setV4IsRunning(false);
        return;
      }

      const batchSize = v4Speed;
      for (let k = 0; k < batchSize; k++) {
        if (v4Queue.current.length === 0) break;
        const item = v4Queue.current.shift()!;

        ctx.beginPath();
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);

        let strokeColor = '';
        if (v4Drug < 20) {
          strokeColor = `rgba(${170 + item.depth * 10}, ${30 + item.depth * 10}, 45, 0.9)`;
        } else if (v4Drug < 65) {
          const red = item.depth * 8;
          strokeColor = `rgba(${130 + red}, ${110 + red}, 105, 0.85)`;
        } else {
          strokeColor = `rgba(50, ${110 + item.depth * 15}, ${115 + item.depth * 15}, 0.75)`;
        }

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(0.7, item.thick);
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      v4AnimId.current = requestAnimationFrame(tick);
    };

    tick();
  };

  useEffect(() => {
    if (activeTab === 'v4') {
      startV4Simulation();
    }
    return () => {
      if (v4AnimId.current) cancelAnimationFrame(v4AnimId.current);
    };
  }, [v4Drug, v4Depth, v4Speed, activeTab]);

  // Derived calculations for Chemotherapy Fractal Analysis
  const calculatedDimension = Math.max(1.05, 1.82 - (v4Drug / 100) * 0.74).toFixed(2);
  
  const getV4StatusDetails = () => {
    const dim = parseFloat(calculatedDimension);
    if (dim > 1.65) {
      return {
        complexity: '매우 조밀하고 침습적',
        badge: '대조 상태 분석 중',
        badgeStyle: 'bg-red-950/60 text-red-400 border border-red-900/50',
        complexityStyle: 'bg-red-950 text-red-400 border border-red-900/50',
        clinical: '약물이 충분히 투여되지 않았습니다. 신생 혈관망의 차원이 고차원을 유지하여 혈관이 그물망 형태로 암조직 전체를 빈틈없이 침투, 악화시키는 기형적인 패턴입니다.'
      };
    } else if (dim > 1.45) {
      return {
        complexity: '혈관 밀도 억제 시작',
        badge: '약물 투여 반응 진행 중',
        badgeStyle: 'bg-amber-950/60 text-amber-400 border border-amber-900/50 animate-pulse',
        complexityStyle: 'bg-amber-950 text-amber-400 border border-amber-900/50',
        clinical: '미세 모세혈관의 사멸 및 분지각 둔화가 시작되었습니다. 종양 가장자리의 혈관 신생 속도가 서서히 꺾이며 산소 공급에 차질이 시작되는 구간입니다.'
      };
    } else if (dim > 1.2) {
      return {
        complexity: '성공적인 혈관망 수축',
        badge: '약리학적 제어 상태',
        badgeStyle: 'bg-emerald-950/60 text-emerald-400 border border-emerald-900/50',
        complexityStyle: 'bg-emerald-950 text-emerald-400 border border-emerald-900/50',
        clinical: '이상적인 타격 상태입니다. 미세 분지 작용이 대부분 무력화되어 영양 공급줄이 완벽히 고갈되었으며, 종양 조직의 자멸사를 적극적으로 유도하고 있습니다.'
      };
    } else {
      return {
        complexity: '극심한 혈관 위축 및 파괴',
        badge: '혈관 내피 위축 상태',
        badgeStyle: 'bg-blue-950/60 text-blue-400 border border-blue-900/50',
        complexityStyle: 'bg-blue-950 text-blue-400 border border-blue-900/50',
        clinical: '혈관망이 거의 소멸하여 기저 단일 줄기만 겨우 관찰됩니다. 항암 효능은 우수하지만, 지나치게 억제되어 정상 모세혈관 생태계도 마비 상태에 봉착했을 위험이 있는 독성 마지노선 영역입니다.'
      };
    }
  };

  const v4Details = getV4StatusDetails();

  return (
    <div className="flex flex-col min-h-screen text-slate-100 bg-[#070b13]">
      {/* Simulation Header */}
      <div className="p-4 md:p-6 border-b border-slate-850 bg-slate-900/70 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <button
              onClick={onBack}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors"
              title="대시보드로 돌아가기"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-blue-950/70 text-blue-400 border border-blue-700/50 rounded-full">
                종합 암 미세환경 시뮬레이터
              </span>
              <h1 className="text-xl md:text-2xl font-bold mt-1 text-white flex items-center gap-2">
                <Activity className="w-6 h-6 text-red-500 animate-pulse" />
                암세포 신생혈관 & 항암제 프랙탈 분석기
              </h1>
            </div>
          </div>

          {/* Sub Tab Switcher */}
          <div className="flex bg-slate-950 p-1.5 rounded-xl border border-slate-800 w-full md:w-auto">
            <button
              onClick={() => {
                setActiveTab('v3');
                if (v4AnimId.current) cancelAnimationFrame(v4AnimId.current);
              }}
              className={`flex-1 md:flex-none px-4 py-2 text-xs md:text-sm font-semibold rounded-lg transition-all duration-300 ${
                activeTab === 'v3' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              신생혈관 유도 성장
            </button>
            <button
              onClick={() => {
                setActiveTab('v4');
                if (v3AnimId.current) cancelAnimationFrame(v3AnimId.current);
              }}
              className={`flex-1 md:flex-none px-4 py-2 text-xs md:text-sm font-semibold rounded-lg transition-all duration-300 ${
                activeTab === 'v4' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              항암제 및 프랙탈 분석
            </button>
          </div>
        </div>
      </div>

      <div className="flex-grow p-4 md:p-6 max-w-7xl mx-auto w-full">
        {/* ==================== PANEL 1: v3 (Angiogenesis) ==================== */}
        {activeTab === 'v3' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Control Column */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* Biological Factor Controls */}
              <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
                <h2 className="text-md font-bold text-white mb-4 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-ping"></span>
                  미세환경 인자 제어 (Microenvironment)
                </h2>

                <div className="space-y-5">
                  {/* VEGF Level Slider */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        신생혈관 촉진 인자 분비 농도
                        <span className="text-[10px] text-red-400 font-normal font-mono">(VEGF)</span>
                      </label>
                      <span className="px-2 py-0.5 text-xs font-mono bg-red-950/60 text-red-400 border border-red-900/50 rounded">
                        {v3Vegf}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={v3Vegf}
                      onChange={(e) => setV3Vegf(Number(e.target.value))}
                      className="w-full accent-red-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      농도가 높을수록 더 많은 잔가지가 형성되며 성장 속도가 빨라집니다.
                    </p>
                  </div>

                  {/* Vessel Base Thickness */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300">모혈관 시작 두께</label>
                      <span className="px-2 py-0.5 text-xs font-mono bg-slate-800 text-slate-300 rounded">
                        {v3Thick} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="3"
                      max="12"
                      value={v3Thick}
                      onChange={(e) => setV3Thick(Number(e.target.value))}
                      className="w-full accent-blue-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Fractal Generations */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300">최대 발달 세대 제한</label>
                      <span className="px-2 py-0.5 text-xs font-mono bg-purple-950/60 text-purple-400 border border-purple-900/50 rounded">
                        {v3Depth} 세대
                      </span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="9"
                      value={v3Depth}
                      onChange={(e) => setV3Depth(Number(e.target.value))}
                      className="w-full accent-purple-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Rendering Speed */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300">혈관 발달 속도</label>
                      <span className="px-2 py-0.5 text-xs font-mono bg-teal-950/60 text-teal-400 border border-teal-900/50 rounded font-bold">
                        {v3Speed === 1 ? '매우 느림' : v3Speed < 6 ? '보통' : v3Speed < 11 ? '매우 빠름' : '초고속 렌더'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="15"
                      value={v3Speed}
                      onChange={(e) => setV3Speed(Number(e.target.value))}
                      className="w-full accent-teal-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Instructions Callout */}
              <div className="p-5 bg-slate-900/60 border border-slate-800/80 rounded-2xl text-xs space-y-3">
                <h3 className="font-bold text-slate-200 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-amber-500" />
                  신생혈관 추적 구동 방법
                </h3>
                <ul className="list-disc pl-4 space-y-1 text-slate-400 leading-relaxed">
                  <li>
                    오른쪽 <strong className="text-slate-200">캔버스 화면을 클릭</strong>하면, 암세포가 있는 종양 중심(Target) 위치가 마우스를 누른 곳으로 실시간 이동합니다.
                  </li>
                  <li>
                    신생 혈관이 유도 물질(VEGF) 농도 경사를 추적해 종양을 향해 <span className="text-amber-400 font-semibold">동적으로 경로를 변경하며 정교하게 추적 성장</span>하는 과정을 관찰하세요.
                  </li>
                </ul>
                <div className="pt-3 border-t border-slate-800 flex justify-between">
                  <button
                    onClick={() => setV3TargetPos({ x: 400, y: 130 })}
                    className="px-3 py-1.5 font-semibold rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-[11px]"
                  >
                    위치 기본값 복원
                  </button>
                  <button
                    onClick={startV3Simulation}
                    className="px-4 py-1.5 font-semibold rounded bg-red-600 hover:bg-red-500 text-white transition-colors text-[11px] flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    시뮬레이션 재성장
                  </button>
                </div>
              </div>
            </div>

            {/* Canvas Column */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              <div className="relative bg-black rounded-2xl overflow-hidden border border-slate-850 shadow-2xl flex flex-col">
                {/* Overlay Indicators */}
                <div className="absolute top-4 left-4 z-10 flex gap-2 flex-wrap">
                  <div className="px-3 py-1 text-xs font-mono bg-black/80 backdrop-blur border border-slate-800 rounded-full text-red-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                    자극 농도: {v3Vegf}%
                  </div>
                  <div className="px-3 py-1 text-xs font-mono bg-black/80 backdrop-blur border border-slate-800 rounded-full text-slate-300">
                    총 혈관 마디: {v3BranchCount} 개
                  </div>
                </div>

                <div className="absolute top-4 right-4 z-10">
                  <span
                    className={`px-3 py-1 text-xs font-semibold rounded-full border ${
                      v3IsRunning
                        ? 'bg-red-950/60 text-red-500 border-red-900/50 animate-pulse'
                        : 'bg-green-950/60 text-green-400 border-green-800/50'
                    }`}
                  >
                    {v3IsRunning ? '신생혈관 발달 진행 중' : '발달 완료'}
                  </span>
                </div>

                {/* Canvas Render Frame */}
                <div className="w-full bg-[#05080e] flex items-center justify-center p-2 min-h-[480px]">
                  <canvas
                    ref={v3CanvasRef}
                    width={800}
                    height={500}
                    onClick={handleV3CanvasClick}
                    className="w-full h-auto max-w-full rounded-xl cursor-crosshair bg-black border border-slate-900 transition-all shadow-inner"
                  />
                </div>

                {/* Live Analytical Report */}
                <div className="p-4 bg-slate-900/90 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-red-400" />
                      암세포 중심 좌표
                    </h4>
                    <p className="text-sm font-semibold text-white mt-1">
                      X: <span className="font-mono text-amber-400">{Math.round(v3TargetPos.x)}</span>, Y:{' '}
                      <span className="font-mono text-amber-400">{Math.round(v3TargetPos.y)}</span>{' '}
                      <span className="text-[10px] text-slate-500 font-normal">(화면 클릭 시 이동)</span>
                    </p>
                  </div>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-blue-400" />
                      미세 환경 실시간 해설
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      {v3Vegf < 30
                        ? '저농도 자극: 종양 유래 사이토카인 자극이 매우 미약하여 신생 혈관이 고립적으로 뻗으며, 분지가 크게 쇠퇴합니다.'
                        : v3Vegf < 70
                        ? '적정 자극: 종양 중심을 타깃으로 유연한 방향성을 가집니다. 종양에서 유출된 VEGF 구배(Gradient)가 정상 조직 공간을 뚫고 혈관을 이끕니다.'
                        : '고농도 폭발 자극: 폭발적인 신생 혈관 증식이 발생하고 있습니다. 주위 세포외 기질을 무작위로 파고들며 조밀하고 불규칙한 무질서 네트워크를 형성합니다.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PANEL 2: v4 (Fractal Analysis) ==================== */}
        {activeTab === 'v4' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Control Column */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* Drug Dosage Controls */}
              <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
                <h2 className="text-md font-bold text-white mb-4 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse"></span>
                  항암 약제 투여 농도 제어
                </h2>

                <div className="space-y-5">
                  {/* Chemotherapy Dose Slider */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300">항암제 투여 농도</label>
                      <span
                        className={`px-2 py-0.5 text-xs font-bold rounded border ${
                          v4Drug === 0
                            ? 'bg-red-950/60 text-red-400 border-red-900/50'
                            : v4Drug < 40
                            ? 'bg-amber-950/60 text-amber-400 border border-amber-900/50'
                            : v4Drug < 80
                            ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-900/50'
                            : 'bg-blue-950/60 text-blue-400 border border-blue-900/50'
                        }`}
                      >
                        {v4Drug === 0
                          ? '대조군 (0%)'
                          : v4Drug < 40
                          ? `임상 저농도 (${v4Drug}%)`
                          : v4Drug < 80
                          ? `치료 유효 농도 (${v4Drug}%)`
                          : `고용량 독성 경계 (${v4Drug}%)`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={v4Drug}
                      onChange={(e) => setV4Drug(Number(e.target.value))}
                      className="w-full accent-emerald-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      항암제 농도가 높아질수록 신생 혈관 성장을 차단하여 혈관 분지 현상이 급격하게 억제됩니다.
                    </p>
                  </div>

                  {/* Fractal Generations */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300">생장 발달 단계 (세대)</label>
                      <span className="px-2 py-0.5 text-xs font-mono bg-purple-950/60 text-purple-400 border border-purple-900/50 rounded">
                        {v4Depth} 세대
                      </span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="8"
                      value={v4Depth}
                      onChange={(e) => setV4Depth(Number(e.target.value))}
                      className="w-full accent-purple-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Rendering Speed */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-semibold text-slate-300">시뮬레이션 속도</label>
                      <span className="px-2 py-0.5 text-xs font-mono bg-teal-950/60 text-teal-400 border border-teal-900/50 rounded font-bold">
                        {v4Speed === 1 ? '매우 느림' : v4Speed < 6 ? '보통' : v4Speed < 11 ? '매우 빠름' : '초고속 렌더'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="15"
                      value={v4Speed}
                      onChange={(e) => setV4Speed(Number(e.target.value))}
                      className="w-full accent-teal-500 bg-slate-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* In-depth Fractal Analytical Report */}
              <div className="p-6 bg-slate-900 border border-slate-850 rounded-2xl">
                <h3 className="text-sm font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <Info className="w-4 h-4 text-emerald-400" />
                  혈관 형태 프랙탈 지표 분석
                </h3>

                <div className="space-y-3.5 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                    <span className="text-slate-400">프랙탈 차원 지표 (Box-counting)</span>
                    <span className="text-sm font-extrabold text-emerald-400 font-mono">D = {calculatedDimension}</span>
                  </div>
                  <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                    <span className="text-slate-400">혈관 기하 복잡도</span>
                    <span className={`px-2 py-0.5 rounded font-semibold text-[11px] border ${v4Details.complexityStyle}`}>
                      {v4Details.complexity}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">총 생성 혈관 마디 수</span>
                    <span className="text-sm font-bold text-white font-mono">{v4BranchCount} 개</span>
                  </div>
                </div>

                <div className="mt-5 p-3.5 bg-slate-950 rounded-xl border border-slate-850">
                  <h4 className="text-xs font-bold text-slate-300">약리학적 임상 효능 보고</h4>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{v4Details.clinical}</p>
                </div>

                <div className="mt-4">
                  <button
                    onClick={startV4Simulation}
                    className="w-full py-2.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    투여 모의실험 재생성
                  </button>
                </div>
              </div>
            </div>

            {/* Canvas Column */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              <div className="relative bg-black rounded-2xl overflow-hidden border border-slate-850 shadow-2xl flex flex-col">
                {/* Overlay Indicators */}
                <div className="absolute top-4 left-4 z-10 flex gap-2">
                  <div className="px-3 py-1 text-xs font-mono bg-black/80 backdrop-blur border border-slate-800 rounded-full text-emerald-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    치료 약물: {v4Drug}%
                  </div>
                  <div className="px-3 py-1 text-xs font-mono bg-black/80 backdrop-blur border border-slate-800 rounded-full text-slate-300">
                    형태 유사 차원: D = {calculatedDimension}
                  </div>
                </div>

                <div className="absolute top-4 right-4 z-10">
                  <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${v4Details.badgeStyle}`}>
                    {v4Details.badge}
                  </span>
                </div>

                {/* Canvas Frame */}
                <div className="w-full bg-[#05080e] flex items-center justify-center p-2 min-h-[480px]">
                  <canvas
                    ref={v4CanvasRef}
                    width={800}
                    height={500}
                    className="w-full h-auto max-w-full rounded-xl bg-black border border-slate-900 shadow-inner"
                  />
                </div>

                {/* Dose-response Correlation Reference Grid */}
                <div className="p-4 bg-slate-900 border-t border-slate-800">
                  <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    항암 약물 투약량에 따른 혈관 형태 차원 표준 가이드라인
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-850 text-center">
                      <p className="text-[10px] text-slate-500">대조군 (0%)</p>
                      <p className="text-xs font-bold text-slate-300 mt-1">D ≈ 1.7 ~ 1.8</p>
                      <p className="text-[9px] text-red-400 mt-0.5">조밀한 망 구조 (침습)</p>
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-850 text-center">
                      <p className="text-[10px] text-slate-500">저농도 (25%)</p>
                      <p className="text-xs font-bold text-slate-300 mt-1">D ≈ 1.5 ~ 1.6</p>
                      <p className="text-[9px] text-orange-400 mt-0.5">성장 차단 개시</p>
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-850 text-center">
                      <p className="text-[10px] text-slate-500">중농도 (50%)</p>
                      <p className="text-xs font-bold text-slate-300 mt-1">D ≈ 1.3 ~ 1.4</p>
                      <p className="text-[9px] text-yellow-400 mt-0.5">분지 감소 뚜렷함</p>
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-850 text-center">
                      <p className="text-[10px] text-slate-500">고농도 (80%+)</p>
                      <p className="text-xs font-bold text-slate-300 mt-1">D &lt; 1.15</p>
                      <p className="text-[9px] text-emerald-400 mt-0.5">혈관 완전 소멸 유도</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
