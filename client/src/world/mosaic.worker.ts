import { aloud } from "./aloud";
import { build } from "./mosaic-build";

// Unpacks the tiles and heaps them on the sand away from the main thread.
async function work(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error("Mosaic " + response.status);
  const stock = build(new Uint8Array(await response.arrayBuffer()));
  (self as unknown as Worker).postMessage(
    stock,
    Object.values(stock).filter((v) => ArrayBuffer.isView(v)).map((v) => v.buffer),
  );
}
self.onmessage = ({ data }: MessageEvent<string>) => {
  work(data).catch(aloud);
};
