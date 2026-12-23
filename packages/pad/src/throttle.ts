/** Leading call, then at most one call per `ms` carrying the latest args. */
export function throttle<T extends Array<unknown>>(
  fn: (...a: T) => void,
  ms: number,
): ((...a: T) => void) & { cancel: () => void } {
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: T | undefined;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const throttled = (...args: T) => {
    const wait = last + ms - Date.now();
    if (wait <= 0) {
      cancel(); // an overdue call would bring back older args
      last = Date.now();
      fn(...args);
      return;
    }
    pending = args;
    timer ??= setTimeout(() => {
      timer = undefined;
      last = Date.now();
      fn(...pending!);
    }, wait);
  };
  return Object.assign(throttled, { cancel });
}
