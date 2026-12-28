/** Each form edit or network loss must invalidate any pending response. */
export class CheckState {
  private revision = 0;
  invalidate() {
    this.revision++;
  }
  async verify(request: () => Promise<unknown>) {
    const revision = ++this.revision;
    const result = await request().catch(() => false);
    return revision === this.revision ? result : false;
  }
}
