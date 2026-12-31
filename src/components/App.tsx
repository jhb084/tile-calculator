import { useEffect, useMemo, useState } from 'react';
import { load, save } from '../lib/browser';
import { parseCoef, toState } from '../lib/form';
import type { AppState } from '../lib/form';
import { B2B } from './B2B';
import { B2C } from './B2C';
import { Segment } from './fields';
import css from './App.module.css';

export function App() {
  const [state, setState] = useState<AppState>(() => toState(load()));
  useEffect(() => save(state), [state]);
  const coef = useMemo(() => parseCoef(state.coef), [state.coef]);
  const shared = {
    coefForm: state.coef,
    onCoef: (next: AppState['coef']) => setState((s) => ({ ...s, coef: next })),
    coef: coef.value,
    coefErrors: coef.errors,
  };
  return (
    <div className={css.app}>
      <header className={css.header}>
        <h1>타일 견적·로스율 계산기</h1>
        <Segment label="모드" value={state.mode} options={[['b2c', 'B2C 간편'], ['b2b', 'B2B 견적']]}
          onChange={(mode) => setState((s) => ({ ...s, mode }))} />
      </header>
      <main>
        {state.mode === 'b2c'
          ? <B2C {...shared} form={state.b2c} onChange={(b2c) => setState((s) => ({ ...s, b2c }))} />
          : <B2B {...shared} form={state.b2b} onChange={(b2b) => setState((s) => ({ ...s, b2b }))} />}
      </main>
    </div>
  );
}
