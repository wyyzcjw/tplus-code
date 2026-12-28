const zh = chrome.i18n.getUILanguage().startsWith("zh");
const info = document.querySelector("#info");
const button = document.querySelector("button");
const input = document.querySelector("input");
input.placeholder = zh ? "粘贴 TPlus Code 配对码" : "Paste TPlus Code pairing code";
input.setAttribute("aria-label", input.placeholder);
const failed = () => {
  info.textContent = zh ? "连接失败，请重新配对。" : "Connection failed. Pair again.";
  button.disabled = false;
};
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const sharing = await chrome.runtime.sendMessage({ type: "status" });
  input.hidden = input.disabled = sharing;
  if (sharing) {
    info.textContent = zh ? "正在共享一个 Chrome 标签页。" : "Sharing one Chrome tab.";
    button.textContent = zh ? "停止共享" : "Stop sharing";
  } else {
    if (tab.incognito || !/^https?:\/\//.test(tab.url ?? "")) {
      info.textContent = zh ? "请打开普通网页。" : "Open a regular web page.";
      document.querySelector("form").hidden = true;
      return;
    }
    info.textContent =
      new URL(tab.url).origin +
      " · " +
      (zh
        ? "允许本机 TPlus Code 查看和操作此标签页，包括之后打开的页面，并读取当前网站的元素和样式。仅使用自己生成的配对码。"
        : "Allow TPlus Code on this Mac to see and control this tab, including later pages, and inspect elements and styles on this site. Only use codes you generated.");
    button.textContent = zh ? "共享此标签页" : "Share this tab";
  }
  button.disabled = false;
  document.querySelector("form").onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      const ok = await chrome.runtime.sendMessage(
        sharing
          ? { type: "stop" }
          : {
              type: "share",
              tabId: tab.id,
              origin: new URL(tab.url).origin,
              code: input.value.trim(),
            },
      );
      if (ok) window.close();
      else failed();
    } catch {
      failed();
    }
  };
}
void init().catch(failed);
