globalThis.answer = (x) => x + 2;
globalThis.fail = () => {
  throw new Error('bridge exception');
};
