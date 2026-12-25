import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { EMBEDDING_DIMENSIONS } from "@tuttemuj/schema";
import { Schema } from "effect";

// A stand-in for Voyage's embeddings API on localhost, so the tests never call (or pay for) the real
// one. It answers with a fixed vector per text and remembers every request it got.

const Request = Schema.Struct({
  input: Schema.Array(Schema.String),
  model: Schema.String,
  input_type: Schema.String,
  output_dimension: Schema.Number,
});
export type VoyageRequest = typeof Request.Type & { authorization: string | undefined };

export async function fakeVoyage() {
  const requests: VoyageRequest[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Schema.decodeUnknownSync(Request)(JSON.parse(Buffer.concat(chunks).toString()));
    requests.push({ ...body, authorization: req.headers.authorization });
    // Any unit vector will do: the tests check what is stored and sent, not search quality.
    const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === 0 ? 1 : 0));
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        data: body.input.map((_, index) => ({ index, embedding: vector })),
        usage: { total_tokens: body.input.length * 10 },
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/v1`,
    requests,
    /** Every text sent so far, in order. */
    texts: () => requests.flatMap((r) => r.input),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
