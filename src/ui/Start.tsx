import { useState } from 'react';
import type { RunRecord } from '../core/store';
import { CLEAN, HARD, MORE, type Sample } from './samples';
import { outcomeOf } from './words';

interface Props {
  runs: RunRecord[];
  stepMode: boolean;
  onStepMode: (on: boolean) => void;
  onFile: (file: File) => void;
  onSample: (sample: Sample) => void;
}

export function Start({ runs, stepMode, onStepMode, onFile, onSample }: Props) {
  const [over, setOver] = useState(false);
  return (
    <main className="start">
      <section className="intake">
        <h1>Check a vendor invoice</h1>
        <p>
          Give it a PDF. It reads the page, finds the purchase order, looks for duplicates and changed bank details, and tells you whether to pay, with the reason.
        </p>
        <label
          className="drop"
          data-over={over}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file) onFile(file);
          }}
        >
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
              e.target.value = '';
            }}
          />
          <span className="button">Choose a PDF</span>
          <span>or drop it here</span>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={stepMode} onChange={(e) => onStepMode(e.target.checked)} />
          Pause after each stage, so you can follow it
        </label>
        <p className="hint">A run takes about a second. The first scan takes longer, because the text recognition (about 5 MB) has to download. Your file is read inside this browser and is not uploaded. History stays in this browser too.</p>
      </section>
      <section className="samples">
        <h2>Start with a clean one</h2>
        <SampleList samples={[CLEAN]} runs={runs} onSample={onSample} />
        <h2>Four that need judgement</h2>
        <SampleList samples={HARD} runs={runs} onSample={onSample} />
        <h2>More cases</h2>
        <SampleList samples={MORE} runs={runs} onSample={onSample} />
      </section>
    </main>
  );
}

function SampleList({ samples, runs, onSample }: { samples: Sample[]; runs: RunRecord[]; onSample: Props['onSample'] }) {
  return (
    <ul className="sample-list">
      {samples.map((sample) => {
        const last = runs.findLast((r) => r.fileName === sample.file);
        const result = last && outcomeOf(last);
        return (
          <li key={sample.file}>
            <div>
              <b>{sample.title}</b>
              <p>{sample.what}</p>
              {last && (
                <p className="again">
                  <a href={`#/run/${last.id}`}>
                    Run {last.id}: {result!.label}
                  </a>
                  {result!.tone === 'ok' && '. Run it again and it is caught as a duplicate. Reset to start over.'}
                </p>
              )}
            </div>
            <a href={`${import.meta.env.BASE_URL}samples/${sample.file}`} target="_blank" rel="noreferrer">
              Open PDF
            </a>
            <button type="button" className="quiet" onClick={() => onSample(sample)} aria-label={`Run ${sample.title}`}>
              Run
            </button>
          </li>
        );
      })}
    </ul>
  );
}
