import { PIPELINE, STATUS_LABEL, STATUS_HELP } from '@/lib/pipeline';
import type { OrderStatus } from '@/lib/types';

export function PipelineTracker({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') return <p className="rounded-ctl bg-plate px-3 py-2 text-sm">This order was cancelled.</p>;
  const at = PIPELINE.indexOf(status);
  return (
    <ol className="grid grid-cols-6 gap-1" aria-label={`Order stage: ${STATUS_LABEL[status]}`}>
      {PIPELINE.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined}>
          <div className={`h-1.5 rounded-full ${i < at ? 'bg-ink' : i === at ? 'bg-magenta' : 'bg-plate-dark'}`} />
          <p className={`mt-1.5 text-[11px] sm:text-xs ${i === at ? 'font-medium text-ink' : 'text-ink-faint'}`}>{STATUS_LABEL[s]}</p>
        </li>
      ))}
      <li className="sr-only">{STATUS_HELP[status]}</li>
    </ol>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  const tone: Record<OrderStatus, string> = {
    quote: 'bg-plate text-ink-soft', order: 'bg-cyan-tint text-ink', artwork: 'bg-yellow-tint text-ink', proof: 'bg-magenta-tint text-magenta-dark',
    production: 'bg-ink text-white', completed: 'bg-ok/10 text-ok', cancelled: 'bg-plate text-ink-faint line-through',
  };
  return <span className={`inline-block rounded-ctl px-2 py-0.5 text-xs font-medium ${tone[status]}`}>{STATUS_LABEL[status]}</span>;
}
