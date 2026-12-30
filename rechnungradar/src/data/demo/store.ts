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

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });

/**
 * Speichert die Demo im Browser. Jede Änderung liest und schreibt in einer Transaktion,
 * damit zwei offene Tabs sich nicht gegenseitig überschreiben.
 * Ohne IndexedDB (manche private Fenster) läuft die Demo im Arbeitsspeicher weiter.
 */
export class DemoStore {
  private database: Promise<IDBDatabase | null> | null = null;
  private memoryState: DemoState | null = null;
  private readonly memoryFiles = new Map<Id, StoredFile>();

  constructor(
    private readonly schema: number,
    private readonly createState: () => DemoState,
  ) {}

  private open(): Promise<IDBDatabase | null> {
    this.database ??= new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(STATE);
          request.result.createObjectStore(FILES);
        };
        request.onsuccess = () => {
          const database = request.result;
          // Löscht ein anderer Tab die Demo, darf dieser hier nicht im Weg stehen.
          database.onversionchange = () => {
            database.close();
            this.database = null;
          };
          resolve(database);
        };
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.database;
  }

  /** Führt eine Änderung aus und speichert sie. Der Rückgabewert der Änderung wird durchgereicht. */
  async update<T>(change: (state: DemoState) => T): Promise<T> {
    const database = await this.open();
    if (!database) {
      this.memoryState ??= this.createState();
      return change(this.memoryState);
    }
    const transaction = database.transaction(STATE, "readwrite");
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB"));
      transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB"));
    });
    const store = transaction.objectStore(STATE);
    const saved = (await result(store.get("demo"))) as DemoState | undefined;
    const state = saved?.schema === this.schema ? saved : this.createState();
    let output: T;
    try {
      output = change(state);
    } catch (error) {
      done.catch(() => undefined);
      transaction.abort();
      throw error;
    }
    store.put(state, "demo");
    await done;
    return output;
  }

  async read(): Promise<DemoState> {
    const database = await this.open();
    if (!database) return this.update((state) => state);
    const saved = (await result(database.transaction(STATE).objectStore(STATE).get("demo"))) as DemoState | undefined;
    return saved?.schema === this.schema ? saved : this.update((state) => state);
  }

  async putFile(id: Id, file: Blob): Promise<void> {
    // Als Rohdaten statt als Blob: Ältere Safari-Versionen verlieren gespeicherte Blobs.
    const stored: StoredFile = { type: file.type, data: await file.arrayBuffer() };
    const database = await this.open();
    if (!database) this.memoryFiles.set(id, stored);
    else await result(database.transaction(FILES, "readwrite").objectStore(FILES).put(stored, id));
  }

  async getFile(id: Id): Promise<Blob | null> {
    const database = await this.open();
    const stored = database
      ? ((await result(database.transaction(FILES).objectStore(FILES).get(id))) as StoredFile | undefined)
      : this.memoryFiles.get(id);
    return stored ? new Blob([stored.data], { type: stored.type }) : null;
  }

  async deleteFiles(ids: Id[]): Promise<void> {
    const database = await this.open();
    if (!database) ids.forEach((id) => this.memoryFiles.delete(id));
    else {
      const store = database.transaction(FILES, "readwrite").objectStore(FILES);
      await Promise.all(ids.map((id) => result(store.delete(id))));
    }
  }

  /** Alles löschen. Beim nächsten Lesen entstehen frische Beispieldaten. */
  async reset(): Promise<void> {
    this.memoryState = null;
    this.memoryFiles.clear();
    const database = await this.open();
    if (!database) return;
    const transaction = database.transaction([STATE, FILES], "readwrite");
    await Promise.all([result(transaction.objectStore(STATE).clear()), result(transaction.objectStore(FILES).clear())]);
  }
}
