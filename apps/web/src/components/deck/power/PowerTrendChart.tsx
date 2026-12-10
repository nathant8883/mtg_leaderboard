import { powerText, type PowerTrend } from '@podpal/core';
import { useLayoutEffect, useState } from 'react';

const HEIGHT = 140;
/** Room above the highest line and under the lowest */
const PAD = 6;
/** Where the lines start, right of their numbers, and where the points start and end */
const LINE_FROM = 22;
const FIRST = 26;
const LAST_INSET = 14;

/** The power after every game from where it started, wins solid and losses open, on whole-number lines with the
 *  bracket edges a shade stronger. */
export function PowerTrendChart({ trend }: { trend: PowerTrend }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!node) return;
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  const X = (x: number) => FIRST + x * (width - FIRST - LAST_INSET);
  const Y = (y: number) => PAD + (HEIGHT - PAD * 2) * (1 - y);
  const first = trend.points[0];
  const last = trend.points[trend.points.length - 1];
  const line = trend.points.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ');

  return (
    <div className="stats-power-trend">
      <div ref={setNode} className="stats-power-trend__plot" role="img" aria-label={`Power ${powerText(first.power)} to ${powerText(last.power)}`}>
        {width > 0 ? (
          <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true">
            {trend.lines.map((grid) => (
              <g key={grid.value}>
                <line className="stats-power-trend__grid" data-edge={grid.edge ? '' : undefined} x1={LINE_FROM} x2={width} y1={Y(grid.y)} y2={Y(grid.y)} />
                <text className="stats-power-trend__value" x={0} y={Y(grid.y) + 4}>
                  {grid.value}
                </text>
              </g>
            ))}
            <polyline className="stats-power-trend__line" points={line} />
            {trend.points.map((point, index) => (
              <circle
                key={index}
                className="stats-power-trend__dot"
                data-kind={point.kind}
                cx={X(point.x)}
                cy={Y(point.y)}
                r={point.kind === 'last' ? 7 : point.kind === 'win' ? 4.5 : 4}
              />
            ))}
            <text className="stats-power-trend__start" x={X(first.x)} y={Y(first.y) + (trend.startBelow ? 18 : -10)}>
              {powerText(first.power)}
            </text>
            <text className="stats-power-trend__now" x={X(last.x) - 12} y={Y(last.y) - 12}>
              {powerText(last.power)}
            </text>
          </svg>
        ) : null}
      </div>
      <div className="stats-power-trend__x" aria-hidden="true">
        {trend.dates.map((date) => (
          <span key={date.x}>{date.text}</span>
        ))}
      </div>
    </div>
  );
}
