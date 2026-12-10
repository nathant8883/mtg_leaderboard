import { DOT_CHART, dotBottom, dotChartHeight, dotFaded, dotRiseDelay, type DotChart, type RankView } from '@podpal/core';
import { memo } from 'react';

interface PowerDotsProps {
  chart: DotChart;
  view: RankView;
  /** Raise the dots in: the page has just opened. */
  rise: boolean;
}

/** The dot chart over the band: every deck one small dot, stacked by power; the viewer's in the accent, the ones
 *  the page is not showing faded. */
export const PowerDots = memo(function PowerDots({ chart, view, rise }: PowerDotsProps) {
  return (
    <div className="stats-dots" style={{ height: dotChartHeight(chart.levels) }} aria-hidden="true">
      {chart.dots.map((dot) => (
        <i
          key={dot.deck_id}
          data-mine={dot.mine || undefined}
          data-faded={dotFaded(dot, view) || undefined}
          data-rise={rise || undefined}
          style={{
            left: `calc(${(dot.column / DOT_CHART.columns) * 100}% + 1px)`,
            bottom: dotBottom(dot.level),
            animationDelay: rise ? `${dotRiseDelay(dot)}ms` : undefined,
          }}
        />
      ))}
    </div>
  );
});
