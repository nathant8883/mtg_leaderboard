import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { decklistApi, type BracketCardKey, type DeckBracket, type DeckStats, type ManaKey } from '../services/api';

// Mana colours tuned for the dark panels
const MANA: Record<ManaKey | 'generic', { name: string; fill: string }> = {
  W: { name: 'White', fill: '#F3E3B0' },
  U: { name: 'Blue', fill: '#4A9FE0' },
  B: { name: 'Black', fill: '#9A8CA8' },
  R: { name: 'Red', fill: '#E5533D' },
  G: { name: 'Green', fill: '#3DAA6B' },
  M: { name: 'Multicolor', fill: '#D4AF37' },
  C: { name: 'Colorless', fill: '#A0A4AA' },
  generic: { name: 'Generic', fill: '#5C5F66' },
};
const CURVE_KEYS: ManaKey[] = ['W', 'U', 'B', 'R', 'G', 'M', 'C'];
const TYPE_ORDER = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Battle', 'Land'];
const TYPE_TITLES: Record<string, string> = {
  Creature: 'Creatures', Instant: 'Instants', Sorcery: 'Sorceries', Artifact: 'Artifacts',
  Enchantment: 'Enchantments', Planeswalker: 'Planeswalkers', Battle: 'Battles', Land: 'Lands',
};
const BRACKET_NAMES: Record<number, string> = { 1: 'Exhibition', 2: 'Core', 3: 'Upgraded', 4: 'Optimized', 5: 'cEDH' };
const BRACKET_ROWS: { key: BracketCardKey; title: string }[] = [
  { key: 'game_changers', title: 'Game Changers' },
  { key: 'combos', title: 'Combos' },
  { key: 'mass_land_denial', title: 'Mass land denial' },
  { key: 'extra_turns', title: 'Extra turns' },
  { key: 'tutors', title: 'Tutors' },
];
const SOURCE_NAMES: Record<string, string> = { moxfield: 'Moxfield', manabox: 'ManaBox', archidekt: 'Archidekt' };

const tooltipStyle = {
  contentStyle: { background: '#1a1b1e', border: '1px solid #2C2E33', borderRadius: 8, fontSize: 12 },
  itemStyle: { color: '#C1C2C5' },
  labelStyle: { color: '#fff' },
};

