import type {
  Activity,
  AnalysisRun,
  Company,
  Finding,
  Id,
  Invitation,
  Member,
  Project,
  ProjectDocument,
  ProjectEvent,
  Task,
} from "@/domain/types";
import type { SessionUser } from "../repository";

export interface DemoState {
  /** Erhöhen, wenn sich der Aufbau ändert. Ältere Stände werden dann durch frische Beispieldaten ersetzt. */
  schema: number;
  user: SessionUser;
  companies: Company[];
  members: Member[];
  invitations: Array<Invitation & { token: string }>;
  projects: Project[];
  documents: Array<ProjectDocument & { text: string; samplePath: string | null }>;
  runs: AnalysisRun[];
  findings: Finding[];
  tasks: Task[];
  events: ProjectEvent[];
  activities: Activity[];
}

interface StoredFile {
  type: string;
  data: ArrayBuffer;
}

const DATABASE = "rechnungradar-demo";
const STATE = "state";
const FILES = "files";
const KEY = "demo";

/**
 * So viele Viertelsekunden darf der Browserspeicher brauchen, eine Datei länger als der Datenstand. In kurzen Schritten gezählt,
 * weil Zeit, in der das Handy die App angehalten hat, dann nur als ein Schritt gilt.
 */
const PATIENCE = { state: 8, file: 40 };

function limited<T>(work: Promise<T>, steps: number, giveUp?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let left = steps;
    const tick = () => {
      left -= 1;
      if (left > 0) timer = setTimeout(tick, 250);
      else {
        try {
          giveUp?.();
        } catch {
          // Es gibt nichts mehr abzubrechen.
        }
        reject(new Error("Der Browserspeicher antwortet nicht."));
      }
    };
    let timer = setTimeout(tick, 250);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });

const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB"));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB"));
  });

/** Die Änderung selbst wurde abgelehnt, etwa wegen fehlender Rechte. Mit dem Speicher hat das nichts zu tun. */
class ChangeRefused extends Error {}

/**
 * Speichert die Demo im Browser. Jede Änderung liest und schreibt in einer Transaktion,
 * damit zwei offene Tabs sich nicht gegenseitig überschreiben.
 *
 * Auf den Browserspeicher ist kein Verlass: iOS trennt die Verbindung, wenn die App im Hintergrund lag, manche Fenster
 * haben keinen, und voll sein kann er auch. Darum gibt es einen zweiten Anlauf mit frischer Verbindung.
 * Klappt auch der nicht, geht es bis zum nächsten Laden der Seite im Arbeitsspeicher weiter, mit dem letzten Stand.
 */
export class DemoStore {
  private connection: Promise<IDBDatabase> | null = null;
  /** Zuletzt gelesener oder gespeicherter Stand. Wird nie verändert, nur ersetzt. */
  private last: DemoState | null = null;
  /** Eine Verbindung ging verloren. Ist der Speicher danach leer, gilt der letzte Stand. */
  private lost = false;
  /** Gesetzt, sobald der Browserspeicher aufgegeben wurde. */
  private memory: DemoState | null = null;
  private readonly memoryFiles = new Map<Id, StoredFile>();

