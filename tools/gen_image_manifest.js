// tools/gen_image_manifest.js
// ★シナリオエディタの「画像一覧」タブ（imagelist.js）が表示する、リポジトリ内の画像ファイルの一覧（image_manifest.js）を作り直す。
//   ブラウザからはフォルダの中身を直接見られないため、画像を足したり消したりしたら、リポジトリの一番上で次を実行する：
//     node tools/gen_image_manifest.js
//   （実行しなくても、タブの「GitHubから最新を取得」ボタンで最新の一覧を見られる）
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".avif"]);
const SKIP_DIRS = new Set([".git", "node_modules", ".wrangler", "tools"]);

const found = [];
function walk(dir) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
    } else if (IMAGE_EXTS.has(path.extname(entry.name).toLowerCase())) {
      found.push(path.relative(ROOT, path.join(dir, entry.name)).split(path.sep).join("/"));
    }
  });
}
walk(ROOT);
found.sort((a, b) => a.localeCompare(b, "ja"));

const body = "// image_manifest.js\n" +
  "// ★自動生成ファイル。直接編集せず、画像を足したり消したりしたら「node tools/gen_image_manifest.js」で作り直す。\n" +
  "// ★シナリオエディタの「画像一覧」タブ（imagelist.js）が使う、リポジトリ内の画像ファイルの相対パス一覧。\n" +
  "const IMAGE_MANIFEST = " + JSON.stringify(found, null, 2) + ";\n";
fs.writeFileSync(path.join(ROOT, "image_manifest.js"), body);
console.log(`${found.length}件の画像を image_manifest.js に書き出しました`);
