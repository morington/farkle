import React from 'react';
import { Target, AlertCircle } from 'lucide-react';

interface InfoPanelProps {
  currentRoundScore: number;
  targetScore: number;
  message: string;
}

export const InfoPanel: React.FC<InfoPanelProps> = ({ 
  currentRoundScore, 
  targetScore,
  message,
}) => {

  return (
    <div className="flex flex-col items-center w-full max-w-2xl mx-auto pointer-events-none transition-all duration-300">
      
      {/* Top Status Bar */}
      <div className="flex items-center gap-4 mb-2">
         <div className="glass-panel px-4 py-1.5 rounded-full flex items-center gap-2 shadow-lg">
            <Target size={14} className="text-blue-400" />
            <span className="text-xs font-bold tracking-widest uppercase text-blue-100/70">Цель: {targetScore}</span>
         </div>
      </div>

      {/* Main Message Bubble */}
      <div className="mb-6">
        <span className="text-white font-display text-xl md:text-2xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)] bg-gradient-to-r from-transparent via-black/40 to-transparent px-8 py-1 rounded-lg">
           {message}
        </span>
      </div>

      {/* Current Pot Display */}
      <div className={`transition-all duration-500 transform ${currentRoundScore > 0 ? 'scale-100 opacity-100 translate-y-0' : 'scale-90 opacity-0 translate-y-4'}`}>
          <div className="flex flex-col items-center">
            <div className="relative">
              <div className="text-6xl md:text-7xl font-display font-bold text-transparent bg-clip-text bg-gradient-to-b from-yellow-300 to-yellow-600 drop-shadow-2xl filter">
                +{currentRoundScore}
              </div>
              <div className="absolute -inset-4 bg-yellow-500/10 blur-xl rounded-full -z-10"></div>
            </div>
            <div className="text-yellow-100/50 text-[10px] uppercase tracking-[0.3em] font-bold mt-1">
              На кону
            </div>
          </div>
      </div>
    </div>
  );
};