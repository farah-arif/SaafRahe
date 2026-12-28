import type { Reminder } from "./calendar.ts";
import { MongoClient, type Binary } from "mongodb";
import type {
  Actor,
  Case,
  Visit,
  Review,
  Event,
  Trial,
  Site,
} from "./model.ts";
export type User = Actor & { _id: string; hash: string; disabled: boolean };
export type Photo = {
  _id: string;
  site: string;
  by: string;
  data: Binary;
  expires: Date;
};
export type Reply = { site: string; caseId?: string; ticket?: string };
export class Store {
  client: MongoClient;
  constructor(uri: string) {
    this.client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 7000,
      maxPoolSize: 32,
      ignoreUndefined: true,
      retryWrites: true,
    });
  }
  get db() {
    return this.client.db();
  }
  get users() {
    return this.db.collection<User>("users");
  }
  get sessions() {
    return this.db.collection<{ _id: string; account: string; expires: Date }>(
      "sessions",
    );
  }
  get sites() {
    return this.db.collection<Site>("sites");
  }
  get cases() {
    return this.db.collection<Case>("cases");
  }
  get visits() {
    return this.db.collection<Visit>("visits");
  }
  get trials() {
    return this.db.collection<Trial>("trials");
  }
  get reviews() {
    return this.db.collection<Review>("reviews");
  }
  get events() {
    return this.db.collection<Event>("events");
  }
  get photos() {
    return this.db.collection<Photo>("photos");
  }
  get reminders() {
    return this.db.collection<Reminder>("reminders");
  }
  get requests() {
    return this.db.collection<{
      _id: string;
      fingerprint: string;
      reply: Reply;
      expires: Date;
    }>("requests");
  }
  async init() {
    await this.client.connect();
    const hello = await this.db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid")
      throw Error("Connect to a MongoDB replica set.");
    if (!/^saafrahe_[a-z0-9_]+$/.test(this.db.databaseName))
      throw Error("Use a dedicated saafrahe_ database.");
    const ttl = { expireAfterSeconds: 0 };
    await Promise.all([
      this.sites.createIndex(
        { name: 1, area: 1 },
        { unique: true, collation: { locale: "en", strength: 2 } },
      ),
      this.sites.createIndex({ published: 1, _id: 1 }),
      this.reminders.createIndex({ date: 1, _id: 1 }),
      this.reminders.createIndex({ site: 1, from: 1, date: 1 }),
      this.reminders.createIndex({ anchor: 1, offset: 1 }, { unique: true }),
      this.cases.createIndex(
        { site: 1 },
        { unique: true, partialFilterExpression: { active: true } },
      ),
      this.cases.createIndex({ site: 1, closed: -1 }),
      this.cases.createIndex({ active: 1, due: 1 }),
      this.cases.createIndex({ "job.code": 1 }, { unique: true, sparse: true }),
      this.visits.createIndex({ site: 1, at: -1 }),
      this.visits.createIndex({ site: 1, sample: 1, at: -1 }),
      this.trials.createIndex({ site: 1, at: -1 }),
      this.trials.createIndex({ site: 1, stage: 1, started: -1 }),
      this.events.createIndex({ site: 1, at: -1, _id: -1 }),
      this.reviews.createIndex({ site: 1, by: 1, at: -1 }),
      this.reviews.createIndex({ site: 1, at: -1 }),
      this.photos.createIndex({ expires: 1 }, ttl),
      this.requests.createIndex({ expires: 1 }, ttl),
      this.sessions.createIndex({ expires: 1 }, ttl),
      this.sessions.createIndex({ account: 1 }),
      this.users.createIndex({ role: 1 }),
    ]);
  }
}
