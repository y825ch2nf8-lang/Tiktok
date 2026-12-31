import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoRepository } from "@/data/demo/demo-repository";
import { DemoStore, type DemoState } from "@/data/demo/store";
import { DataError } from "@/data/repository";

/**
 * Was auf dem Handy passiert: iOS trennt die Verbindung zum Browserspeicher, während die App im Hintergrund liegt,
 * manche Fenster haben gar keinen, und voll sein kann er auch. Die Demo muss in jedem Fall weiterlaufen.
 */
const empty = (): DemoState => ({
  schema: 1, user: { id: "u", name: "Frisch", email: "" }, companies: [], members: [], invitations: [], projects: [],
  documents: [], runs: [], findings: [], tasks: [], events: [], activities: [],
});
const createStore = () => new DemoStore(1, empty);
const rename = (name: string) => (state: DemoState) => {
  state.user.name = name;
  return name;
};
const nameIn = async (store: DemoStore) => (await store.read()).user.name;

/** Alle offenen Verbindungen versagen ab jetzt, wie in Safari nach „Connection to Indexed Database server lost“. */
function loseConnections(factory: IDBFactory) {
  const lost: IDBDatabase[] = [];
  const open = factory.open.bind(factory);
  factory.open = (...args) => {
    const request = open(...args);
    request.addEventListener("success", () => lost.push(request.result));
    return request;
  };
  return () => {
    for (const database of lost.splice(0)) {
      database.transaction = () => {
        throw new DOMException("Connection to Indexed Database server lost. Refresh the page to try again", "UnknownError");
      };
    }
  };
}

let factory: IDBFactory;
beforeEach(() => {
  factory = new IDBFactory();
  vi.stubGlobal("indexedDB", factory);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Demo-Speicher bei Störungen", () => {
  it("verbindet sich neu, wenn die Verbindung im Hintergrund verloren ging", async () => {
    const lose = loseConnections(factory);
    const store = createStore();
    await store.update(rename("Jana"));
    lose();
    expect(await nameIn(store)).toBe("Jana");
    lose();
    await store.update(rename("Tom"));
    expect(await nameIn(createStore())).toBe("Tom");
  });

  it("verbindet sich auch neu, wenn mehrere Abfragen gleichzeitig scheitern", async () => {
    const lose = loseConnections(factory);
    const store = createStore();
    await store.update(rename("Jana"));
    lose();
    expect(await Promise.all([nameIn(store), nameIn(store), store.update(rename("Tom")), nameIn(store)])).toHaveLength(4);
    expect(await nameIn(createStore())).toBe("Tom");
  });

  it("behält den letzten Stand, wenn der Speicher danach leer ist", async () => {
    const lose = loseConnections(factory);
    const store = createStore();
    await store.update(rename("Jana"));
    lose();
    // In fremden Rahmen hält Safari den Speicher nur im Arbeitsspeicher. Mit der Verbindung ist er weg.
    const fresh = new IDBFactory();
    vi.stubGlobal("indexedDB", fresh);
    expect(await nameIn(store)).toBe("Jana");
    expect(await nameIn(createStore())).toBe("Jana");
  });

  it("läuft im Arbeitsspeicher mit dem letzten Stand weiter, wenn nichts mehr geht", async () => {
    const lose = loseConnections(factory);
    const store = createStore();
    await store.update(rename("Jana"));
    lose();
    factory.open = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    expect(await nameIn(store)).toBe("Jana");
    await store.update(rename("Tom"));
    expect(await nameIn(store)).toBe("Tom");
  });

  it("startet ohne Browserspeicher mit Beispieldaten", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const store = createStore();
    expect(await nameIn(store)).toBe("Frisch");
    await store.putFile("a", new Blob(["Inhalt"], { type: "text/plain" }));
    expect(await (await store.getFile("a"))?.text()).toBe("Inhalt");
    await store.reset();
    expect(await store.getFile("a")).toBeNull();
  });

  it("wartet nicht endlos auf einen Speicher, der nicht antwortet", async () => {
    vi.useFakeTimers();
    factory.open = () => ({}) as IDBOpenDBRequest;
    const name = nameIn(createStore());
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await name).toBe("Frisch");
  });

  it("macht weiter, wenn der Speicher voll ist", async () => {
    const store = createStore();
    await store.update(rename("Jana"));
    const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("Kein Platz", "QuotaExceededError");
    });
    await store.putFile("a", new Blob(["Inhalt"]));
    expect(await (await store.getFile("a"))?.text()).toBe("Inhalt");
    expect(await nameIn(store)).toBe("Jana");
    await store.update(rename("Tom"));
    expect(await nameIn(store)).toBe("Tom");
    put.mockRestore();
  });

  it("gibt Fehler der Änderung weiter, ohne sie zweimal auszuführen", async () => {
    const store = createStore();
    const change = vi.fn((state: DemoState) => {
      state.user.name = "Halb geändert";
      throw new DataError("Dafür fehlt Ihnen die Berechtigung.", "forbidden");
    });
    await expect(store.update(change)).rejects.toThrow("Dafür fehlt Ihnen die Berechtigung.");
    expect(change).toHaveBeenCalledTimes(1);
    expect(await nameIn(store)).toBe("Frisch");
  });

  it("verändert ohne Browserspeicher keine bereits gelesenen Daten", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const store = createStore();
    const before = await store.read();
    await store.update(rename("Jana"));
    expect(before.user.name).toBe("Frisch");
    await expect(
      store.update((state) => {
        state.user.name = "Halb geändert";
        throw new DataError("Nein", "invalid");
      }),
    ).rejects.toThrow("Nein");
    expect(await nameIn(store)).toBe("Jana");
  });
});

describe("Demo ohne Browserspeicher", () => {
  it("liefert nach einer Entscheidung neue Daten, damit die Anzeige sich ändert", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const repository = new DemoRepository({ aiAvailable: false });
    const before = await repository.listFindings("demo-berger");
    const open = before.find((finding) => finding.status === "open");
    await repository.decideFinding(open?.id ?? "", { status: "confirmed", confirmedAmount: 10, decisionNote: "" });
    expect(open?.status).toBe("open");
    expect((await repository.listFindings("demo-berger")).find((finding) => finding.id === open?.id)?.status).toBe("confirmed");
  });
});
