import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { DEFAULT_FACING, FACINGS, FACING_LABELS, type Facing } from '@podpal/core';

interface GameSetupProps {
  initialPlayerCount: number;
  initialStartingLife: number;
  initialFacing?: Facing;
  onComplete: (playerCount: number, startingLife: number, facing: Facing, quickPlay?: boolean) => void;
  onExit: () => void;
  isQuickPlay?: boolean;
}

const headingClass = 'text-sm font-semibold text-[#9ca3af] m-0 mb-2 uppercase tracking-[0.5px]';

// One of a row of choices: the player counts and the facings share it
const choiceClass = (selected: boolean) =>
  `flex-1 p-3 rounded-[8px] text-white text-lg font-bold cursor-pointer transition-all ${
    selected
      ? 'bg-gradient-purple border-[#667eea]'
      : 'bg-[#1a1b1e] border-[#2c2e33] hover:border-[#667eea]'
  } border-2`;

function GameSetup({ initialPlayerCount, initialStartingLife, initialFacing = DEFAULT_FACING, onComplete, onExit, isQuickPlay }: GameSetupProps) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [playerCount, setPlayerCount] = useState<number>(initialPlayerCount);
  const [startingLife, setStartingLife] = useState<number>(initialStartingLife);
  const [facing, setFacing] = useState<Facing>(initialFacing);

  const playerCountOptions = [2, 3, 4, 5, 6];

  const handleStartingLifeChange = (delta: number) => {
    const newLife = startingLife + delta;
    if (newLife >= 1 && newLife <= 200) {
      setStartingLife(newLife);
    }
  };

  const handleNext = () => {
    onComplete(playerCount, startingLife, facing);
  };

  return (
    <div className="min-h-screen max-h-screen p-4 overflow-y-hidden box-border flex flex-col">
      <div className="text-center mb-4 relative">
        <button
          className="absolute left-0 top-0 w-11 h-11 bg-[rgba(255,255,255,0.1)] border-2 border-[rgba(255,255,255,0.2)] rounded-[8px] text-white text-2xl cursor-pointer transition-all flex items-center justify-center p-0 hover:bg-[rgba(255,255,255,0.15)] hover:border-[rgba(255,255,255,0.3)] hover:scale-105"
          onClick={() => {
            if (isQuickPlay) {
              // In quick play mode, logout (clear guest mode) and go back to login
              logout();
              navigate('/login');
            } else {
              // In normal mode, exit to home (dashboard)
              onExit();
            }
          }}
          title={isQuickPlay ? "Back to Login" : "Exit to Home"}
        >
          ✕
        </button>
        <h1 className="text-[28px] font-semibold m-0 bg-gradient-purple bg-clip-text text-transparent">
          {isQuickPlay ? 'Quick Play Setup' : 'Match Setup'}
        </h1>
      </div>

      {/* Player Count and Facing, side by side: the screen has no height to spare.
          Where the two do not fit on one line (a phone held upright) Facing goes underneath. */}
      <div className="mb-4 flex flex-wrap gap-4">
        <div className="flex-1">
          <h3 className={headingClass}>Number of Players</h3>
          <div className="flex gap-2">
            {playerCountOptions.map((count) => (
              <button
                key={count}
                className={choiceClass(playerCount === count)}
                onClick={() => setPlayerCount(count)}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1">
          <h3 className={headingClass}>Facing</h3>
          <div className="flex gap-2">
            {FACINGS.map((way) => (
              <button
                key={way}
                className={`${choiceClass(facing === way)} whitespace-nowrap`}
                aria-pressed={facing === way}
                onClick={() => setFacing(way)}
              >
                {FACING_LABELS[way]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Starting Life Selector */}
      <div className="mb-4">
        <h3 className={headingClass}>Starting Life</h3>
        <div className="flex items-center justify-center gap-6 mb-3">
          <button
            className="w-16 h-16 bg-[#2c2e33] border-2 border-[#3c3e43] rounded-[12px] text-white text-[32px] font-bold cursor-pointer transition-all flex items-center justify-center hover:bg-[#667eea] hover:border-[#667eea] hover:scale-105 active:scale-95"
            onClick={() => handleStartingLifeChange(-1)}
          >
            −
          </button>
          <div className="text-5xl font-bold font-mono min-w-[100px] text-center text-[#10b981]">{startingLife}</div>
          <button
            className="w-16 h-16 bg-[#2c2e33] border-2 border-[#3c3e43] rounded-[12px] text-white text-[32px] font-bold cursor-pointer transition-all flex items-center justify-center hover:bg-[#667eea] hover:border-[#667eea] hover:scale-105 active:scale-95"
            onClick={() => handleStartingLifeChange(1)}
          >
            +
          </button>
        </div>
        <div className="flex gap-2 justify-center">
          {[20, 30, 40].map((life) => (
            <button
              key={life}
              className={`py-2 px-4 rounded-[6px] text-sm font-semibold cursor-pointer transition-all ${
                startingLife === life
                  ? 'bg-[rgba(16,185,129,0.2)] border-[#10b981] text-[#10b981]'
                  : 'bg-[#1a1b1e] border-[#2c2e33] text-[#9ca3af] hover:border-[#10b981] hover:text-[#10b981]'
              } border`}
              onClick={() => setStartingLife(life)}
            >
              {life}
            </button>
          ))}
        </div>
      </div>

      {/* Action Buttons - pushed to bottom */}
      <div className="mt-auto">
      {isQuickPlay ? (
        <button
          className="w-full py-4 px-8 bg-gradient-to-br from-[#10b981] to-[#059669] border-none rounded-[8px] text-white text-base font-semibold cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(16,185,129,0.4)]"
          onClick={handleNext}
        >
          Start Game
        </button>
      ) : (
        <div className="flex gap-2">
          <button
            className="flex-1 py-4 px-4 bg-gradient-to-br from-[#667eea] to-[#764ba2] border-none rounded-[8px] text-white text-base font-semibold cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(102,126,234,0.4)]"
            onClick={handleNext}
          >
            Next
          </button>
          {!isQuickPlay && (
            <button
              className="w-14 py-4 bg-[#2c2e33] border-2 border-[#3c3e43] rounded-[8px] text-[#9ca3af] cursor-pointer transition-all hover:border-[#10b981] hover:text-[#10b981] flex items-center justify-center"
              onClick={() => onComplete(playerCount, startingLife, facing, true)}
              title="Quick Play - Skip player selection"
            >
              <Zap size={20} />
            </button>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

export default GameSetup;
