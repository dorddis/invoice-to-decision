import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { openPdf } from '../core/read';
import type { Progress } from '../core/run';
import { withAnswers, type Answer } from '../core/rules';
import { fileOf, type RunRecord } from '../core/store';
import type { FieldKey } from '../core/types';
import { DecisionPanel } from './Decision';
import { Fields } from './Fields';
import { PageView } from './PageView';
import { DoneStages, LiveStages } from './Stages';
import { clock, duration, workTime } from './words';

interface LiveProps {
  fileName: string;
  progress: Progress;
  /** Set while the run waits for the viewer in step mode. */
  waiting: { next: () => void; finish: () => void } | null;
}

export function LiveRun({ fileName, progress, waiting }: LiveProps) {
  return (
    <main className="run">
      <div className="paper">{progress.pdf && <PageView pdf={progress.pdf} angles={progress.angles} invoice={progress.invoice} marked={[]} />}</div>
      <div className="side">
        <header className="live-head">
          <h1>Checking {fileName}</h1>
          {waiting && (
            <div className="buttons">
              <button type="button" autoFocus onClick={waiting.next}>
                Next stage
              </button>
              <button type="button" className="quiet" onClick={waiting.finish}>
                Run the rest
              </button>
            </div>
          )}
        </header>
        <LiveStages finished={progress.finished} current={progress.current} detail={progress.detail} />
      </div>
    </main>
  );
}

interface DoneProps {
  run: RunRecord;
  onAnswer: (answer: Answer) => Promise<void>;
}

export function DoneRun({ run, onAnswer }: DoneProps) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const invoice = useMemo(() => run.invoice && withAnswers(run.invoice, run.answers), [run]);
  const deciding = run.decision?.checks.find((c) => c.reason === run.decision!.reason);
  const [picked, setPicked] = useState<FieldKey[] | null>(null);
  const marked = picked ?? (deciding?.reason ? deciding.fields : []);

  function show(keys: FieldKey[]) {
    flushSync(() => setPicked(keys));
    document.querySelector('.mark[data-marked=true]')?.scrollIntoView({ block: 'nearest' });
  }

  useEffect(() => {
    let current = true;
    void fileOf(run.id)
      .then((bytes) => (bytes ? openPdf(bytes) : null))
      .then((opened) => current && setPdf(opened))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [run.id]);

  return (
    <main className="run">
      <div className="paper">
        {pdf ? <PageView pdf={pdf} angles={run.angles} invoice={invoice} marked={marked} onPick={(k) => show([k])} /> : <p className="hint">{run.refusal ? 'There is no page to show.' : 'Opening the page.'}</p>}
      </div>
      <div className="side">
        <DecisionPanel run={run} invoice={invoice} onAnswer={onAnswer} />
        {run.answers.length > 0 && (
          <section className="block">
            <h2>What people answered</h2>
            <ul className="answers">
              {run.answers.map((a, i) => (
                <li key={i}>
                  <b>{a.by}</b>: {a.note}
                  {a.poId && ` (${a.poId})`}
                </li>
              ))}
            </ul>
          </section>
        )}
        <DoneStages stages={run.stages} decision={run.decision} onShow={show} />
        {invoice && <Fields invoice={invoice} marked={marked} onPick={(k) => show([k])} />}
        <p className="hint foot">
          Run {run.id}, {run.fileName}, {clock(run.startedAt)}. Worked for {duration(workTime(run))}.{' '}
          <button type="button" className="link" onClick={() => download(run)}>
            Download the record
          </button>
        </p>
      </div>
    </main>
  );
}

function download(run: RunRecord) {
  save(`run-${run.id}.json`, 'application/json', JSON.stringify(run, null, 2));
}

export function save(name: string, type: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
