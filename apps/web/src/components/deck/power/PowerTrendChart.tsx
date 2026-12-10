import { powerText, type PowerTrend } from '@podpal/core';

/** The power after every game, from the list score, wins solid and losses open, the bracket bands behind. */
export function PowerTrendChart({ trend }: { trend: PowerTrend }) {
  const first = trend.points[0];
  const last = trend.points[trend.points.length - 1];
  const line = trend.points.map((p) => `${p.x * 100},${(1 - p.y) * 100}`).join(' ');
  const area = `${line} 100,100 0,100`;
  return (
    <div className="stats-power-trend">
      <div className="stats-power-trend__plot" role="img" aria-label={`Power ${powerText(first.power)} to ${powerText(last.power)}`}>
        {trend.bands.map((band, index) => (
          <div
            key={band.bracket}
            className="stats-power-trend__band"
            data-lit={band.lit ? '' : undefined}
            data-top={index === trend.bands.length - 1 ? '' : undefined}
            style={{ bottom: `${band.from * 100}%`, height: `${(band.to - band.from) * 100}%` }}
          >
            <span>{band.bracket}</span>
          </div>
        ))}
        <div className="stats-power-trend__inner">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon className="stats-power-trend__area" points={area} />
            <polyline className="stats-power-trend__line" points={line} vectorEffect="non-scaling-stroke" />
          </svg>
          {trend.points.map((point, index) => (
            <i key={index} className="stats-power-trend__dot" data-kind={point.kind} style={{ left: `${point.x * 100}%`, bottom: `${point.y * 100}%` }} />
          ))}
          <b className="stats-power-trend__now" style={{ left: `${last.x * 100}%`, bottom: `${last.y * 100}%` }}>
            {powerText(last.power)}
          </b>
        </div>
      </div>
      <div className="stats-power-trend__x" aria-hidden="true">
        {trend.dates.map((date) => (
          <span key={date.x}>{date.text}</span>
        ))}
      </div>
    </div>
  );
}
