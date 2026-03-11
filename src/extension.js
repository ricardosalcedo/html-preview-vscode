const vscode = require("vscode");
const path = require("path");
const http = require("http");
const fs = require("fs");

let panel = null;
let server = null;

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("htmlPreview.show", () => showPreview(context)),
    vscode.commands.registerCommand("htmlPreview.openInBrowser", openInBrowser),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (panel && doc.languageId === "html") updatePreview(doc);
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (panel && editor?.document.languageId === "html") updatePreview(editor.document);
    })
  );
}

function showPreview(context) {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== "html") {
    return vscode.window.showWarningMessage("Open an HTML file first.");
  }

  if (panel) {
    panel.reveal(vscode.ViewColumn.Beside);
  } else {
    panel = vscode.window.createWebviewPanel("htmlPreview", "HTML Preview", vscode.ViewColumn.Beside, {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.file(path.dirname(editor.document.uri.fsPath))],
    });
    panel.onDidDispose(() => (panel = null), null, context.subscriptions);
  }
  updatePreview(editor.document);
}

function updatePreview(document) {
  if (!panel) return;
  const dir = path.dirname(document.uri.fsPath);
  const baseUri = panel.webview.asWebviewUri(vscode.Uri.file(dir));
  const html = document.getText().replace(/<head>/i, `<head><base href="${baseUri}/">`);
  panel.webview.html = html;
}

const MIME = {
  ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg",
  ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};

function openInBrowser() {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== "html") {
    return vscode.window.showWarningMessage("Open an HTML file first.");
  }

  const filePath = editor.document.uri.fsPath;
  const dir = path.dirname(filePath);
  const fileName = path.basename(filePath);

  if (server) server.close();

  server = http.createServer((req, res) => {
    const reqPath = req.url === "/" ? `/${fileName}` : req.url;
    const fullPath = path.join(dir, decodeURIComponent(reqPath));
    if (!fullPath.startsWith(dir)) { res.writeHead(403); return res.end(); }

    fs.readFile(fullPath, (err, data) => {
      if (err) { res.writeHead(404); return res.end("Not found"); }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(data);
    });
  });

  server.listen(0, "127.0.0.1", () => {
    const port = server.address().port;
    const url = vscode.Uri.parse(`http://127.0.0.1:${port}/${fileName}`);
    vscode.env.openExternal(url);
    vscode.window.showInformationMessage(`Serving on port ${port}. Close with command palette.`);
  });
}

function deactivate() {
  if (server) server.close();
}

module.exports = { activate, deactivate };