function Panel({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-[#25262B] border border-[#2C2E33] rounded-[10px] p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-[12px] uppercase tracking-[0.5px] text-[#909296] font-semibold m-0">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`text-[11px] font-semibold rounded-[10px] px-2 py-0.5 border cursor-pointer ${
        on ? 'bg-[#667eea] border-[#667eea] text-white' : 'bg-transparent border-[#2C2E33] text-[#909296]'
      }`}
    >
      {label}
    </button>
  );
}

function Big({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-white text-lg font-bold leading-tight">{value}</span>
      <span className="text-[11px] text-[#909296]">{label}</span>
    </div>
  );
}

function ManaPie({ data }: { data: { key: ManaKey | 'generic'; value: number }[] }) {
  const shown = data.filter(d => d.value > 0);
  const total = shown.reduce((s, d) => s + d.value, 0);
  if (!total) return <div className="text-[#909296] text-sm py-6 text-center">—</div>;
  return (
    <div className="flex items-center gap-3">
      <div className="w-[130px] h-[130px] flex-shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={shown} dataKey="value" nameKey="key" innerRadius={34} outerRadius={60} paddingAngle={1} stroke="none" isAnimationActive={false}>
              {shown.map(d => <Cell key={d.key} fill={MANA[d.key].fill} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="list-none m-0 p-0 flex-1 min-w-0 text-[13px]">
        {shown.map(d => (
          <li key={d.key} className="flex items-center gap-2 leading-6">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: MANA[d.key].fill }} />
            <span className="text-[#C1C2C5] flex-1 truncate">{MANA[d.key].name}</span>
            <span className="text-white font-semibold tabular-nums">{Math.round(d.value * 10) / 10}</span>
            <span className="text-[#666] w-10 text-right tabular-nums">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DeckStatsTab({ deckId }: { deckId: string }) {
  const [stats, setStats] = useState<DeckStats | null | undefined>(undefined);
  const [withGeneric, setWithGeneric] = useState(false);
  const [allColors, setAllColors] = useState(false);

  useEffect(() => {
    let cancelled = false;
    decklistApi.stats(deckId).then(s => { if (!cancelled) setStats(s); }).catch(() => { if (!cancelled) setStats(null); });
    return () => { cancelled = true; };
  }, [deckId]);

  if (stats === undefined) return <div className="text-[#909296] text-sm py-8 text-center">Loading…</div>;
  if (stats === null) return <div className="text-[#909296] text-sm py-8 text-center">No stats</div>;

  const curve = stats.curve.map(row => ({ ...row, label: row.mana_value === 7 ? '7+' : String(row.mana_value) }));
  const usedCurveKeys = CURVE_KEYS.filter(k => curve.some(row => row[k] > 0));
  const pipKeys: (ManaKey | 'generic')[] = ['W', 'U', 'B', 'R', 'G', 'C', ...(withGeneric ? ['generic' as const] : [])];
  const pipData = pipKeys.map(key => ({ key, value: stats.pips[key as keyof DeckStats['pips']] || 0 }));
  const prodKeys: ManaKey[] = ['W', 'U', 'B', 'R', 'G', 'C'];
  const prodData = prodKeys
    .map(key => ({ key, value: stats.production[key as keyof DeckStats['production']] || 0 }))
    .filter(d => allColors || d.value > 0 || d.key === 'C');
  const types = TYPE_ORDER.filter(t => stats.types[t] > 0);
  const maxType = Math.max(1, ...types.map(t => stats.types[t]));

  return (
    <div className="flex flex-col gap-3 md:grid md:grid-cols-2">
      <div className="md:col-span-2">
        <Panel title="Mana value">
          <div className="flex justify-around mb-2">
            <Big value={stats.average_mana_value.toFixed(2)} label="Average" />
            <Big value={stats.total_mana_value} label="Total" />
            <Big value={stats.nonland_count} label="Nonland" />
          </div>
          <div className="h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={curve} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                <XAxis dataKey="label" tick={{ fill: '#909296', fontSize: 12 }} axisLine={{ stroke: '#2C2E33' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#666', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                {usedCurveKeys.map((k, i) => (
                  <Bar key={k} dataKey={k} name={MANA[k].name} stackId="mv" fill={MANA[k].fill}
                    radius={i === usedCurveKeys.length - 1 ? [3, 3, 0, 0] : 0} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
      <Panel title="Mana costs" aside={<Toggle label="Generic" on={withGeneric} onChange={setWithGeneric} />}>
        <ManaPie data={pipData} />
      </Panel>
      <Panel title="Mana production" aside={<Toggle label="All colors" on={allColors} onChange={setAllColors} />}>
        <ManaPie data={prodData} />
      </Panel>
      <div className="md:col-span-2">
        <Panel title="Card types">
          <ul className="list-none m-0 p-0 flex flex-col gap-1.5">
            {types.map(t => (
              <li key={t} className="flex items-center gap-2 text-[13px]">
                <span className="text-[#C1C2C5] w-[100px] flex-shrink-0">{TYPE_TITLES[t]}</span>
                <span className="flex-1 h-2 rounded-full bg-[#1a1b1e] overflow-hidden">
                  <span className="block h-full rounded-full bg-[#667eea]" style={{ width: `${(stats.types[t] / maxType) * 100}%` }} />
                </span>
                <span className="text-white font-semibold w-7 text-right tabular-nums">{stats.types[t]}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function BracketBadge({ number, label }: { number: number; label: string }) {
  return (
    <div className="flex-1 flex flex-col items-center rounded-[10px] border border-[#2C2E33] bg-[#25262B] py-3 px-2">
      <span className="text-[11px] uppercase tracking-[0.5px] text-[#909296] font-semibold">{label}</span>
      <span className="text-white text-3xl font-bold leading-tight">{number}</span>
      <span className="text-[13px] text-[#C1C2C5]">{BRACKET_NAMES[number] || ''}</span>
    </div>
  );
}

export function DeckBracketTab({ deckId }: { deckId: string }) {
  const [bracket, setBracket] = useState<DeckBracket | null | undefined>(undefined);
  const [open, setOpen] = useState<BracketCardKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    decklistApi.bracket(deckId).then(b => { if (!cancelled) setBracket(b); }).catch(() => { if (!cancelled) setBracket(null); });
    return () => { cancelled = true; };
  }, [deckId]);

  if (bracket === undefined) return <div className="text-[#909296] text-sm py-8 text-center">Loading…</div>;
  if (bracket === null) return <div className="text-[#909296] text-sm py-8 text-center">No bracket</div>;

  const sourceName = SOURCE_NAMES[bracket.source] || bracket.source;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <BracketBadge number={bracket.bracket} label="PodPal" />
        {bracket.source_bracket != null && <BracketBadge number={bracket.source_bracket} label={sourceName} />}
        {bracket.source_auto_bracket != null && bracket.source_auto_bracket !== bracket.source_bracket && (
          <BracketBadge number={bracket.source_auto_bracket} label={`${sourceName} auto`} />
        )}
      </div>
      <div className="flex flex-col gap-2">
        {BRACKET_ROWS.map(({ key, title }) => {
          const count = bracket.counts[key];
          const names = key === 'combos'
            ? bracket.combos.map(c => c.cards.join(' + '))
            : (bracket[key] as string[]);
          const counted = bracket.reasons.includes(key);
          const canOpen = names.length > 0;
          const isOpen = open === key && canOpen;
          return (
            <div key={key} className="border border-[#2C2E33] rounded-[8px] bg-[#25262B]">
              <button
                type="button"
                disabled={!canOpen}
                onClick={() => setOpen(isOpen ? null : key)}
                className="w-full flex items-center justify-between gap-3 py-2.5 px-3 bg-transparent border-none text-left cursor-pointer disabled:cursor-default"
              >
                <span className={`text-sm font-semibold ${counted ? 'text-white' : 'text-[#909296]'}`}>{title}</span>
                <span className={`text-sm font-bold tabular-nums ${counted ? 'text-[#f59e0b]' : 'text-[#666]'}`}>{count}</span>
              </button>
              {isOpen && (
                <ul className="list-none m-0 px-3 pb-3 flex flex-col gap-0.5">
                  {names.map(n => <li key={n} className="text-[13px] text-[#C1C2C5] leading-6">{n}</li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
