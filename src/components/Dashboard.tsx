import React from 'react';
import { Activity, ShieldAlert, Cpu, Layers, ChevronRight, BookOpen, HeartPulse, Sparkles } from 'lucide-react';

interface DashboardProps {
  onSelectSimulator: (type: 'vessel' | 'dendrimer' | 'kinesin') => void;
}

export default function Dashboard({ onSelectSimulator }: DashboardProps) {
  return (
    <div className="min-h-screen bg-[#040814] text-slate-100 flex flex-col justify-between overflow-x-hidden">
      {/* Background ambient glowing shapes */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-900/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-950/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Main Container */}
      <div className="flex-grow flex flex-col items-center justify-center p-6 md:p-12 max-w-7xl mx-auto w-full z-10">
        
        {/* Welcome Header */}
        <div className="text-center max-w-3xl mx-auto mb-12 md:mb-16 animate-fadeIn">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            <span>종합 생체 물리 & 약물전달 공학 실습실</span>
          </div>
          
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-white mb-4 bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
            암 미세환경 & 나노 약물전달<br />통합 시뮬레이터
          </h1>
          
          <p className="text-sm md:text-base text-slate-400 leading-relaxed max-w-2xl mx-auto">
            종양 유래 사이토카인 구배에 따른 신생혈관 기하 패턴과 덴드리머 나노 구조 설계를 통한 고차원 표적 약물 전달 시스템(DDS), 그리고 생체 분자모터 키네신 모사 가동 환경을 제어하고 분석하는 통합 의과학 실습 플랫폼입니다.
          </p>
        </div>

        {/* Simulator Selection Cards Grid (3 Cards on Large screen) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full max-w-6xl mb-12">
          
          {/* Card 1: Vessel Angiogenesis Simulator */}
          <div 
            onClick={() => onSelectSimulator('vessel')}
            className="group relative bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-red-500/30 rounded-3xl p-6 shadow-2xl transition-all duration-300 cursor-pointer overflow-hidden hover:translate-y-[-4px] flex flex-col justify-between"
          >
            <div>
              {/* Top Red-glowing active corner */}
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-red-600 via-pink-600 to-transparent opacity-30 group-hover:opacity-100 transition-opacity" />
              
              <div className="flex justify-between items-start mb-6">
                <div className="w-12 h-12 bg-red-950/40 border border-red-900/30 text-red-500 rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <Activity className="w-6 h-6 animate-pulse" />
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 uppercase tracking-wider">
                  Angiogenesis Lab
                </span>
              </div>

              <h3 className="text-lg font-bold text-white mb-2 group-hover:text-red-400 transition-colors flex items-center gap-2">
                암 신생혈관 & 항암 프랙탈 분석
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
              </h3>

              <p className="text-[11px] text-slate-400 leading-relaxed mb-6">
                종양 분출 촉진 인자(VEGF) 농도 구배에 따른 신생 혈관 성장 및 추적 궤도를 시뮬레이션하고, 치료제 용량 투약에 따른 분지 억제 변화를 유사 프랙탈(D차원) 기하 기법으로 분석합니다.
              </p>
            </div>

            {/* Micro infographics feature lists */}
            <div className="space-y-2 pt-4 border-t border-slate-850">
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full flex-shrink-0" />
                <span>실시간 VEGF 자극원 자율 주행 수식</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full flex-shrink-0" />
                <span>Box-counting 알고리즘 기반 혈관차원 분석</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full flex-shrink-0" />
                <span>치료제 가상 투입 반응도 동적 곡선 제공</span>
              </div>
            </div>
          </div>

          {/* Card 2: Dendrimer DDS Carrier Simulator */}
          <div 
            onClick={() => onSelectSimulator('dendrimer')}
            className="group relative bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-indigo-500/30 rounded-3xl p-6 shadow-2xl transition-all duration-300 cursor-pointer overflow-hidden hover:translate-y-[-4px] flex flex-col justify-between"
          >
            <div>
              {/* Top Indigo-glowing active corner */}
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-indigo-600 via-violet-600 to-transparent opacity-30 group-hover:opacity-100 transition-opacity" />

              <div className="flex justify-between items-start mb-6">
                <div className="w-12 h-12 bg-indigo-950/40 border border-indigo-900/30 text-indigo-400 rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <Cpu className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 uppercase tracking-wider">
                  Nanocarrier Lab
                </span>
              </div>

              <h3 className="text-lg font-bold text-white mb-2 group-hover:text-indigo-400 transition-colors flex items-center gap-2">
                덴드리머 DDS 나노 약물 설계실
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
              </h3>

              <p className="text-[11px] text-slate-400 leading-relaxed mb-6">
                나무 가지형 덴드리머 나노 고분자의 세대 깊이와 말단기(전하, 표적 리간드) 개질 설계를 3D 회전 모델러로 시뮬레이션하고, 수동/능동 표적 투과율 및 방출 반응 곡선을 평가합니다.
              </p>
            </div>

            {/* Micro infographics feature lists */}
            <div className="space-y-2 pt-4 border-t border-slate-850">
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full flex-shrink-0" />
                <span>3D 입체 덴드리머 트리 결합 구조 생성기</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full flex-shrink-0" />
                <span>방출 속도론 피드백 리포팅 곡선 실시간 모델</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full flex-shrink-0" />
                <span>나노 표면 전하량 및 세포 투과 효율 계산</span>
              </div>
            </div>
          </div>

          {/* Card 3: Fractal Kinesin 3D Runner Simulator */}
          <div 
            onClick={() => onSelectSimulator('kinesin')}
            className="group relative bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-emerald-500/30 rounded-3xl p-6 shadow-2xl transition-all duration-300 cursor-pointer overflow-hidden hover:translate-y-[-4px] flex flex-col justify-between"
          >
            <div>
              {/* Top Emerald-glowing active corner */}
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-emerald-600 via-teal-600 to-transparent opacity-30 group-hover:opacity-100 transition-opacity" />

              <div className="flex justify-between items-start mb-6">
                <div className="w-12 h-12 bg-emerald-950/40 border border-emerald-900/30 text-emerald-400 rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <HeartPulse className="w-6 h-6 animate-pulse" />
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-wider">
                  Molecular Motor Lab
                </span>
              </div>

              <h3 className="text-lg font-bold text-white mb-2 group-hover:text-emerald-400 transition-colors flex items-center gap-2">
                키네신 나노 3D 주행 모듈러
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
              </h3>

              <p className="text-[11px] text-slate-400 leading-relaxed mb-6">
                세포 내 고속 수송로인 미세소관 필라멘트를 따라 보행 운동하는 Kinesin 나노 모터의 동적 경로를 리드미컬 비트 탭 시뮬레이션으로 조종하고, ATP 에너지 소모 수치를 측정합니다.
              </p>
            </div>

            {/* Micro infographics feature lists */}
            <div className="space-y-2 pt-4 border-t border-slate-850">
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full flex-shrink-0" />
                <span>3차원 Selective Bloom 형광 나노 모사 엔진</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full flex-shrink-0" />
                <span>BPM 132 연동 하이퍼 스피드 주행 물리 시스템</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full flex-shrink-0" />
                <span>ATP 에너지 잔량 유지 및 듀얼 건반 실시간 타점</span>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Educational Concept Callout */}
        <div className="max-w-4xl w-full bg-slate-900/20 border border-slate-850 rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row items-center gap-4 text-slate-400 text-xs">
          <div className="p-2.5 bg-slate-850 rounded-xl text-indigo-400">
            <BookOpen className="w-5 h-5" />
          </div>
          <p className="leading-relaxed text-center sm:text-left">
            <strong className="text-slate-200">의학 교육 통합 연계 가치:</strong> 본 시뮬레이터 시스템은 암의 미세 환경 구축 과정에 필수적인 혈관 공급망 성상과, 이를 표적화하여 파괴하는 첨단 약학 나노 캐리어 디자인 기전을 직접 설계 및 실험해보는 최적의 반응형 의과학 교육 환경을 구축합니다.
          </p>
        </div>

      </div>

      {/* Modern Dashboard Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-6 text-center text-[10px] text-slate-500 z-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-3">
          <p>© Cancer Microenvironment & Nanocarrier Interactive Simulation Hub</p>
          <div className="flex gap-4">
            <span className="flex items-center gap-1"><HeartPulse className="w-3.5 h-3.5 text-red-500" /> 통합 의학 공학 아카이브</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
