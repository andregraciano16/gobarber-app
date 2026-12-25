import { useSyncExternalStore } from 'react';

// Fora do componente: um envio sobrevive à tela, e a tela reaberta precisa
// saber dele. Os ids são únicos, então não há conflito entre contas, e um
// cancelamento não se desfaz.
interface Cancellations {
  sending: ReadonlySet<string>;
  canceled: ReadonlySet<string>;
}

const empty = (): Cancellations => ({
  sending: new Set(),
  canceled: new Set(),
});

let state = empty();
const listeners = new Set<() => void>();

function publish(next: Cancellations) {
  state = next;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export const useCancellations = () =>
  useSyncExternalStore(subscribe, () => state);

/** `false` se o item já está em envio ou cancelado. */
export function startCancellation(id: string): boolean {
  if (state.sending.has(id) || state.canceled.has(id)) {
    return false;
  }

  publish({ ...state, sending: new Set(state.sending).add(id) });

  return true;
}

export function finishCancellation(id: string, canceled: boolean) {
  const sending = new Set(state.sending);
  sending.delete(id);

  publish({
    sending,
    canceled: canceled ? new Set(state.canceled).add(id) : state.canceled,
  });
}

/** Na exclusão da conta e nos testes. */
export function resetCancellations() {
  publish(empty());
}
