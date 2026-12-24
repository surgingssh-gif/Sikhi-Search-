import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Edition, EditionSummary, SearchEntry, TopicFile, Week } from "@ask-sikhi/core";

/**
 * The magazine's issues, as the news job writes them: one file per day,
 * `latest.json` and `index.json` (see scripts/build-news.ts).
 */
export class FileEditionStore {
  constructor(private readonly dir: string) {}

  private async read<T>(name: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(path.join(this.dir, name), "utf8")) as T;
    } catch {
      return null;
    }
  }

  latest() {
    return this.read<Edition>("latest.json");
  }

  get(date: string) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? this.read<Edition>(`${date}.json`) : Promise.resolve(null);
  }

  /** A map or illustration from an issue's folder; the route checks the names. */
  async file(date: string, name: string): Promise<Uint8Array | null> {
    try {
      return await readFile(path.join(this.dir, date, name));
    } catch {
      return null;
    }
  }

  week() {
    return this.read<Week>("week.json");
  }

  topics() {
    return this.read<TopicFile>("topics.json");
  }

  search() {
    return this.read<SearchEntry[]>("search.json");
  }

  async list() {
    return (await this.read<EditionSummary[]>("index.json")) ?? [];
  }
}
