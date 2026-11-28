async function sqliteWorker() {
  const send = self.postMessage.bind(self);
  Object.defineProperty(self, "postMessage", { value: undefined });
  const assets = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";
  self.addEventListener("message", async ({ data }) => {
    let database;
    try {
      importScripts(assets + "sql-wasm.js");
      const engine = await initSqlJs({ locateFile: (name) => assets + name });
      database = new engine.Database();
    } catch {
      send({ type: "failed", text: "SQLite could not load. Check your connection and try again." });
      return;
    }

    send({ type: "ready" });
    try {
      let results = 0;
      for (const statement of database.iterateStatements(data.code)) {
        const columns = statement.getColumnNames();
        const rows = [];
        let count = 0;
        while (statement.step()) {
          if (count < 30 && results < 10) rows.push(statement.get().map((value) => {
            if (value instanceof Uint8Array) return "[BLOB " + value.length + " bytes]";
            return value === null ? "NULL" : String(value).slice(0, 120);
          }));
          count++;
        }
        if (!columns.length) continue;
        results++;
        if (results > 10) continue;
        const table = [columns.join(" | "), ...rows.map((row) => row.join(" | "))];
        table.push(count + (count === 1 ? " row" : " rows") + (count > rows.length ? " · first 30 shown" : ""));
        send({ type: "log", text: table.join("\n").slice(0, 4000) });
      }
      if (!results) send({ type: "log", text: "SQL executed successfully. No result rows." });
      if (results > 10) send({ type: "log", kind: "warn", text: "Additional result sets hidden." });
      send({ type: "done" });
    } catch (error) {
      send({ type: "failed", text: String(error) });
    } finally {
      database.close();
    }
  }, { once: true });
}

const sqliteSandboxDocument = browserRuntimeDocument(sqliteWorker, "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/");
