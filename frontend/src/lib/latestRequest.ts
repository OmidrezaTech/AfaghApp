/** Invalidate stale UI responses when a newer request starts or a view closes. */
export class LatestRequest {
  private version = 0;

  start(): number {
    return ++this.version;
  }

  isCurrent(ticket: number): boolean {
    return ticket === this.version;
  }

  invalidate(): void {
    this.version++;
  }
}

/** Only valid, positive, safe integer IDs may reach an order endpoint. */
export function parseOrderId(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
