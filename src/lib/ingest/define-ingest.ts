import { retry } from "@/lib/core/async";

type Metrics = { pages: number; rows: number; batches: number };

type Ingest<Page, Row> = {
  pages: AsyncIterable<Page> | Iterable<Page>;
  rows: (page: Page, metrics: Metrics) => readonly Row[];
  writeBatch: (batch: readonly Row[], page: Page, metrics: Metrics) => Promise<void>;
  checkpoint?: (page: Page, metrics: Metrics) => Promise<void>;
  shouldContinue?: () => boolean;
  maxPages?: number;
  batchSize?: number;
  retryWrites?: Parameters<typeof retry>[1];
};

export async function defineIngest<Page, Row>({
  pages, rows, writeBatch, checkpoint, shouldContinue, maxPages,
  batchSize = 25, retryWrites,
}: Ingest<Page, Row>) {
  if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError("Invalid batch size");
  const metrics = { pages: 0, rows: 0, batches: 0 };
  for await (const page of pages) {
    if (shouldContinue && !shouldContinue()) return { ...metrics, partial: true };
    metrics.pages++;
    const records = rows(page, metrics);
    for (let offset = 0; offset < records.length; offset += batchSize) {
      const batch = records.slice(offset, offset + batchSize);
      const write = () => writeBatch(batch, page, metrics);
      if (retryWrites) await retry(write, retryWrites);
      else await write();
      metrics.rows += batch.length;
      metrics.batches++;
    }
    await checkpoint?.(page, metrics);
    if (maxPages != null && metrics.pages >= maxPages) break;
  }
  return { ...metrics, partial: false };
}
