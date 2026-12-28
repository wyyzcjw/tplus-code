// Serialized by chrome.scripting into the isolated world. Only visible labels and
// a small style allowlist leave the page. Never copy markup or form values.
export function inspectPage(request, origin) {
  if (location.origin !== origin) return null;
  if (request.type === "release") {
    delete globalThis.tplusInspection;
    return null;
  }
  const state = (globalThis.tplusInspection ??= {
    ids: new WeakMap(),
    nodes: new Map(),
    next: 0,
    prefix: crypto.getRandomValues(new Uint32Array(2)).join("-"),
  });
  const clean = (value) => (value || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const privateField = (el) =>
    el.isContentEditable || el.matches("textarea,select,input,[role=textbox],[role=searchbox]");
  const sensitive = (el) =>
    el.matches(
      'input[type=password],input[type=file],[autocomplete*="password"],[autocomplete*="cc-"],[autocomplete*="one-time-code"]',
    );
  const label = (el) =>
    clean(
      el.getAttribute("aria-label") ||
        el
          .getAttribute("aria-labelledby")
          ?.split(/\s+/)
          .map((id) => el.getRootNode().getElementById(id)?.innerText)
          .join(" ") ||
        el.labels?.[0]?.innerText ||
        el.getAttribute("placeholder") ||
        el.getAttribute("alt") ||
        (!privateField(el) && !el.querySelector("input,textarea,select,[contenteditable]")
          ? el.innerText
          : ""),
    );
  const selector = (el) => {
    const parts = [];
    while (el && parts.length < 12) {
      if (el.id && /^[a-zA-Z_-][\w-]{0,63}$/.test(el.id)) {
        parts.unshift("#" + CSS.escape(el.id));
        break;
      }
      let index = 1;
      for (let prev = el.previousElementSibling; prev; prev = prev.previousElementSibling)
        if (prev.localName === el.localName) index++;
      parts.unshift(CSS.escape(el.localName) + ":nth-of-type(" + index + ")");
      el = el.parentElement;
    }
    return parts.join(" > ");
  };
  const box = (el, scope) => {
    const r = el.getBoundingClientRect();
    return {
      x: scope.x + r.left * scope.sx,
      y: scope.y + r.top * scope.sy,
      width: r.width * scope.sx,
      height: r.height * scope.sy,
    };
  };
  const root = { root: document, x: 0, y: 0, sx: 1, sy: 1, path: [] };
  const descend = (el, scope) => {
    if (el.shadowRoot)
      return { ...scope, root: el.shadowRoot, path: [...scope.path, selector(el) + " >>> "] };
    if (el.localName !== "iframe" || !el.contentDocument || !el.offsetWidth || !el.offsetHeight)
      return null;
    const rect = box(el, scope);
    const sx = rect.width / el.offsetWidth,
      sy = rect.height / el.offsetHeight;
    return {
      root: el.contentDocument,
      x: rect.x + el.clientLeft * sx,
      y: rect.y + el.clientTop * sy,
      sx,
      sy,
      path: [...scope.path, selector(el) + " >> frame >> "],
    };
  };
  function hit(x, y) {
    let scope = root,
      el,
      matched;
    for (let depth = 0; depth < 12; depth++) {
      const next = scope.root.elementFromPoint((x - scope.x) / scope.sx, (y - scope.y) / scope.sy);
      if (!next || next === el) break;
      el = next;
      matched = scope;
      const child = descend(el, scope);
      if (!child) break;
      scope = child;
    }
    return el ? { el, scope: matched } : null;
  }
  const width = innerWidth,
    height = innerHeight;
  if (request.type === "inspect") {
    const target = hit(request.x * width, request.y * height);
    if (!target) return null;
    const { el, scope } = target;
    const rect = box(el, scope);
    if (!rect.width || !rect.height) return null;
    const tag = el.localName;
    const style = el.ownerDocument.defaultView.getComputedStyle(el);
    const properties = [
      "display",
      "position",
      "width",
      "height",
      "padding",
      "margin",
      "gap",
      "color",
      "background-color",
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "border",
      "border-radius",
      "box-shadow",
      "opacity",
    ];
    const preview = document.createElement(tag.includes("-") ? "span" : tag);
    if (!privateField(el) && !sensitive(el)) preview.textContent = label(el);
    const component = el.closest("[data-component],[data-react-component]");
    const source = el
      .closest("[data-source]")
      ?.getAttribute("data-source")
      ?.match(/^([\w./-]+\.[jt]sx?):(\d+)(?::(\d+))?$/);
    return {
      rect,
      width,
      height,
      tag,
      selector: scope.path.join("") + selector(el),
      html: preview.outerHTML,
      styles: properties
        .map((key) => key + ": " + style.getPropertyValue(key).slice(0, 160))
        .join("; "),
      url: origin,
      component: clean(component?.dataset.component || component?.dataset.reactComponent) || null,
      source: source
        ? {
            fileName: source[1],
            lineNumber: Number(source[2]),
            columnNumber: Number(source[3]) || null,
            functionName: null,
          }
        : null,
      allowCrop:
        tag !== "iframe" &&
        !privateField(el) &&
        !sensitive(el) &&
        !el.querySelector("input,textarea,select,[contenteditable],iframe") &&
        !el.shadowRoot,
    };
  }
  if (request.type === "node") {
    const entry = state.nodes.get(request.id);
    if (
      !entry ||
      !entry.el.isConnected ||
      controlKind(entry.el) !== entry.kind ||
      sensitive(entry.el) ||
      entry.el.matches(":disabled,[aria-disabled=true]")
    )
      return null;
    const { el, scope } = entry;
    const rect = box(el, scope);
    const x = (Math.max(0, rect.x) + Math.min(width, rect.x + rect.width)) / 2;
    const y = (Math.max(0, rect.y) + Math.min(height, rect.y + rect.height)) / 2;
    const target = hit(x, y)?.el;
    if (!target || !el.contains(target) || label(el) !== entry.name) return null;
    if (["focus", "type"].includes(request.action) && entry.kind === "textbox") {
      el.focus({ preventScroll: true });
      if (el.getRootNode().activeElement !== el) return null;
      if (request.clear) {
        el.select();
        if (!request.text) el.ownerDocument.execCommand("delete");
      }
      return true;
    }
    if (request.action === "select" && entry.kind === "combobox" && el.localName === "select") {
      const option = el.options[request.index];
      if (!option || option.disabled || clean(option.label) !== request.label) return null;
      el.selectedIndex = request.index;
      for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
      return true;
    }
    return { x, y };
  }
  const nodes = [],
    entries = new Map();
  let budget = 3500;
  let optionsLeft = 300;
  const choices = (el) => {
    const labels = [];
    for (const option of el.options) {
      if (!optionsLeft || labels.length === 60) break;
      optionsLeft--;
      labels.push(clean(option.label));
    }
    return labels;
  };
  function controlKind(el) {
    const tag = el.localName;
    const role = el.getAttribute("role");
    if (tag === "textarea") return "textbox";
    if (tag === "input") {
      if (["text", "search", "email", "url", "tel"].includes(el.type)) return "textbox";
      if (["radio", "checkbox"].includes(el.type)) return el.type;
      if (["submit", "button", "reset"].includes(el.type)) return "button";
    }
    if (tag === "select" && !el.multiple) return "combobox";
    if (
      ["button", "link", "menuitem", "tab", "checkbox", "radio", "switch", "heading"].includes(role)
    )
      return role;
    if (tag === "a" && el.hasAttribute("href")) return "link";
    if (/^h[1-6]$/.test(tag)) return "heading";
    return tag === "button" ? "button" : null;
  }
  function visit(scope) {
    const walk = document.createTreeWalker(scope.root, NodeFilter.SHOW_ELEMENT);
    for (let el; budget-- > 0 && nodes.length < 120 && (el = walk.nextNode());) {
      if (
        el.isContentEditable ||
        el.closest("[hidden],[inert],[aria-hidden=true]") ||
        sensitive(el)
      )
        continue;
      if (scope.path.length < 10) {
        const inner = descend(el, scope);
        if (inner) visit(inner);
      }
      const kind = controlKind(el);
      if (!kind || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = box(el, scope);
      const x = Math.max(0, r.x),
        y = Math.max(0, r.y);
      const w = Math.min(width, r.x + r.width) - x,
        h = Math.min(height, r.y + r.height) - y;
      if (w <= 0 || h <= 0 || !el.contains(hit(x + w / 2, y + h / 2)?.el ?? null)) continue;
      const name = label(el);
      let id = state.ids.get(el);
      if (!id) {
        id = state.prefix + "-" + ++state.next;
        state.ids.set(el, id);
      }
      entries.set(id, { el, scope, kind, name });
      nodes.push({
        id,
        kind,
        name,
        x: x / width,
        y: y / height,
        w: w / width,
        h: h / height,
        disabled: el.matches(":disabled,[aria-disabled=true]"),
        checked: el.checked ?? el.getAttribute("aria-checked") === "true",
        options: kind === "combobox" ? choices(el) : undefined,
      });
    }
  }
  visit(root);
  state.nodes = entries;
  return nodes;
}

// React's development metadata is only visible in the page world. The extension
// supplies the path from its own hit test, never a query from the socket.
export function readReactSource(origin, path) {
  if (location.origin !== origin) return null;
  const parts = path.split(/ (>>>|>> frame >>) /);
  let el = document.querySelector(parts[0]);
  for (let i = 1; el && i < parts.length; i += 2) {
    const root = parts[i] === ">>>" ? el.shadowRoot : el.contentDocument;
    el = root?.querySelector(parts[i + 1]);
  }
  for (; el; el = el.parentElement) {
    const key = Object.keys(el).find((name) => name.startsWith("__reactFiber$"));
    if (!key) continue;
    let fiber = el[key];
    let component;
    let source;
    for (let i = 0; fiber && i < 20; i++, fiber = fiber.return) {
      const type = fiber.type;
      component ??= type?.displayName || type?.name || type?.render?.name;
      const location = fiber._debugSource;
      if (!source && location?.fileName && location.lineNumber) {
        source = location.fileName + ":" + location.lineNumber + ":" + (location.columnNumber || 0);
      }
      if (!source && typeof fiber._debugStack?.stack === "string") {
        const lines = fiber._debugStack.stack.split("\n", 12);
        for (const line of lines) {
          if (line.includes("node_modules")) continue;
          const match = line.match(/([\w./-]+\.[jt]sx?)(?:\?[^ ):]*)?:(\d+):(\d+)\)?$/);
          if (match) {
            source = match[1] + ":" + match[2] + ":" + match[3];
            break;
          }
        }
      }
      if (component && source) break;
    }
    return { component, source };
  }
  return null;
}
