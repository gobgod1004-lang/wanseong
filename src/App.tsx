import React, { useState } from 'react';
import Dashboard from './components/Dashboard';
import VesselSimulator from './components/VesselSimulator';
import DendrimerSimulator from './components/DendrimerSimulator';
import KinesinSimulator from './components/KinesinSimulator';

export default function App() {
  const [currentView, setCurrentView] = useState<'home' | 'vessel' | 'dendrimer' | 'kinesin'>('home');

  return (
    <div className="bg-[#040814] min-h-screen text-slate-100 font-sans antialiased selection:bg-indigo-500/30">
      {currentView === 'home' && (
        <Dashboard onSelectSimulator={(type) => setCurrentView(type)} />
      )}
      {currentView === 'vessel' && (
        <VesselSimulator onBack={() => setCurrentView('home')} />
      )}
      {currentView === 'dendrimer' && (
        <DendrimerSimulator onBack={() => setCurrentView('home')} />
      )}
      {currentView === 'kinesin' && (
        <KinesinSimulator onBack={() => setCurrentView('home')} />
      )}
    </div>
  );
}
