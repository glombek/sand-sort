/* Computes a round's par off the main thread. */
importScripts('solver.js');
self.onmessage = e => {
  const { id, jars, cap } = e.data;
  self.postMessage(Object.assign({ id }, computePar(jars, cap)));
};
