import { LEARN_TRACK_CALLS, type LearnPanelKey } from '@podpal/core';

/**
 * The pictures of How PodPal works: screenshots of the phone app (night theme, a made-up pod), the
 * same files the phone app shows (apps/mobile/assets/images/learn). Each sits in the frame at its own
 * shape, as large as the frame allows; the live game is landscape and keeps the gesture key under it.
 */
interface Shot {
  name: string;
  width: number;
  height: number;
}

/** The two New game screens and the live game, all one size */
const LANDSCAPE = { width: 760, height: 371 };

const LEARN_SHOTS: Record<LearnPanelKey, readonly Shot[]> = {
  pod: [{ name: 'pod', width: 560, height: 804 }],
  start: [
    { name: 'start-new', ...LANDSCAPE },
    { name: 'start-seats', ...LANDSCAPE },
  ],
  track: [{ name: 'track', ...LANDSCAPE }],
  stats: [{ name: 'stats', width: 560, height: 799 }],
  power: [{ name: 'power', width: 560, height: 861 }],
  events: [{ name: 'events', width: 560, height: 853 }],
};

export function LearnPicture({ panel }: { panel: LearnPanelKey }) {
  return (
    <div className={`learn-shots learn-shots--${panel}`}>
      {LEARN_SHOTS[panel].map((shot) => (
        <img
          key={shot.name}
          className={shot.width > shot.height ? 'learn-shot learn-shot--wide' : 'learn-shot'}
          src={`/learn/${shot.name}.jpg`}
          width={shot.width}
          height={shot.height}
          alt=""
          draggable={false}
        />
      ))}
      {panel === 'track' ? (
        <dl className="learn-calls">
          {LEARN_TRACK_CALLS.map((call) => (
            <div key={call.gesture} className="learn-calls__row">
              <dt className={call.accent ? 'learn-calls__key learn-calls__key--accent' : 'learn-calls__key'}>{call.gesture}</dt>
              <dd className="learn-calls__does">{call.does}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
