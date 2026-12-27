/**
 * Work for spare moments. Things far down the page are made here, in small bites, while the reader
 * looks around above. Jobs take turns only while one of them is waiting for something; `yield true` says so.
 */
export type Job = Generator<boolean | void, void>;
let jobs: Job[] = [],
  awake = false,
  busy = false;

const later = (f: (left?: IdleDeadline) => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(f, { timeout: 160 }) : setTimeout(f, 50);
/** One bite of the first job; true when it is waiting. A job that fails is over, and the others go on without it. */
function bite() {
  const job = jobs[0];
  try {
    const { done, value } = job.next();
    if (done || value) jobs.shift();
    if (!done && value) jobs.push(job);
    return !!value;
  } catch (why) {
    jobs.shift();
    console.warn(why);
    return false;
  }
}
function moment(left?: IdleDeadline) {
  if (!awake) {
    busy = false;
    return;
  }
  // At a low frame rate the idle callback can *always* time out. Give it a
  // small budget of its own so even the last scenes are built before arrival.
  const until = performance.now() + 4;
  // A shader waiting for the GPU should not block the next one from starting.
  // Poll each blocked job at most once per slice.
  let waiting = 0;
  while (jobs.length) {
    waiting = bite() ? waiting + 1 : 0;
    if (waiting >= jobs.length || performance.now() >= until || (left && !left.didTimeout && left.timeRemaining() < 5)) break;
  }
  busy = false;
  stir();
}
const stir = () => {
  if (!awake || busy || !jobs.length) return;
  busy = true;
  later(moment);
};

export const run = (job: Job) => {
  while (!job.next().done);
};
/** Hands in a job. Whoever cannot wait calls what comes back, and it is finished at once. */
export function spare(job: Job) {
  jobs.push(job);
  stir();
  return () => run(job);
}
/** How many jobs are left. */
export const waiting = () => jobs.length;
/** Until the first picture is there, no moment is spare. */
export function wake() {
  awake = true;
  stir();
}
export function pause() {
  awake = false;
}
/** Nobody needs any of it any more. */
export const drop = () => {
  pause();
  jobs = [];
};
/** For inspection: waits until everything is made. */
export async function settle() {
  while (jobs.length) if (bite()) await new Promise((next) => setTimeout(next, 5));
}
