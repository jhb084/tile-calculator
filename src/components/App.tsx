import { useEffect, useMemo, useState } from 'react';
import { load, save } from '../lib/browser';
import { parseCoef, toState } from '../lib/form';
import type { AppState } from '../lib/form';
import { B2B } from './B2B';
import css from './App.module.css';

export function App() {
  const [state, setState] = useState<AppState>(() => toState(load()));
  useEffect(() => save(state), [state]);
  const coef = useMemo(() => parseCoef(state.coef), [state.coef]);
  return (
    <div className={css.app}>
      <header className={css.header}>
        <h1>타일 견적·로스율 계산기</h1>
      </header>
      <main>
        <B2B
          form={state.b2b}
          onChange={(b2b) => setState((s) => ({ ...s, b2b }))}
          coefForm={state.coef}
          onCoef={(next) => setState((s) => ({ ...s, coef: next }))}
          coef={coef.value}
          coefErrors={coef.errors}
        />
      </main>
    </div>
  );
}
