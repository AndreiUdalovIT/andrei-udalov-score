'use client';

import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  chartTeamLimit,
  formatChartSeason,
  leagueChartsHref,
  standingsHistorySources,
  type ChartSelection,
  type ChartTeam,
} from './league-chart-selection';

function ChartSelect({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="min-h-11 max-w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        showScrollButtons={false}
        className="max-h-[min(15rem,var(--radix-select-content-available-height))]"
      >
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LeagueChartControls({
  slug,
  seasons,
  teams,
  selection,
}: {
  slug: string;
  seasons: readonly number[];
  teams: readonly ChartTeam[];
  selection: ChartSelection;
}) {
  const router = useRouter();
  const selectedTeams = selection.teamIds.flatMap((id) => {
    const team = teams.find((team) => team.id === id);
    return team ? [team] : [];
  });
  const unselectedTeams = teams.filter(({ id }) => !selection.teamIds.includes(id));

  function update(changes: Partial<ChartSelection>) {
    router.push(leagueChartsHref(slug, { ...selection, ...changes }), {
      scroll: false,
    });
  }

  return (
    <div role="group" aria-label="Настройки графиков" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ChartSelect
          label="Сезон"
          value={String(selection.season)}
          options={seasons.map((year) => ({
            value: String(year),
            label: formatChartSeason(year),
          }))}
          onChange={(season) => update({ season: Number(season) })}
        />
        <ChartSelect
          label="Источник истории"
          value={selection.source}
          options={standingsHistorySources}
          onChange={(value) => {
            const source = standingsHistorySources.find(
              (option) => option.value === value,
            );
            if (source) update({ source: source.value });
          }}
        />
        {selectedTeams.length < chartTeamLimit && unselectedTeams.length > 0 && (
          <ChartSelect
            label="Добавить команду"
            placeholder="Добавить команду"
            value=""
            options={unselectedTeams.map(({ id, name }) => ({
              value: String(id),
              label: name,
            }))}
            onChange={(value) =>
              update({ teamIds: [...selection.teamIds, Number(value)] })
            }
          />
        )}
      </div>
      {selectedTeams.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {selectedTeams.map(({ id, name }) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              className="min-h-9"
              aria-label={`Убрать команду ${name}`}
              onClick={() =>
                update({
                  teamIds: selection.teamIds.filter((teamId) => teamId !== id),
                })
              }
            >
              {name}
              <X aria-hidden="true" />
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            className="min-h-9"
            onClick={() => update({ teamIds: [] })}
          >
            Сбросить команды
          </Button>
        </div>
      )}
    </div>
  );
}
