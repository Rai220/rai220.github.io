import { bake } from "./timbre";

// Computes the samples away from the main thread and hands each one over as soon as it is done.
const port = self as unknown as Worker;
self.onmessage = () => {
  bake((name, channels) => port.postMessage([name, channels], channels.map((c) => c.buffer)));
  port.postMessage([""]);
};
