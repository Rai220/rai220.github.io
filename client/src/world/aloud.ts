/** A promise that fails inside a worker tells nobody outside. Thrown again from a timer, it reaches `onerror` on the page. */
export const aloud = (why: unknown) => {
  setTimeout(() => {
    throw why;
  });
};
