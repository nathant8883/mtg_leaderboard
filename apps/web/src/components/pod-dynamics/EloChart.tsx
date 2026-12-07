import type { StatsEloChart } from '@podpal/core';
import { useLayoutEffect, useRef, useState } from 'react';

interface EloChartProps {
  chart: StatsEloChart;
}

// The mock's measures, in px: the plot starts clear of the axis numbers and stops short of the
// edge by the last point's radius; the top and bottom ticks sit 20 from the chart's edges.
const HEIGHT = 120;
const PLOT_LEFT = 34;
const PLOT_RIGHT = 4;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 100;

/** A player's Elo after each game: the line, its peak in the accent, the latest game's point. */
export function EloChart({ chart }: EloChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // Drawn in px at the column's own width, so the numbers and points keep their size
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const measure = () => setWidth(Math.round(node.getBoundingClientRect().width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const x = (at: number) => PLOT_LEFT + at * Math.max(0, width - PLOT_LEFT - PLOT_RIGHT);
  const y = (at: number) => PLOT_TOP + at * (PLOT_BOTTOM - PLOT_TOP);
  const round = (value: number) => Math.round(value * 10) / 10;

  const { points, ticks, peak, last } = chart;
  // The peak's number sits beside its point, on whichever side has the room
  const peakOnLeft = peak ? x(peak.x) > width - 60 : false;

  const lowest = Math.min(...points.map((point) => point.elo));
  const highest = Math.max(...points.map((point) => point.elo));
  const label =
    points.length === 1
      ? `Elo after 1 game: ${last.elo}`
      : `Elo after each of ${points.length} games: from ${points[0].elo} to ${last.elo}, lowest ${lowest}, highest ${highest}`;

  return (
    <div ref={box} className="stats-elo__chart">
      {width > 0 ? (
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={label}>
          {ticks.map((tick, index) => (
            <line
              key={tick.value}
              className="stats-elo__grid"
              x1={0}
              x2={width}
              y1={y(tick.y)}
              y2={y(tick.y)}
              strokeDasharray={index === 1 ? '2 4' : undefined}
            />
          ))}
          {ticks.map((tick) => (
            <text key={tick.value} className="stats-elo__tick" x={0} y={y(tick.y) - 4}>
              {tick.value}
            </text>
          ))}
          {points.length > 1 ? (
            <polyline className="stats-elo__line" points={points.map((point) => `${round(x(point.x))},${round(y(point.y))}`).join(' ')} />
          ) : null}
          {peak ? (
            <>
              <circle className="stats-elo__peak" cx={x(peak.x)} cy={y(peak.y)} r={3.5} />
              <text
                className="stats-elo__peak-label"
                x={x(peak.x) + (peakOnLeft ? -10 : 10)}
                y={y(peak.y) - 4}
                textAnchor={peakOnLeft ? 'end' : 'start'}
              >
                {peak.elo}
              </text>
            </>
          ) : null}
          <circle className="stats-elo__last" cx={x(last.x)} cy={y(last.y)} r={4} />
        </svg>
      ) : null}
    </div>
  );
}
