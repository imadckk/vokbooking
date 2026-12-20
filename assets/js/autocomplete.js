/* ============================================================
   Tiny type-ahead combobox for vanilla JS.
   Usage:
     const ac = window.Autocomplete.attach({
       input:      <input>,          // the visible text input
       hidden:     <input type=hidden>, // stores the selected item id
       items:      [{ id, label, sub }], // the data
       placeholder: "Search…",
       onSelect:   (item) => {},
       onClear:    () => {},
     });
     ac.setItems(newItems);   // replace data (used by modals)
     ac.getValue();           // returns currently selected id, or ""
     ac.setValue(id, label);  // programmatically select
     ac.clear();              // clear
   ============================================================ */
(function () {
  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function attach({ input, hidden, items = [], placeholder = "Search…", onSelect, onClear }) {
    if (!input || !hidden) throw new Error("Autocomplete: input + hidden required");

    // Wrap the input so we can absolutely position the dropdown below it
    const wrap = document.createElement("div");
    wrap.className = "ac-wrap";
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    input.setAttribute("placeholder", placeholder);
    input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false");

    // Dropdown
    const list = document.createElement("div");
    list.className = "ac-list is-hidden";
    wrap.appendChild(list);

    let currentItems = items.slice();
    let filtered = [];
    let activeIdx = -1;
    let selectedItem = null;

    function render() {
      if (!filtered.length) {
        list.classList.add("is-hidden");
        return;
      }
      list.innerHTML = filtered.map((it, i) => `
        <div class="ac-item ${i === activeIdx ? "active" : ""}" data-idx="${i}">
          <div class="ac-label">${escapeHtml(it.label)}</div>
          ${it.sub ? `<div class="ac-sub">${escapeHtml(it.sub)}</div>` : ""}
        </div>
      `).join("");
      list.classList.remove("is-hidden");
      // Scroll active into view
      const activeEl = list.querySelector(".ac-item.active");
      if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
    }

    function filter(q) {
      const query = (q || "").trim().toLowerCase();
      if (!query) {
        filtered = currentItems.slice(0, 50); // cap initial list
      } else {
        filtered = currentItems.filter(it =>
          it.label.toLowerCase().includes(query) ||
          (it.sub || "").toLowerCase().includes(query)
        ).slice(0, 50);
      }
      activeIdx = filtered.length ? 0 : -1;
      render();
    }

       function selectItem(item) {
         if (!item) return;
         selectedItem = item;
         input.value = item.label;
         hidden.value = item.id;
         hidden.dispatchEvent(new Event("change", { bubbles: true }));  // NEW
         list.classList.add("is-hidden");
         onSelect && onSelect(item);
       }

    function clearSelection() {
      selectedItem = null;
      hidden.value = "";
      hidden.dispatchEvent(new Event("change", { bubbles: true }));  // NEW
      onClear && onClear();
    }
    // ----- Input events -----
    input.addEventListener("focus", () => {
      filter(input.value === selectedItem?.label ? "" : input.value);
    });

    input.addEventListener("input", () => {
      // Typing means the prior selection is invalid until they re-pick
      if (selectedItem && input.value !== selectedItem.label) {
        clearSelection();
      }
      filter(input.value);
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (list.classList.contains("is-hidden")) filter(input.value);
        activeIdx = Math.min(activeIdx + 1, filtered.length - 1);
        render();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIdx = Math.max(activeIdx - 1, 0);
        render();
      } else if (e.key === "Enter") {
        if (!list.classList.contains("is-hidden") && filtered[activeIdx]) {
          e.preventDefault();
          selectItem(filtered[activeIdx]);
        }
      } else if (e.key === "Escape") {
        list.classList.add("is-hidden");
      }
    });

    // ----- Mouse events -----
    list.addEventListener("mousedown", (e) => {
      const itemEl = e.target.closest(".ac-item");
      if (!itemEl) return;
      e.preventDefault(); // keep focus on input
      const idx = parseInt(itemEl.dataset.idx, 10);
      selectItem(filtered[idx]);
    });

    // Close on outside click
    document.addEventListener("mousedown", (e) => {
      if (!wrap.contains(e.target)) list.classList.add("is-hidden");
    });

    // ----- Public API -----
    return {
      setItems(newItems) {
        currentItems = newItems.slice();
        // If current selection no longer exists, clear it
        if (selectedItem && !currentItems.find(i => i.id === selectedItem.id)) {
          clearSelection();
          input.value = "";
        }
      },
      getValue() { return hidden.value; },
      getInputValue() { return (input.value || "").trim(); },
      getSelected() { return selectedItem; },
      setValue(id, label) {
        const it = currentItems.find(i => i.id === id);
        if (it) {
          input.value = it.label;
          hidden.value = it.id;
          selectedItem = it;
        } else if (id && label) {
          // Fallback: allow setting a value not in currentItems
          input.value = label;
          hidden.value = id;
          selectedItem = { id, label };
        }
      },
      clear() {
        input.value = "";
        clearSelection();
      },
      destroy() {
        list.remove();
      },
    };
  }

  window.Autocomplete = { attach };
})();
