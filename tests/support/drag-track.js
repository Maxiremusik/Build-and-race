// A small, editable timing course for transport and hosting tests.
export function dragTrack() {
  return {
    schema: 1,
    name: 'Abnahmestrecke',
    theme: 'coast',
    tiles: Array.from({ length: 10 }, (_, z) => ({
      id: 'strip-' + z,
      type:
        z === 0
          ? 'start'
          : z === 5
            ? 'checkpoint'
            : z === 9
              ? 'finish'
              : 'straight',
      x: 0,
      z,
      h: 0,
      rot: 0,
      ...(z === 5 ? { order: 1 } : {}),
    })),
  };
}
