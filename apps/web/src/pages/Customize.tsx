import { canPickDie, dieOf, type DieId } from '@podpal/core';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';

import { DiePreview, DieRails, DieSeat } from '../components/me/DicePicker';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { playerApi } from '../services/api';
import { showToast, TopBar } from '../ui';

/** Customize: what a player puts on their own seat. For now, the die they roll for first player. */
function Customize() {
  const { currentPlayer, isGuest, refreshPlayer } = useAuth();
  const [open, setOpen] = useState<DieId | null>(null);

  if (isGuest || !currentPlayer) return <Navigate to={routes.settings()} replace />;
  const mine = dieOf(currentPlayer.dice);
  const picker = { hasPlus: currentPlayer.has_plus === true, current: currentPlayer.dice };
  const locked = (die: DieId) => !canPickDie(die, picker);

  return (
    <>
      <TopBar backTo={routes.settings()} />
      <h1 className="type-display-l text-text-primary">Customize</h1>

      <DieSeat name={currentPlayer.name} die={mine} />
      <DieRails current={mine} locked={locked} onOpen={setOpen} />

      <DiePreview
        die={open}
        current={mine}
        locked={open != null && locked(open)}
        onClose={() => setOpen(null)}
        onUse={async (die) => {
          try {
            await playerApi.setDice(die);
            await refreshPlayer();
            setOpen(null);
          } catch {
            showToast("Couldn't save");
          }
        }}
      />
    </>
  );
}

export default Customize;
