import { clsx } from 'clsx';
import { TEAM_MAX, useTeam } from '../hooks/useTeam';

/**
 * Lives on the SSR detail page. The server snapshot is "empty team", so the
 * server HTML and the hydration render both say "Add"; React then re-renders
 * with the real team from localStorage. No hydration mismatch.
 */
export function TeamButton({ id, name }: { id: number; name: string }) {
  const team = useTeam();
  const inTeam = team.ids.includes(id);
  const full = !inTeam && team.isFull;

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => (inTeam ? team.remove(id) : team.add(id))}
        disabled={full}
        aria-describedby={full ? 'team-full-hint' : undefined}
        // enabled: so the full-team (disabled) state keeps btn-pill's cursor-not-allowed.
        className={clsx('btn-pill self-start enabled:cursor-pointer', !inTeam && !full && 'bg-accent')}
      >
        <span aria-hidden="true">{inTeam ? '−' : '+'}</span>
        {inTeam ? `Remove ${name} from team` : `Add ${name} to team`}
      </button>
      {full && (
        <p id="team-full-hint" className="text-sm text-ink-muted">
          Your team already has {TEAM_MAX} Pokémon. Remove one on the Team page first.
        </p>
      )}
    </div>
  );
}
