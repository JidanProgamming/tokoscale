import { Calendar } from 'lucide-react';
import { addDaysISO, getTodayJakartaISO } from '../../shared/finance';
import type { DateRangePreset } from '../../shared/types';

export function resolvePresetRange(preset: DateRangePreset): { startDate: string; endDate: string } {
  const today = getTodayJakartaISO();
  const [y, m] = today.split('-').map(Number);

  switch (preset) {
    case 'today':
      return { startDate: today, endDate: today };
    case 'yesterday': {
      const yest = addDaysISO(today, -1);
      return { startDate: yest, endDate: yest };
    }
    case '7d':
      return { startDate: addDaysISO(today, -6), endDate: today };
    case '30d':
      return { startDate: addDaysISO(today, -29), endDate: today };
    case 'this_month': {
      const start = `${y}-${String(m).padStart(2, '0')}-01`;
      return { startDate: start, endDate: today };
    }
    case 'last_month': {
      const prevM = m === 1 ? 12 : m - 1;
      const prevY = m === 1 ? y - 1 : y;
      const lastDay = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
      return {
        startDate: `${prevY}-${String(prevM).padStart(2, '0')}-01`,
        endDate: `${prevY}-${String(prevM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      };
    }
    case 'this_year':
      return { startDate: `${y}-01-01`, endDate: today };
    default:
      return { startDate: addDaysISO(today, -29), endDate: today };
  }
}

interface DateRangeControlProps {
  preset: DateRangePreset;
  startDate: string;
  endDate: string;
  onChange: (preset: DateRangePreset, startDate: string, endDate: string) => void;
}

const PRESET_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: 'today', label: 'Hari ini' },
  { value: 'yesterday', label: 'Kemarin' },
  { value: '7d', label: '7 hari terakhir' },
  { value: '30d', label: '30 hari terakhir' },
  { value: 'this_month', label: 'Bulan ini' },
  { value: 'last_month', label: 'Bulan lalu' },
  { value: 'this_year', label: 'Tahun ini' },
  { value: 'custom', label: 'Tanggal kustom' },
];

export function DateRangeControl({ preset, startDate, endDate, onChange }: DateRangeControlProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative flex items-center">
        <Calendar className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
        <select
          aria-label="Pilih rentang waktu"
          value={preset}
          onChange={(e) => {
            const nextPreset = e.target.value as DateRangePreset;
            if (nextPreset === 'custom') {
              onChange('custom', startDate, endDate);
            } else {
              const r = resolvePresetRange(nextPreset);
              onChange(nextPreset, r.startDate, r.endDate);
            }
          }}
          className="pl-9 pr-8 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-lg text-[#111827] hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534] whitespace-nowrap"
        >
          {PRESET_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {preset === 'custom' && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => onChange('custom', e.target.value, endDate)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-[#111827]"
          />
          <span className="text-xs text-slate-400">–</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onChange('custom', startDate, e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-[#111827]"
          />
        </div>
      )}
    </div>
  );
}
