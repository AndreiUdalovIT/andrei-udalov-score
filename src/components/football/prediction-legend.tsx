import { Check, X } from 'lucide-react';

export function PredictionLegend() {
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption
        text-muted-foreground"
    >
      <span>Прогноз модели, %</span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-chart-home" />
        П1 — победа хозяев
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-chart-draw" />Х —
        ничья
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-chart-away" />
        П2 — победа гостей
      </span>
      <span className="flex items-center gap-1.5">
        <Check aria-hidden="true" className="size-3 text-win" strokeWidth={2.5} />
        <X aria-hidden="true" className="size-3 text-loss" strokeWidth={2.5} />
        Итог прогноза
      </span>
    </div>
  );
}
