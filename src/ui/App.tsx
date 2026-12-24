import { useCallback, useEffect, useRef, useState } from 'react';
import { warmUp } from '../core/read';
import { processInvoice, type Progress } from '../core/run';
import type { Answer } from '../core/rules';
import { allRuns, resetWorkspace, saveAnswer, type RunRecord } from '../core/store';
import { Dashboard } from './Dashboard';
import { Records } from './Records';
import { Rules } from './Rules';
import { DoneRun, LiveRun } from './RunPage';
import type { Sample } from './samples';
import { Start } from './Start';

const NAV = [
  ['#/', 'Check'],
  ['#/dashboard', 'Dashboard'],
  ['#/records', 'Records'],
  ['#/rules', 'How it decides'],
] as const;

function useRoute() {
  const [route, setRoute] = useState(window.location.hash || '#/');
  useEffect(() => {
    const update = () => {
      setRoute(window.location.hash || '#/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

interface Live {
  fileName: string;
  progress: Progress;
}

export function App() {
  const route = useRoute();
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [waiting, setWaiting] = useState<{ next: () => void; finish: () => void } | null>(null);
  const [stepMode, setStepMode] = useState(true);
  const [problem, setProblem] = useState('');
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const refresh = useCallback(() => allRuns().then(setRuns), []);
  useEffect(() => {
    void refresh();
    warmUp();
    // Another tab may have added runs.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  async function start(name: string, load: () => Promise<ArrayBuffer>) {
    if (busy.current) return;
    busy.current = true;
    setProblem('');
    window.location.hash = '#/live';
    let pause = stepMode;
    try {
      const bytes = new Uint8Array(await load());
      const record = await processInvoice(
        { name, bytes },
        {
          onProgress: (progress) => setLive({ fileName: name, progress }),
          afterStage: async () => {
            if (!pause) return;
            await new Promise<void>((resolve) =>
              setWaiting({
                next: resolve,
                finish: () => {
                  pause = false;
                  resolve();
                },
              }),
            );
            setWaiting(null);
          },
        },
      );
      await refresh();
      if (window.location.hash === '#/live') window.location.hash = `#/run/${record.id}`;
    } catch (error) {
      console.error(error);
      setProblem(`${name} could not be opened or saved. Nothing was decided. Please try again.`);
      window.location.hash = '#/';
    } finally {
      busy.current = false;
      setLive(null);
    }
  }

  const runSample = (sample: Sample) => start(sample.file, async () => (await fetch(`${import.meta.env.BASE_URL}samples/${sample.file}`)).arrayBuffer());

  async function answer(runId: number, value: Answer) {
    await saveAnswer(runId, value);
    await refresh();
    window.scrollTo(0, 0);
  }

  async function reset() {
    await resetWorkspace();
    await refresh();
    window.location.hash = '#/';
  }

  if (!runs) return null;
  const runId = /^#\/run\/(\d+)$/.exec(route)?.[1];
  const run = runs.find((r) => r.id === Number(runId));

  return (
    <>
      <header className="top">
        <a href="#/" className="brand">
          Invoice Check
        </a>
        <nav aria-label="Main">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} aria-current={route === href ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <button type="button" className="quiet" disabled={live !== null || runs.length === 0} onClick={() => dialog.current?.showModal()}>
          Reset
        </button>
      </header>
      {live && route !== '#/live' && (
        <p className="banner">
          A run is in progress. <a href="#/live">Go back to it</a>
        </p>
      )}
      {problem && (
        <p className="banner" role="alert">
          {problem}
        </p>
      )}
      {route === '#/live' && live ? (
        <LiveRun fileName={live.fileName} progress={live.progress} waiting={waiting} />
      ) : run ? (
        <DoneRun key={run.id} run={run} onAnswer={(value) => answer(run.id, value)} />
      ) : route === '#/dashboard' ? (
        <Dashboard runs={runs} />
      ) : route === '#/records' ? (
        <Records runs={runs} />
      ) : route === '#/rules' ? (
        <Rules />
      ) : (
        <Start runs={runs} stepMode={stepMode} onStepMode={setStepMode} onFile={(file) => void start(file.name, () => file.arrayBuffer())} onSample={(s) => void runSample(s)} />
      )}
      <dialog ref={dialog} aria-labelledby="reset-title">
        <form method="dialog">
          <h2 id="reset-title">Start over?</h2>
          <p>This removes every run from this browser and puts every PO back to its starting balance.</p>
          <div className="buttons">
            <button type="submit" className="quiet">
              Keep them
            </button>
            <button type="submit" onClick={() => void reset()}>
              Remove all runs
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
