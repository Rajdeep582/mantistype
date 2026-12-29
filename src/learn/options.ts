export const defaults = {
  view: "Normal",
  confidence: "Off",
  tempo: 0,
  half: false,
  gate: 0,
  burst: 0,
  blind: false,
  lazy: false,
  tape: 40,
  indent: "Manual",
  comments: true,
  script: "System",
  geometry: "Standard",
  emulate: false,
  arcs: true,
  voice: false,
  rest: 0,
  tolerance: 5,
  extra: 0,
  noTimer: false,
  zoom: 100,
  padOnly: false,
  syntax: true,
  flash: 3,
};
export type Options = typeof defaults;
export function fingerName(f: number) {
  return (
    (f < 5 ? "Left " : "Right ") +
    ["little", "ring", "middle", "index", "thumb", "thumb", "index", "middle", "ring", "little"][f]
  );
}
