// imagelist.js
// ===================================================================
// ===== シナリオエディタ：画像一覧（リポジトリに登録されている画像の相対パスと画像そのものを一覧表示） =====
// ===================================================================
// ★「データ・システム」グループの「画像一覧」タブ。背景画像・立ち絵などの欄に貼る相対パス（例：img/村.jpeg）を、
//   画像を見ながら選んでコピーできる。
// ★フォルダ分けされた画像はフォルダとして表示し、クリックすると中身が見られる（上の「パス」からも戻れる）。
// ★一覧の元は image_manifest.js（tools/gen_image_manifest.js で作り直す）。画像を足した直後など一覧が古い時は、
//   タブの「GitHubから最新を取得」ボタンで、GitHub上の最新の一覧に切り替えられる（取得できるのは公開リポジトリのみ・回数制限あり）。
// ★使う側（scenariobuild.js）：SCENARIOBUILD_SUB_TABS と SCENARIOBUILD_TAB_GROUPS に "imagelist" を足してあり、
//   renderScenarioBuildSub() から renderImageListPanel(container) を呼ぶ。

const IMAGELIST_REPO_TREE_URL = "https://api.github.com/repos/merry1023/dreams-of-times-carpe-diem/git/trees/main?recursive=1";
const IMAGELIST_IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
const IMAGELIST_SEARCH_MAX = 300; // 検索結果として一度に出す画像の上限（重くならないように）

let imageListPath = [];        // 今開いているフォルダ（例：["img", "敵"]。空＝リポジトリの一番上）
let imageListQuery = "";       // 検索語（空欄でなければ、フォルダをまたいで探す）
let imageListRemotePaths = null; // GitHubから取得した最新の一覧（取得するまでnull）
let imageListRemoteNote = "";  // 取得の結果メッセージ

// 今使う画像パスの一覧（GitHubから取得済みならそちら、なければ image_manifest.js）
function imageListAllPaths() {
  if (imageListRemotePaths) return imageListRemotePaths;
  return (typeof IMAGE_MANIFEST !== "undefined" && Array.isArray(IMAGE_MANIFEST)) ? IMAGE_MANIFEST : [];
}

// 今のフォルダの中身を返す。folders＝[{ name, count }]（countはその下の画像の総数）／files＝[画像のパス]
function imageListEntriesIn(pathSegments) {
  const prefix = pathSegments.length > 0 ? pathSegments.join("/") + "/" : "";
  const folderCounts = new Map();
  const files = [];
  imageListAllPaths().forEach(p => {
    if (!p.startsWith(prefix)) return;
    const rest = p.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash >= 0) {
      const name = rest.slice(0, slash);
      folderCounts.set(name, (folderCounts.get(name) || 0) + 1);
    } else {
      files.push(p);
    }
  });
  const folders = Array.from(folderCounts.entries()).map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja"));
  files.sort((a, b) => a.localeCompare(b, "ja"));
  return { folders, files };
}

// 相対パスをクリップボードへ。使えない環境では、選択してコピーする昔ながらの方法に切り替える
async function imageListCopyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* 下の方法に切り替える */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

// 画像1枚分のカード（画像・相対パス・コピーボタン）
function imageListBuildCard(path) {
  const card = document.createElement("div");
  card.className = "imagelist-card";
  
  const thumbWrap = document.createElement("div");
  thumbWrap.className = "imagelist-thumb";
  const img = document.createElement("img");
  img.loading = "lazy"; // 画面に入るまで読み込まない（画像が多く、合計が大きいため）
  img.decoding = "async";
  img.alt = path;
  img.src = encodeURI(path);
  img.onerror = () => { thumbWrap.textContent = "（読み込めません）"; };
  thumbWrap.appendChild(img);
  card.appendChild(thumbWrap);
  
  const pathEl = document.createElement("div");
  pathEl.className = "imagelist-path";
  pathEl.textContent = path;
  pathEl.title = "クリックでコピー";
  card.appendChild(pathEl);
  
  const copyBtn = document.createElement("button");
  copyBtn.className = "devmode-btn";
  copyBtn.textContent = "パスをコピー";
  const doCopy = async (event) => {
    event.stopPropagation();
    const ok = await imageListCopyText(path);
    copyBtn.textContent = ok ? "コピーしました" : "コピーできませんでした";
    setTimeout(() => { copyBtn.textContent = "パスをコピー"; }, 1500);
  };
  copyBtn.onclick = doCopy;
  pathEl.onclick = doCopy;
  card.appendChild(copyBtn);
  return card;
}

