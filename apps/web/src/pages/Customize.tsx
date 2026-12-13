import { canPickDie, DIE_GROUPS, dieOf, dieSkin, getSeatColor, previewFrame, restingFrame, type DieId } from '@podpal/core';
import { useCallback, useState } from 'react';
import { Navigate } from 'react-router-dom';

import { DieCanvas } from '../components/me/DieCanvas';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { playerApi } from '../services/api';
import { Button, Icon, Section, Sheet, showToast, TopBar } from '../ui';

const SEATS = [1, 2, 3, 4, 5, 6];

/** A seat's colours as the live game paints them */
const seatPaint = (seat: number) => {
  const color = getSeatColor(seat);
  return { background: `linear-gradient(135deg, ${color.primary}, ${color.dark})` };
};

/** Customize: what a player puts on their own seat. For now, the die they roll for first player. */
function Customize() {
  const { currentPlayer, isGuest, refreshPlayer } = useAuth();
  const [open, setOpen] = useState<DieId | null>(null);

  if (isGuest || !currentPlayer) return <Navigate to={routes.settings()} replace />;
  const mine = dieOf(currentPlayer.dice);
  const picker = { hasPlus: currentPlayer.has_plus === true, current: currentPlayer.dice };

  return (
    <>
      <TopBar backTo={routes.settings()} />
      <h1 className="type-display-l text-text-primary">Customize</h1>

      <div className="me-seat" style={seatPaint(1)}>
        <b className="me-seat__name">{currentPlayer.name}</b>
        <span className="me-seat__life">40</span>
        <DieCanvas className="me-seat__die" still={mine} frame={(w, h) => restingFrame(mine, 1, w, h, 96)} label={dieSkin(mine).name} />
      </div>

      {DIE_GROUPS.map((group) => (
        <Section key={group.title} title={group.title} className="mt-6">
          <div className="me-dice">
            {group.dice.map((skin) => {
              const on = skin.id === mine;
              const locked = !canPickDie(skin.id, picker);
              return (
                <button key={skin.id} type="button" className={`me-die${on ? ' me-die--on' : ''}`} onClick={() => setOpen(skin.id)}>
                  <span className="me-die__well">
                    <DieCanvas className="me-die__art" still={skin.id} frame={(w, h) => restingFrame(skin.id, skin.seat, w, h, 63)} />
                  </span>
                  <span className="me-die__name type-label text-text-primary">{skin.name}</span>
                  {skin.colours && <span className="me-die__colours type-caption text-text-secondary">{skin.colours}</span>}
                  <span className={`me-die__state type-caption${on ? ' text-accent' : ' text-text-secondary'}`}>
                    {on ? <><Icon name="check" size={14} />On</> : locked ? <><Icon name="lock" size={13} />Plus</> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>
      ))}

      <DiePreview
        die={open}
        mine={mine}
        locked={open != null && !canPickDie(open, picker)}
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

/** A die playing on a seat, in any seat's colours, with the way to roll it */
function DiePreview({ die, mine, locked, onClose, onUse }: {
  die: DieId | null;
  mine: DieId;
  locked: boolean;
  onClose: () => void;
  onUse: (die: DieId) => Promise<void>;
}) {
  const [shown, setShown] = useState<DieId | null>(die);
  const [seat, setSeat] = useState(1);
  const [saving, setSaving] = useState(false);
  // A new die opens on its own seat; the sheet keeps the last one while it slides away
  if (die && die !== shown) {
    setShown(die);
    setSeat(dieSkin(die).seat);
  }
  const skin = shown ? dieSkin(shown) : null;
  const frame = useCallback((w: number, h: number, elapsed: number) => previewFrame(shown ?? 'standard', elapsed, seat, w, h, 96), [shown, seat]);

  return (
    <Sheet open={die != null} onClose={onClose} label={skin?.name ?? 'Dice'}>
      {skin && (
        <div className="me-dicepv">
          <div className="me-dicepv__head">
            <h2 className="type-display-s text-text-primary">{skin.name}</h2>
            <span className="type-label text-text-tertiary">{skin.colours ?? 'Dice'}</span>
          </div>
          <div className="me-dicepv__seat" style={seatPaint(seat)}>
            <DieCanvas key={`${skin.id}-${seat}`} className="me-dicepv__art" playing frame={frame} label={skin.name} />
          </div>
          <div className="me-dicepv__seats" role="radiogroup" aria-label="Seat">
            {SEATS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === seat}
                aria-label={`Seat ${n}`}
                className={`me-dicepv__chip${n === seat ? ' me-dicepv__chip--on' : ''}`}
                style={seatPaint(n)}
                onClick={() => setSeat(n)}
              />
            ))}
          </div>
          <div className="mt-[18px]">
            {skin.id === mine ? (
              <Button block disabled icon="check">On</Button>
            ) : locked ? (
              <Button block disabled icon="lock">Plus</Button>
            ) : (
              <Button
                block
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  await onUse(skin.id);
                  setSaving(false);
                }}
              >
                Use
              </Button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

export default Customize;
