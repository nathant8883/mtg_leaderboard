import { DIE_GROUPS, dieOf, dieSkin, getSeatColor, previewFrame, restingFrame, type DieId } from '@podpal/core';
import { useCallback, useState } from 'react';

import { Button, Icon, Section, Sheet } from '../../ui';
import { DieCanvas } from './DieCanvas';

const SEATS = [1, 2, 3, 4, 5, 6];

/** A seat's colours as the live game paints them */
const seatPaint = (seat: number) => {
  const color = getSeatColor(seat);
  return { background: `linear-gradient(135deg, ${color.primary}, ${color.dark})` };
};

/** A die at rest, bare, filling whatever box its class gives it */
export function RestingDie({ die, size, className, label }: { die: string | null | undefined; size: number; className?: string; label?: string }) {
  const id = dieOf(die);
  return <DieCanvas className={className} still={id} frame={(w, h) => restingFrame(id, dieSkin(id).seat, w, h, size)} label={label} />;
}

/** The first seat with a player on it: their name, a deck under it, 40 life and the die it rolls */
export function DieSeat({ name, deck, die }: { name: string; deck?: string; die: DieId }) {
  return (
    <div className="me-seat" style={seatPaint(1)}>
      <b className="me-seat__name">{name}</b>
      {deck ? <span className="me-seat__deck">{deck}</span> : null}
      <span className="me-seat__life">40</span>
      <DieCanvas className="me-seat__die" still={die} frame={(w, h) => restingFrame(die, 1, w, h, 96)} label={dieSkin(die).name} />
    </div>
  );
}

/** Every die, in its groups: On on the one in use, the lock and Plus on the ones out of reach */
export function DieRails({ current, locked, onOpen }: { current: DieId | null; locked: (die: DieId) => boolean; onOpen: (die: DieId) => void }) {
  return (
    <>
      {DIE_GROUPS.map((group) => (
        <Section key={group.title} title={group.title} className="mt-6">
          <div className="me-dice">
            {group.dice.map((skin) => {
              const on = skin.id === current;
              return (
                <button key={skin.id} type="button" className={`me-die${on ? ' me-die--on' : ''}`} onClick={() => onOpen(skin.id)}>
                  <span className="me-die__well">
                    <DieCanvas className="me-die__art" still={skin.id} frame={(w, h) => restingFrame(skin.id, skin.seat, w, h, 63)} />
                  </span>
                  <span className="me-die__name type-label text-text-primary">{skin.name}</span>
                  {skin.colours && <span className="me-die__colours type-caption text-text-secondary">{skin.colours}</span>}
                  <span className={`me-die__state type-caption${on ? ' text-accent' : ' text-text-secondary'}`}>
                    {on ? <><Icon name="check" size={14} />On</> : locked(skin.id) ? <><Icon name="lock" size={13} />Plus</> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>
      ))}
    </>
  );
}

/** A die playing on a seat, in any seat's colours, with the way to roll it */
export function DiePreview({ die, current, locked, onClose, onUse }: {
  die: DieId | null;
  current: DieId | null;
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
            {skin.id === current ? (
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