// GitHub上の最新の画像一覧を取得して、表示を切り替える
async function imageListFetchLatest() {
  imageListRemoteNote = "GitHubから取得中……";
  try {
    const res = await fetch(IMAGELIST_REPO_TREE_URL, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(res.status === 403 ? "GitHubの回数制限に達しました（しばらく待ってからもう一度）" : `取得に失敗しました（${res.status}）`);
    const data = await res.json();
    const paths = (data.tree || []).filter(n => n.type === "blob" && IMAGELIST_IMAGE_EXT.test(n.path)).map(n => n.path);
    imageListRemotePaths = paths.sort((a, b) => a.localeCompare(b, "ja"));
    imageListRemoteNote = `GitHub上の最新の一覧に切り替えました（${paths.length}件）` + (data.truncated ? "。※件数が多く、一部が省かれています" : "");
  } catch (e) {
    imageListRemoteNote = (e && e.message) ? e.message : "取得に失敗しました";
  }
}

function renderImageListPanel(container) {
  container.innerHTML = "";
  
  const intro = document.createElement("p");
  intro.className = "devmode-note scenariobuild-condition";
  intro.textContent = "リポジトリに登録されている画像の一覧です。「パスをコピー」（またはパスの文字をクリック）で、背景画像などの欄に貼れる相対パスをコピーできます。フォルダをクリックすると中身が見られます。";
  container.appendChild(intro);
  
  // ===== 検索・最新化 =====
  const toolRow = document.createElement("div");
  toolRow.className = "imagelist-tools";
  const searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.className = "scenariobuild-title-input";
  searchInput.placeholder = "ファイル名・フォルダ名で探す（全フォルダが対象）";
  searchInput.value = imageListQuery;
  toolRow.appendChild(searchInput);
  const fetchBtn = document.createElement("button");
  fetchBtn.className = "devmode-btn";
  fetchBtn.textContent = "GitHubから最新を取得";
  fetchBtn.onclick = async (event) => {
    event.stopPropagation();
    fetchBtn.disabled = true;
    await imageListFetchLatest();
    renderImageListPanel(container);
  };
  toolRow.appendChild(fetchBtn);
  container.appendChild(toolRow);
  if (imageListRemoteNote) {
    const noteEl = document.createElement("p");
    noteEl.className = "devmode-note";
    noteEl.textContent = imageListRemoteNote;
    container.appendChild(noteEl);
  }
  
  const body = document.createElement("div");
  container.appendChild(body);
  
  const renderBody = () => {
    body.innerHTML = "";
    const query = imageListQuery.trim().toLowerCase();
    
    // ----- 検索中：フォルダをまたいで、一致した画像をまとめて出す -----
    if (query) {
      const matched = imageListAllPaths().filter(p => p.toLowerCase().includes(query));
      const countEl = document.createElement("p");
      countEl.className = "devmode-note";
      countEl.textContent = matched.length === 0 ? "見つかりませんでした。"
        : `${matched.length}件見つかりました` + (matched.length > IMAGELIST_SEARCH_MAX ? `（先頭${IMAGELIST_SEARCH_MAX}件のみ表示）` : "");
      body.appendChild(countEl);
      const grid = document.createElement("div");
      grid.className = "imagelist-grid";
      matched.slice(0, IMAGELIST_SEARCH_MAX).forEach(p => grid.appendChild(imageListBuildCard(p)));
      body.appendChild(grid);
      return;
    }
    
    // ----- 今のフォルダ：パンくず・フォルダ・画像 -----
    const crumbs = document.createElement("div");
    crumbs.className = "imagelist-crumbs";
    const addCrumb = (label, segments) => {
      const btn = document.createElement("button");
      btn.className = "devmode-btn";
      btn.textContent = label;
      btn.onclick = (event) => { event.stopPropagation(); imageListPath = segments; renderBody(); };
      crumbs.appendChild(btn);
    };
    addCrumb("📂 一番上", []);
    imageListPath.forEach((seg, i) => {
      crumbs.appendChild(document.createTextNode(" › "));
      addCrumb(seg, imageListPath.slice(0, i + 1));
    });
    body.appendChild(crumbs);
    
    const currentPathEl = document.createElement("p");
    currentPathEl.className = "devmode-note";
    currentPathEl.textContent = "今のフォルダ：" + (imageListPath.length > 0 ? imageListPath.join("/") + "/" : "（リポジトリの一番上）");
    body.appendChild(currentPathEl);
    
    const { folders, files } = imageListEntriesIn(imageListPath);
    if (folders.length === 0 && files.length === 0) {
      const emptyEl = document.createElement("p");
      emptyEl.className = "devmode-note";
      emptyEl.textContent = imageListAllPaths().length === 0 ? "画像の一覧がありません（image_manifest.js が読み込まれていません）。" : "このフォルダに画像はありません。";
      body.appendChild(emptyEl);
      return;
    }
    
    if (folders.length > 0) {
      const folderRow = document.createElement("div");
      folderRow.className = "imagelist-folders";
      folders.forEach(f => {
        const btn = document.createElement("button");
        btn.className = "devmode-btn imagelist-folder";
        btn.textContent = `📁 ${f.name}（${f.count}）`;
        btn.onclick = (event) => { event.stopPropagation(); imageListPath = imageListPath.concat([f.name]); renderBody(); };
        folderRow.appendChild(btn);
      });
      body.appendChild(folderRow);
    }
    
    if (files.length > 0) {
      const grid = document.createElement("div");
      grid.className = "imagelist-grid";
      files.forEach(p => grid.appendChild(imageListBuildCard(p)));
      body.appendChild(grid);
    }
  };
  
  let timer = null;
  searchInput.oninput = () => {
    imageListQuery = searchInput.value;
    clearTimeout(timer);
    timer = setTimeout(renderBody, 150); // 入力欄は作り直さないので、打っている途中でも入力欄の位置が保たれる
  };
  searchInput.addEventListener("keydown", (event) => { event.stopPropagation(); }); // エディタ側のショートカットに奪われないようにする
  renderBody();
}
