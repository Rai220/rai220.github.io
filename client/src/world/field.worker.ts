import { aloud } from "./aloud";
import { build } from "./field";
import { scree } from "./scree";

// Heavy preparation away from the main thread: unpacks and refines the terrain, or breaks stones for its material.
async function work(what: string) {
  const post = (self as unknown as Worker).postMessage.bind(self);
  if (what === "stone") {
    const tile = scree();
    return post(tile, [tile.buffer]);
  }
  const response = await fetch(what);
  if (!response.ok) throw Error("Terrain " + response.status);
  const field = build(new Uint8Array(await response.arrayBuffer()));
  post(field, [field.height.buffer, field.relief.buffer, field.normal.buffer]);
}
self.onmessage = ({ data }: MessageEvent<string>) => {
  work(data).catch(aloud);
};
