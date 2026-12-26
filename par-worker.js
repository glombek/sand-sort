/* Runs the slower searches off the main thread. */
importScripts('solver.js');
self.onmessage = e => {
  const { id, type, jars, cap, log, rules } = e.data;
  if (type === 'closest') self.postMessage({ id, type, result: closestPar(jars, cap, log, rules) });
  else self.postMessage(Object.assign({ id, type: 'par' }, computePar(jars, cap, rules)));
};
