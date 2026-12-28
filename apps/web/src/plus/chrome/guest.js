// Runs only in the existing empty preview, after an explicit grant. Its socket
// can send pointer and text input but cannot create or renew its own grant.
// oxlint-disable-next-line no-unused-vars -- Injected as a function expression in the empty Electron guest.
function connectSharedTab(port, token) {
  if (
    location.href !== "about:blank" ||
    self.origin !== "null" ||
    window.opener ||
    self !== top ||
    document.body.childElementCount
  )
    return false;
  const socket = new WebSocket("ws://127.0.0.1:" + port);
  const image = document.createElement("img");
  const input = document.createElement("textarea");
  image.alt = "Chrome";
  image.draggable = false;
  image.style.cssText = "position:fixed;inset:0;margin:auto;max-height:100%;max-width:100%";
  input.style.cssText = "position:fixed;opacity:0;width:1px;height:1px;pointer-events:none";
  const send = (data) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  };
  const position = (event) => {
    const rect = image.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  };
  image.onclick = (event) => {
    input.focus();
    send({ type: "click", ...position(event) });
  };
  image.onwheel = (event) =>
    send({ type: "wheel", ...position(event), deltaX: event.deltaX, deltaY: event.deltaY });
  input.oninput = (event) => {
    if (event.isComposing) return;
    send({ type: "text", text: input.value.slice(0, 4096) });
    input.value = "";
  };
  input.onkeydown = (event) => {
    if (!event.isComposing && event.key.length > 1) {
      event.preventDefault();
      send({ type: "key", key: event.key });
    }
  };
  image.setAttribute("aria-hidden", "true");
  input.setAttribute("aria-hidden", "true");
  const layer = document.createElement("div");
  layer.style.cssText = "position:fixed;pointer-events:none;opacity:0;overflow:hidden";
  const align = () => {
    const { x, y, width, height } = image.getBoundingClientRect();
    Object.assign(layer.style, {
      left: x + "px",
      top: y + "px",
      width: width + "px",
      height: height + "px",
    });
  };
  // oxlint-disable-next-line t3code/no-raw-resize-observer -- The isolated guest has no access to app modules or React state.
  const observer = new ResizeObserver(align);
  observer.observe(image);
  observer.observe(document.documentElement);
  const controls = new Map();
  function render(nodes) {
    const keep = new Set();
    for (const node of nodes) {
      const { id, kind, name } = node;
      keep.add(id);
      let control = controls.get(id);
      if (
        !control ||
        control.getAttribute("role") !== kind ||
        control.getAttribute("aria-label") !== name
      ) {
        control?.remove();
        control = document.createElement(
          kind === "textbox"
            ? "textarea"
            : kind === "combobox"
              ? "select"
              : kind === "heading"
                ? "h2"
                : "button",
        );
        control.style.cssText =
          "position:absolute;pointer-events:auto;margin:0;border:0;padding:0;resize:none;overflow:hidden";
        control.setAttribute("role", kind);
        control.setAttribute("aria-label", name);
        const act = (action, detail = {}) => send({ type: "node", id, action, ...detail });
        control.onclick = () => act("click");
        control.onmouseenter = () => act("hover");
        control.onwheel = image.onwheel;
        control.onkeydown = input.onkeydown;
        if (kind === "textbox") {
          // Keep a placeholder so Playwright's fill("") emits a deletion even on a fresh proxy.
          const placeholder = "\u200b";
          control.value = placeholder;
          control.onkeydown = (event) => {
            if (
              ["Delete", "Backspace"].includes(event.key) &&
              control.selectionEnd > control.selectionStart
            ) {
              event.preventDefault();
              act("type", { text: "", clear: true });
              control.setSelectionRange(1, 1);
            } else input.onkeydown(event);
          };
          control.onfocus = () => act("focus");
          control.oninput = (event) => {
            if (event.isComposing) return;
            const text = control.value.replace(placeholder, "").slice(0, 4096);
            act("type", { text, clear: !text || !control.value.includes(placeholder) });
            control.value = placeholder;
          };
        } else if (kind === "combobox") {
          control.onclick = null;
          control.onchange = () =>
            act("select", {
              index: control.selectedIndex,
              label: control.selectedOptions[0]?.label,
            });
        }
        layer.append(control);
        controls.set(id, control);
      }
      if (kind === "combobox") {
        control.replaceChildren(...node.options.map((label) => new Option(label, label)));
        control.selectedIndex = -1;
      }
      if (["checkbox", "radio", "switch"].includes(kind))
        control.setAttribute("aria-checked", String(node.checked));
      control.disabled = node.disabled;
      Object.assign(control.style, {
        left: node.x * 100 + "%",
        top: node.y * 100 + "%",
        width: node.w * 100 + "%",
        height: node.h * 100 + "%",
      });
    }
    for (const [id, control] of controls)
      if (!keep.has(id)) {
        control.remove();
        controls.delete(id);
      }
  }
  socket.onopen = () => socket.send(token);
  socket.onmessage = (event) => {
    if (event.data.startsWith("tree:")) return render(JSON.parse(event.data.slice(5)));
    image.src = "data:image/jpeg;base64," + event.data;
  };
  socket.onclose = () => {
    observer.disconnect();
    layer.remove();
    controls.clear();
    image.remove();
    input.remove();
  };
  document.body.append(image, input, layer);
  return true;
}
