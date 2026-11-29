# Tracepad

Tracepad is a browser-based code editor with a JavaScript playground for reproducing bugs, testing fixes, and sharing runnable snippets. Open a snapshot, run it, edit the code, and compare your changes with the original.

[Open Tracepad](https://tracepad-js-editor.leftfairy32.chatgpt.site/) · [Open the broken demo](https://tracepad-js-editor.leftfairy32.chatgpt.site/#snapshot=const%20tasks%20%3D%20%5B%0A%20%20%7B%20title%3A%20%22Write%20a%20reproduction%22%2C%20done%3A%20true%20%7D%2C%0A%20%20%7B%20title%3A%20%22Share%20the%20fix%22%2C%20done%3A%20false%20%7D%2C%0A%5D%3B%0A%0Aconst%20openTasks%20%3D%20tasks.filter((ite)%20%3D%3E%20!item.done)%3B%0Aconsole.log(openTasks.map((task)%20%3D%3E%20task.title))%3B) · [Open the fixed demo](https://tracepad-js-editor.leftfairy32.chatgpt.site/#snapshot=const%20tasks%20%3D%20%5B%0A%20%20%7B%20title%3A%20%22Write%20a%20reproduction%22%2C%20done%3A%20true%20%7D%2C%0A%20%20%7B%20title%3A%20%22Share%20the%20fix%22%2C%20done%3A%20false%20%7D%2C%0A%5D%3B%0A%0Aconst%20openTasks%20%3D%20tasks.filter((item)%20%3D%3E%20!item.done)%3B%0Aconsole.log(openTasks.map((task)%20%3D%3E%20task.title))%3B)

The hosted demo is private and requires site access.

## Workspace

Create files with **New file** and use paths such as `src/app.js` to organize them in folders. Use **Rename active file** to rename or move a file. Open files appear in tabs, and file contents and open tabs are saved in your browser. The editor highlights JavaScript, HTML, CSS, and JSON. JavaScript files support execution and sharing as individual snapshots.

## Website preview

Choose **Website preview** to see your active HTML file, or `index.html` when editing CSS or JavaScript. Link workspace files with normal relative paths, such as `<link rel="stylesheet" href="css/style.css">` and `<script src="js/app.js"></script>`. The preview updates after a short typing pause and shows its own logs and errors. If the workspace has no HTML file, the preview opens an interactive example.

The preview supports local stylesheet links and browser scripts. External resources and JavaScript module dependencies are outside this preview's scope.

## 60-second walkthrough

1. **Reproduce.** Open the broken demo and click **Run JavaScript**. The console shows `ReferenceError: item is not defined`.
2. **Fix.** On line 6, rename the filter callback parameter from `ite` to `item`. Run again. The console prints `["Share the fix"]`.
3. **Review.** Click **Compare with original**. The diff shows the old and new versions of line 6.
4. **Share.** Click **Share snapshot**, then **Copy link**. The link opens the fixed code. **Back to draft** returns to your local scratch file.

## Run locally

From the repository root, serve `dist` over HTTP. With Python installed:

```sh
python -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. The app uses static HTML, CSS, and JavaScript with a bundled copy of CodeMirror. It requires no build step or backend.

## How it works

- **Editing.** CodeMirror provides syntax highlighting, line numbers, indentation, and bracket pairing. The scratch file saves to browser storage and can be downloaded as JavaScript.
- **Execution.** A sandboxed iframe starts a fresh Web Worker for each run. Console output and errors return through a message channel. The app ends execution after three seconds and caps displayed output.
- **Snapshots.** The URL fragment contains the snippet. Snapshot edits stay in the current session until you share a new link or download the file. The local draft is independent.
- **Comparison.** A line-based diff compares the current editor contents with the original snapshot and updates as you edit.

Each shared snapshot contains one JavaScript file. Snapshot URLs are capped at 16,000 characters. The worker runs JavaScript without page DOM access or network requests.

## Browser Python

Open **Runtimes**, choose **Python**, and use **Standard input** for programs that read stdin. The first run downloads the pinned Pyodide runtime. Code and input execute in an isolated browser worker without an API key. After startup, each run has a three-second execution limit. Some packages that require native system capabilities are outside the browser runtime's scope.

Build the Sites deployment artifact with `node scripts/build-worker.mjs`. The static HTTP command above also serves the browser runtimes.

## Browser SQLite

Choose **Runtimes → SQLite** to open a starter query. **Run SQLite** executes the active SQL file against a fresh in-memory database and displays result columns, rows, and errors in the console. Include any CREATE and INSERT statements your query needs in the same file. The database is recreated on each run. No API key is required.

## Hosted Java, C, and C++

Choose a language from **Runtimes** to open a starter program. The runner sends the active source file and standard input to OneCompiler. Set `ONECOMPILER_API_KEY` as a runtime secret in the private Sites deployment to enable compilation. The catalog shows **Setup required** until the secret is present. The starter files and syntax highlighting are available without the secret.

## ZIP projects

Use **Import ZIP** in the file explorer to open a ZIP of UTF-8 text files. Folder paths are preserved. Every import gets a separate local workspace, and the **Workspace** menu switches between it and your original files. Use **Export ZIP** to download all files from the selected workspace. Archives can be up to 2 MB, with up to 200 files and 1 MB of uncompressed text per project.

Node.js, TypeScript, Go, Rust, C#, and PostgreSQL use the same hosted runner. Use the runtime picker to create a starter, or open a matching file. Use `.node.js` to select Node.js execution and `.pgsql` for PostgreSQL. Regular `.js` and `.sql` files continue to use the browser JavaScript and SQLite runtimes.

## Public demo

The standalone public homepage and browser editor are in `demo/dist/`. Serve that directory as a static site. The public editor uses browser-based runtimes and sample code. The main application and hosted runner are in `dist/` and `worker/`.

### Public sign-in setup

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the deployment environment. Use the publishable key beginning with `sb_publishable_`. Configure Google and GitHub in Supabase Authentication, enable email/password, and allow `https://tracepad-five.vercel.app/account.html` as a redirect URL. The account page leaves guest editing available while sign-in is unconfigured.

### Clerk cutover on Vercel

Create a Clerk application and enable Google, GitHub, and email/password in Clerk as needed. Add `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to the Vercel environment you want to test. Set `AUTH_PROVIDER=clerk` in that environment and redeploy. The compiler still uses the existing `ONECOMPILER_API_KEY` and verifies the selected provider’s session before running code.

Remove `AUTH_PROVIDER` and redeploy to switch back to Supabase while its variables are still configured. Existing Supabase accounts and sessions are separate from Clerk.
