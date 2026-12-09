import type { RegularizedVenueStrength } from '@/lib/model/regularized-strengths';

const coefficientFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function StrengthBar({
  label,
  value,
  scale,
}: {
  label: string;
  value: number | null;
  scale: number;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">
          {value === null ? '—' : coefficientFormat.format(value)}
        </span>
      </div>
      {value !== null && (
        <div
          aria-hidden="true"
          className="relative h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary/80"
            style={{ width: `${(value / scale) * 100}%` }}
          />
          <div
            className="absolute inset-y-0 w-0.5 bg-foreground/70"
            style={{ left: `${100 / scale}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function StrengthBars({
  home,
  away,
}: {
  home: RegularizedVenueStrength | null;
  away: RegularizedVenueStrength | null;
}) {
  const scale = Math.ceil(
    Math.max(
      2,
      home?.attack ?? 0,
      home?.defence ?? 0,
      away?.attack ?? 0,
      away?.defence ?? 0,
    ),
  );

  return (
    <div className="space-y-3">
      <p className="text-body-sm text-muted-foreground">
        Оценка по доступным матчам основного этапа за два сезона. Отметка 1,00
        показывает средний уровень турнира. Атака выше 1,00 означает больше забитых
        голов, оборона ниже 1,00 — меньше пропущенных.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { label: 'Дома', strength: home },
          { label: 'В гостях', strength: away },
        ].map(({ label, strength }) => (
          <div
            key={label}
            className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4"
          >
            <h4 className="text-body font-semibold">{label}</h4>
            {strength ? (
              <>
                <StrengthBar label="Атака" value={strength.attack} scale={scale} />
                <StrengthBar
                  label="Оборона"
                  value={strength.defence}
                  scale={scale}
                />
                <div
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1
                    text-caption text-muted-foreground"
                >
                  <dl className="flex gap-1">
                    <dt>Матчи в выборке</dt>
                    <dd className="tabular-nums">{strength.matchCount}</dd>
                  </dl>
                  {strength.lowData && <span>Мало данных</span>}
                </div>
              </>
            ) : (
              <p className="text-body-sm text-muted-foreground">
                Недостаточно данных
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