  constructor(
    private readonly schema: number,
    private readonly createState: () => DemoState,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (this.connection) return this.connection;
    const connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STATE);
        request.result.createObjectStore(FILES);
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onclose = () => this.forget(connection);
        // Löscht ein anderer Tab die Demo, darf dieser hier nicht im Weg stehen.
        database.onversionchange = () => this.forget(connection);
        resolve(database);
      };
      request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
    });
    this.connection = connection;
    return connection;
  }

  /** Nur diese eine Verbindung aufgeben. Eine andere Abfrage kann schon eine neue geöffnet haben. */
  private forget(connection: Promise<IDBDatabase>): void {
    if (this.connection === connection) this.connection = null;
    this.lost = true;
    connection.then(
      (database) => database.close(),
      () => undefined,
    );
  }

  /** Zwei Anläufe am Browserspeicher. null heißt, er ist gerade nicht zu gebrauchen. */
  private async attempt<T>(work: (database: IDBDatabase) => Promise<T>): Promise<{ value: T } | null> {
    for (let round = 0; round < 2; round += 1) {
      const connection = this.open();
      try {
        return { value: await work(await limited(connection, PATIENCE.state)) };
      } catch (error) {
        if (error instanceof ChangeRefused) throw error.cause;
        this.forget(connection);
      }
    }
    return null;
  }

  private async write<T>(database: IDBDatabase, change: (state: DemoState) => T): Promise<T> {
    const transaction = database.transaction(STATE, "readwrite");
    const done = finished(transaction);
    done.catch(() => undefined); // Scheitert schon das Lesen, wartet niemand mehr darauf.
    const store = transaction.objectStore(STATE);

    const run = async (): Promise<T> => {
      const saved = (await result(store.get(KEY))) as DemoState | undefined;
      const state = saved?.schema === this.schema ? saved : ((this.lost && structuredClone(this.last)) || this.createState());
      let output: T;
      try {
        output = change(state);
      } catch (error) {
        transaction.abort();
        throw new ChangeRefused("", { cause: error });
      }
      store.put(state, KEY);
      await done;
      this.last = state;
      this.lost = false;
      return output;
    };
    // Beim Aufgeben abbrechen, sonst käme dieselbe Änderung beim zweiten Anlauf doppelt an.
    return limited(run(), PATIENCE.state, () => transaction.abort());
  }

  /** Führt eine Änderung aus und speichert sie. Der Rückgabewert der Änderung wird durchgereicht. */
  async update<T>(change: (state: DemoState) => T): Promise<T> {
    if (!this.memory) {
      const saved = await this.attempt((database) => this.write(database, change));
      if (saved) return saved.value;
      this.memory ??= this.last ?? this.createState();
    }
    // An einer Kopie arbeiten: Bereits angezeigte Daten bleiben unberührt, und eine abgelehnte Änderung hinterlässt nichts Halbes.
    const draft = structuredClone(this.memory);
    const output = change(draft);
    this.memory = draft;
    return output;
  }

  async read(): Promise<DemoState> {
    if (!this.memory) {
      const found = await this.attempt((database) =>
        limited(result(database.transaction(STATE).objectStore(STATE).get(KEY)) as Promise<DemoState | undefined>, PATIENCE.state),
      );
      if (found) {
        if (found.value?.schema !== this.schema) return this.update((state) => state);
        this.last = found.value;
        this.lost = false;
        return found.value;
      }
      this.memory ??= this.last ?? this.createState();
    }
    return this.memory;
  }

  async putFile(id: Id, file: Blob): Promise<void> {
    // Als Rohdaten statt als Blob: Ältere Safari-Versionen verlieren gespeicherte Blobs.
    const stored: StoredFile = { type: file.type, data: await file.arrayBuffer() };
    const saved =
      !this.memory &&
      (await this.attempt((database) => {
        const transaction = database.transaction(FILES, "readwrite");
        transaction.objectStore(FILES).put(stored, id);
        return limited(finished(transaction), PATIENCE.file, () => transaction.abort());
      }));
    // Passt eine Datei nicht mehr in den Speicher, bleibt sie wenigstens bis zum nächsten Laden greifbar.
    if (!saved) this.memoryFiles.set(id, stored);
  }

  async getFile(id: Id): Promise<Blob | null> {
    const stored =
      this.memoryFiles.get(id) ??
      (
        await this.attempt((database) =>
          limited(result(database.transaction(FILES).objectStore(FILES).get(id)) as Promise<StoredFile | undefined>, PATIENCE.file),
        )
      )?.value;
    return stored ? new Blob([stored.data], { type: stored.type }) : null;
  }

  async deleteFiles(ids: Id[]): Promise<void> {
    for (const id of ids) this.memoryFiles.delete(id);
    if (ids.length === 0) return;
    await this.attempt((database) => {
      const transaction = database.transaction(FILES, "readwrite");
      for (const id of ids) transaction.objectStore(FILES).delete(id);
      return limited(finished(transaction), PATIENCE.state);
    });
  }

  /** Alles löschen. Beim nächsten Lesen entstehen frische Beispieldaten. */
  async reset(): Promise<void> {
    this.last = null;
    this.memoryFiles.clear();
    const cleared = await this.attempt((database) => {
      const transaction = database.transaction([STATE, FILES], "readwrite");
      transaction.objectStore(STATE).clear();
      transaction.objectStore(FILES).clear();
      return limited(finished(transaction), PATIENCE.state);
    });
    this.memory = cleared ? null : this.createState();
  }
}
