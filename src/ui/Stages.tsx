import { STAGE_TITLES, RULE_TITLES } from '../core/run';
import type { Check, Decision } from '../core/rules';
import type { StageRecord } from '../core/store';
import type { FieldKey } from '../core/types';
import { duration } from './words';

interface LiveProps {
  finished: StageRecord[];
  current: string | null;
  detail: string;
}

/** The run as it happens. */
export function LiveStages({ finished, current, detail }: LiveProps) {
  return (
    <ol className="stages" aria-live="polite">
      {STAGE_TITLES.map((title) => {
        const record = finished.find((s) => s.title === title);
        const state = record?.state ?? (title === current ? 'working' : 'waiting');
        return (
          <li key={title} data-state={state}>
            <h3>{title}</h3>
            {record && <time>{duration(record.ms)}</time>}
            {record && <p>{record.says}</p>}
            {title === current && <p>{detail || 'Working'}</p>}
          </li>
        );
      })}
    </ol>
  );
}

const STATUS = { pass: 'Passed', note: 'Note', stop: 'Stopped', notRun: 'Not run' } as const;

interface DoneProps {
  stages: StageRecord[];
  decision: Decision | null;
  onShow: (keys: FieldKey[]) => void;
}

/** The finished run: every rule that ran, what it compared and what it found. */
export function DoneStages({ stages, decision, onShow }: DoneProps) {
  const checksOf = (title: string) => decision?.checks.filter((c) => RULE_TITLES[c.stage] === title) ?? [];
  return (
    <section className="block">
      <h2>How it got there</h2>
      <ol className="stages">
        {stages.map((stage) => {
          const checks = checksOf(stage.title);
          const stopped = checks.length ? checks.some((c) => c.status === 'stop') : stage.state === 'stop' && stage.title !== 'Decide and record';
          return (
            <li key={stage.title} data-state={stopped ? 'stop' : 'done'}>
              <h3>{stage.title}</h3>
              <time>{duration(stage.ms)}</time>
              {checks.length === 0 && <p>{stage.title === 'Decide and record' ? 'Checked the PO balance and duplicates once more while saving.' : stage.says}</p>}
              {checks.map((check) => (
                <CheckRow key={check.rule} check={check} onShow={onShow} />
              ))}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CheckRow({ check, onShow }: { check: Check; onShow: DoneProps['onShow'] }) {
  return (
    <div className="check" data-status={check.status}>
      <p>
        <b>{STATUS[check.status]}</b> {check.status === 'stop' ? check.says : `${check.rule}. ${check.says}`}
      </p>
      {check.compared.length > 0 && (
        <details open={check.status === 'stop'}>
          <summary>What was compared</summary>
          <dl>
            {check.compared.map((c, i) => (
              <div key={i}>
                <dt>{c.label}</dt>
                <dd>{c.value}</dd>
              </div>
            ))}
          </dl>
          {check.fields.length > 0 && (
            <button type="button" className="link" onClick={() => onShow(check.fields)}>
              Show on the page
            </button>
          )}
        </details>
      )}
    </div>
  );
}
