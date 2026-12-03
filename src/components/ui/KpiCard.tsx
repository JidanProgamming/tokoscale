import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { formatIDR } from '../../shared/finance';

interface KpiCardProps {
  title: string;
  value: number;
  changePct?: number | null;
  comparisonLabel?: string;
  subtitle?: string;
  tone?: 'default' | 'positive' | 'negative' | 'warning';
  invertTrendColor?: boolean;
  onClick?: () => void;
}

export function KpiCard({
  title,
  value,
  changePct,
  comparisonLabel = 'vs periode sebelumnya',
  subtitle,
  tone = 'default',
  invertTrendColor = false,
  onClick,
}: KpiCardProps) {
  const hasChange = changePct !== undefined && changePct !== null;
  const isUp = (changePct ?? 0) > 0;
  const isDown = (changePct ?? 0) < 0;

  let trendColor = 'text-[#64748B]';
  if (hasChange && changePct !== 0) {
    if (invertTrendColor) {
      trendColor = isUp ? 'text-[#DC2626]' : 'text-[#16A34A]';
    } else {
      trendColor = isUp ? 'text-[#16A34A]' : 'text-[#DC2626]';
    }
  }

  let valueColor = 'text-[#111827]';
  if (tone === 'positive') valueColor = 'text-[#166534]';
  else if (tone === 'negative') valueColor = 'text-[#DC2626]';
  else if (tone === 'warning') valueColor = 'text-[#D97706]';

  const Container = onClick ? 'button' : 'div';

  return (
    <Container
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`text-left w-full bg-white border border-slate-200 rounded-xl p-5 transition-colors ${
        onClick ? 'hover:border-[#166534]/40 cursor-pointer' : ''
      }`}
    >
      <p className="text-xs font-medium text-[#64748B]">{title}</p>
      <p className={`mt-2 text-2xl font-bold tracking-tight font-mono-num ${valueColor}`}>
        {formatIDR(value)}
      </p>
      <div className="mt-2.5 flex items-center gap-1.5 text-xs">
        {hasChange ? (
          <>
            <span className={`inline-flex items-center gap-0.5 font-semibold font-mono-num ${trendColor}`}>
              {isUp && <ArrowUpRight className="w-3.5 h-3.5" />}
              {isDown && <ArrowDownRight className="w-3.5 h-3.5" />}
              {!isUp && !isDown && <Minus className="w-3.5 h-3.5" />}
              {isUp ? '+' : ''}
              {changePct}%
            </span>
            <span className="text-[#94A3B8] truncate">{comparisonLabel}</span>
          </>
        ) : (
          <span className="text-[#64748B] truncate">{subtitle || 'Data periode terpilih'}</span>
        )}
      </div>
    </Container>
  );
}
