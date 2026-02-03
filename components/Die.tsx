import React from 'react';
import { DieState, DiceStyle } from '../types';
import { DICE_STYLES } from '../constants';

interface DieProps {
  die: DieState;
  onClick: (id: number) => void;
  style: DiceStyle;
  index: number;
  isStashed?: boolean;
}

export const Die: React.FC<DieProps> = ({ die, onClick, style, index, isStashed = false }) => {
  const visuals = DICE_STYLES[style];

  const getPips = (val: number) => {
    const commonClass = `${visuals.pip} absolute rounded-full transform -translate-x-1/2 -translate-y-1/2`;
    const sizeClass = "w-2.5 h-2.5 md:w-3.5 md:h-3.5";

    const pip = (top: string, left: string) => (
      <div className={`${sizeClass} ${commonClass}`} style={{ top, left }} />
    );

    switch (val) {
      case 1: return <>{pip('50%', '50%')}</>;
      case 2: return <>{pip('20%', '80%')} {pip('80%', '20%')}</>;
      case 3: return <>{pip('20%', '80%')} {pip('50%', '50%')} {pip('80%', '20%')}</>;
      case 4: return <>{pip('20%', '20%')} {pip('20%', '80%')} {pip('80%', '20%')} {pip('80%', '80%')}</>;
      case 5: return <>{pip('20%', '20%')} {pip('20%', '80%')} {pip('50%', '50%')} {pip('80%', '20%')} {pip('80%', '80%')}</>;
      case 6: return <>{pip('20%', '20%')} {pip('20%', '80%')} {pip('50%', '20%')} {pip('50%', '80%')} {pip('80%', '20%')} {pip('80%', '80%')}</>;
      default: return null;
    }
  };

  const isInteractive = !die.isLocked && !die.isRolling;
  
  let animationClass = "";
  let opacityClass = "opacity-100";

  if (die.isRolling) {
     animationClass = "animate-shake"; 
     opacityClass = "opacity-80"; 
  }

  // Lift effect for held (scale up slightly and shadow)
  const heldClass = (die.isHeld && !die.isLocked) ? "scale-105 shadow-xl z-20" : "z-10";
  
  // Stashed dice (locked or held) are dimmer if locked, but standard size if held
  const lockedStyle = die.isLocked ? "brightness-[0.85] grayscale-[0.2]" : "";
  const heldRing = (die.isHeld && !die.isLocked) ? `ring-2 ring-offset-2 ring-offset-transparent ${visuals.ring}` : "";

  // Position Style
  // If stashed, we ignore absolute position and rotation
  const positionStyle: React.CSSProperties = isStashed ? {
      position: 'relative',
      transform: 'none',
      margin: '0 4px'
  } : {
    position: 'absolute',
    left: `${die.position.x}%`,
    top: `${die.position.y}%`,
    transform: `translate(-50%, -50%) rotate(${die.position.rotation}deg)`,
  };

  return (
    <div 
      onClick={() => isInteractive && onClick(die.id)}
      style={positionStyle}
      className={`
        ${isStashed ? 'w-12 h-12 md:w-16 md:h-16' : 'w-14 h-14 md:w-20 md:h-20'}
        ${visuals.bg} rounded-xl shadow-[0_4px_8px_-1px_rgba(0,0,0,0.4)]
        border ${visuals.border}
        transition-all duration-300 ease-out
        ${animationClass} ${opacityClass} ${heldClass} ${lockedStyle} ${heldRing}
        flex flex-col justify-center items-center shrink-0
        ${isInteractive ? 'cursor-pointer hover:scale-105' : ''}
      `}
    >
      {!die.isRolling && getPips(die.value)}
    </div>
  );
};