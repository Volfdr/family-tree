(() => {
  "use strict";

  const STORAGE_KEY = "family_tree_app_v3";
  const V2_STORAGE_KEY = "family_tree_app_v2";
  const LEGACY_STORAGE_KEY = "family_tree_app_v1";
  const DEMO_TREE_ID = "__demo__";
  const CARD_W = 224;
  const CARD_H = 136;
  const COUPLE_GAP = 32;
  const UNIT_GAP = 64;
  const LEVEL_GAP = 136;

  // --- Состояние приложения ---
  let workspace = {
    activeTreeId: "tree_default",
    lastUserTreeId: "tree_default",
    trees: [{ id: "tree_default", title: "Семейное дерево", people: [] }]
  };
  let demoTree = null;
  let state = workspace.trees[0];

  let viewMode = "tree"; // "tree" | "list"
  let treeDirection = "fromSelf"; // "fromSelf" (я сверху, родные вниз) | "ancestorsTop" (предки сверху)
  let labelsHidden = false;
  let listGenderFilter = "all";
  let searchQuery = "";
  let selectedId = null;
  let hoveredId = null;

  // Временные данные формы
  let formPhotoData = "";
  let pendingChildId = null; // Используется при нажатии "+ Родитель"

  // Камера для плавного панорамирования и масштабирования
  const cam = { x: 0, y: 0, scale: 1 };
  const targetCam = { x: 0, y: 0, scale: 1 };
  let rafId = null;
  let hasFittedOnce = false;

  // Координаты узлов после расчёта раскладки
  let layoutResult = {
    positions: new Map(),
    edges: [],
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    unlinkedHeaderPos: null
  };

  // --- Элементы DOM ---
  const el = {
    treeTitleInput: document.getElementById("treeTitleInput"),
    memberCountLabel: document.getElementById("memberCountLabel"),
    saveStatus: document.getElementById("saveStatus"),
    viewTreeBtn: document.getElementById("viewTreeBtn"),
    viewListBtn: document.getElementById("viewListBtn"),
    searchInput: document.getElementById("searchInput"),

    saveMenuBtn: document.getElementById("saveMenuBtn"),
    saveDropdown: document.getElementById("saveDropdown"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    importJsonBtn: document.getElementById("importJsonBtn"),
    importFileInput: document.getElementById("importFileInput"),
    copyShareLinkBtn: document.getElementById("copyShareLinkBtn"),
    exportPngBtn: document.getElementById("exportPngBtn"),
    resetDemoBtn: document.getElementById("resetDemoBtn"),
    clearTreeBtn: document.getElementById("clearTreeBtn"),

    addPersonBtn: document.getElementById("addPersonBtn"),
    demoTopBtn: document.getElementById("demoTopBtn"),
    treesMenuBtn: document.getElementById("treesMenuBtn"),
    treesCountBadge: document.getElementById("treesCountBadge"),
    treesDropdown: document.getElementById("treesDropdown"),
    treesList: document.getElementById("treesList"),
    createTreeForm: document.getElementById("createTreeForm"),
    newTreeNameInput: document.getElementById("newTreeNameInput"),
    switchDemoItem: document.getElementById("switchDemoItem"),
    emptyAddBtn: document.getElementById("emptyAddBtn"),
    emptyDemoBtn: document.getElementById("emptyDemoBtn"),

    treeView: document.getElementById("treeView"),
    listView: document.getElementById("listView"),
    canvasViewport: document.getElementById("canvasViewport"),
    canvasGrid: document.getElementById("canvasGrid"),
    canvasWorld: document.getElementById("canvasWorld"),
    connectorsSvg: document.getElementById("connectorsSvg"),
    nodesLayer: document.getElementById("nodesLayer"),
    emptyState: document.getElementById("emptyState"),

    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    zoomResetBtn: document.getElementById("zoomResetBtn"),
    fitViewBtn: document.getElementById("fitViewBtn"),
    toggleDirectionBtn: document.getElementById("toggleDirectionBtn"),
    directionLabel: document.getElementById("directionLabel"),
    legendArrow: document.getElementById("legendArrow"),
    toggleLabelsBtn: document.getElementById("toggleLabelsBtn"),
    labelsToggleText: document.getElementById("labelsToggleText"),

    genderFilterChips: document.getElementById("genderFilterChips"),
    listCountHint: document.getElementById("listCountHint"),
    listGrid: document.getElementById("listGrid"),

    detailDrawer: document.getElementById("detailDrawer"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    closeDrawerBtn: document.getElementById("closeDrawerBtn"),
    drawerContent: document.getElementById("drawerContent"),

    personModal: document.getElementById("personModal"),
    modalBackdrop: document.getElementById("modalBackdrop"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    cancelModalBtn: document.getElementById("cancelModalBtn"),
    modalTitle: document.getElementById("modalTitle"),
    personForm: document.getElementById("personForm"),
    deleteInModalBtn: document.getElementById("deleteInModalBtn"),

    fieldId: document.getElementById("fieldId"),
    fieldPhoto: document.getElementById("fieldPhoto"),
    photoDropZone: document.getElementById("photoDropZone"),
    photoPreview: document.getElementById("photoPreview"),
    photoPlaceholder: document.getElementById("photoPlaceholder"),
    removePhotoBtn: document.getElementById("removePhotoBtn"),
    fieldName: document.getElementById("fieldName"),
    fieldRole: document.getElementById("fieldRole"),
    quickRoles: document.getElementById("quickRoles"),
    fieldBirthDate: document.getElementById("fieldBirthDate"),
    fieldAge: document.getElementById("fieldAge"),
    fieldEducation: document.getElementById("fieldEducation"),
    fieldWork: document.getElementById("fieldWork"),
    fieldBio: document.getElementById("fieldBio"),
    fieldIsSelf: document.getElementById("fieldIsSelf"),
    fieldParent1: document.getElementById("fieldParent1"),
    fieldParent2: document.getElementById("fieldParent2"),
    fieldPartner: document.getElementById("fieldPartner"),
    childrenCheckGroup: document.getElementById("childrenCheckGroup"),
    childrenCheckboxes: document.getElementById("childrenCheckboxes"),

    toastContainer: document.getElementById("toastContainer")
  };

  // --- Утилиты ---
  function uid() {
    return "p_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(text) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = text;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = "opacity 0.28s ease, transform 0.28s ease";
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      setTimeout(() => toast.remove(), 300);
    }, 2800);
  }

  function pluralPeople(count) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return `${count} человек`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} человека`;
    return `${count} человек`;
  }

  function getPersonById(id) {
    return state.people.find((p) => p.id === id) || null;
  }

  function getPrimaryTitle(person) {
    const name = (person.name || "").trim();
    const role = (person.role || "").trim();
    if (name) return name;
    if (role) return role;
    return "Родственник";
  }

  function getInitials(person) {
    const title = getPrimaryTitle(person);
    const parts = title.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return title.slice(0, 1).toUpperCase() || "?";
  }

  function parseBirthYearOrDate(raw) {
    if (!raw) return null;
    const trimmed = raw.trim();
    // ДД.ММ.ГГГГ
    const dmy = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (dmy) {
      const d = Number(dmy[1]);
      const m = Number(dmy[2]) - 1;
      const y = Number(dmy[3]);
      const dt = new Date(y, m, d);
      if (!Number.isNaN(dt.getTime())) return { date: dt, exact: true, year: y };
    }
    // ГГГГ-ММ-ДД
    const ymd = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (ymd) {
      const y = Number(ymd[1]);
      const m = Number(ymd[2]) - 1;
      const d = Number(ymd[3]);
      const dt = new Date(y, m, d);
      if (!Number.isNaN(dt.getTime())) return { date: dt, exact: true, year: y };
    }
    // Просто год ГГГГ
    const yearOnly = trimmed.match(/\b(1[789]\d{2}|20\d{2})\b/);
    if (yearOnly) {
      return { date: null, exact: false, year: Number(yearOnly[1]) };
    }
    return null;
  }

  function computeAgeFromBirth(birthDateStr) {
    const parsed = parseBirthYearOrDate(birthDateStr);
    if (!parsed) return "";
    const now = new Date();
    if (parsed.exact && parsed.date) {
      let age = now.getFullYear() - parsed.date.getFullYear();
      const mDiff = now.getMonth() - parsed.date.getMonth();
      if (mDiff < 0 || (mDiff === 0 && now.getDate() < parsed.date.getDate())) {
        age--;
      }
      return age >= 0 && age < 130 ? String(age) : "";
    }
    const approx = now.getFullYear() - parsed.year;
    return approx >= 0 && approx < 130 ? String(approx) : "";
  }

  function formatAgeText(person) {
    const rawAge = (person.age || "").trim() || computeAgeFromBirth(person.birthDate);
    if (!rawAge) return "";
    if (/^\d+$/.test(rawAge)) {
      const n = Number(rawAge);
      const mod10 = n % 10;
      const mod100 = n % 100;
      let word = "лет";
      if (mod10 === 1 && mod100 !== 11) word = "год";
      else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) word = "года";
      return `${n} ${word}`;
    }
    return rawAge;
  }

  function getGenderLabel(gender) {
    if (gender === "female") return "Женский";
    if (gender === "male") return "Мужской";
    return "Не указан";
  }

  function getChildrenOf(personId) {
    return state.people.filter((p) => Array.isArray(p.parentIds) && p.parentIds.includes(personId));
  }

  function createSelfPerson() {
    return {
      id: uid(),
      name: "",
      role: "Я",
      gender: "",
      birthDate: "",
      age: "",
      photo: "",
      education: "",
      work: "",
      bio: "",
      parentIds: [],
      partnerId: null,
      isSelf: true
    };
  }

  // --- Пример семьи (реалистичный, без шаблонных текстов) ---
  function createDemoData() {
    return {
      title: "Семейное дерево",
      people: [
        {
          id: "demo_greatgm",
          name: "",
          role: "Прабабушка",
          gender: "female",
          birthDate: "1929",
          age: "",
          photo: "",
          education: "",
          work: "Пекарь на хлебозаводе",
          bio: "Жила в деревне под Вологдой. Все в семье до сих пор помнят её пироги с черникой.",
          parentIds: [],
          partnerId: null
        },
        {
          id: "demo_gf",
          name: "Николай Васильевич",
          role: "Дедушка",
          gender: "male",
          birthDate: "12.04.1953",
          age: "",
          photo: "",
          education: "Строительный техникум",
          work: "Мастер-строитель",
          bio: "Построил семейную дачу своими руками. Любит рыбалку и старые пластинки.",
          parentIds: [],
          partnerId: "demo_gm"
        },
        {
          id: "demo_gm",
          name: "Татьяна Ивановна",
          role: "Бабушка",
          gender: "female",
          birthDate: "03.09.1955",
          age: "",
          photo: "",
          education: "Педагогический институт",
          work: "Учительница начальных классов",
          bio: "Проработала в школе больше тридцати лет. Собирает семейные фотографии в большие альбомы.",
          parentIds: ["demo_greatgm"],
          partnerId: "demo_gf"
        },
        {
          id: "demo_dad",
          name: "Алексей Николаевич",
          role: "Папа",
          gender: "male",
          birthDate: "21.06.1978",
          age: "",
          photo: "",
          education: "Политехнический университет",
          work: "Инженер-конструктор",
          bio: "Увлекается фотографией и походами на байдарках.",
          parentIds: ["demo_gf", "demo_gm"],
          partnerId: "demo_mom"
        },
        {
          id: "demo_mom",
          name: "Елена Сергеевна",
          role: "Мама",
          gender: "female",
          birthDate: "14.11.1980",
          age: "",
          photo: "",
          education: "Медицинский университет",
          work: "Врач-педиатр",
          bio: "Выращивает дома коллекцию фиалок и отлично играет в шахматы.",
          parentIds: [],
          partnerId: "demo_dad"
        },
        {
          id: "demo_son",
          name: "Артём",
          role: "Я",
          gender: "male",
          birthDate: "08.03.2005",
          age: "",
          photo: "",
          education: "Университет, 3 курс",
          work: "Стажёр-разработчик",
          bio: "Решил собрать историю всей семьи в одном месте.",
          parentIds: ["demo_dad", "demo_mom"],
          partnerId: null,
          isSelf: true
        },
        {
          id: "demo_daughter",
          name: "София",
          role: "Дочь",
          gender: "female",
          birthDate: "19.08.2009",
          age: "",
          photo: "",
          education: "Лицей №4",
          work: "",
          bio: "Занимается рисованием и играет на гитаре.",
          parentIds: ["demo_dad", "demo_mom"],
          partnerId: null
        }
      ]
    };
  }

  // --- Сохранение и загрузка ---
  function sanitizeState(raw) {
    if (!raw || !Array.isArray(raw.people)) return null;
    const ids = new Set(raw.people.map((p) => p && p.id).filter(Boolean));
    const cleanPeople = raw.people
      .filter((p) => p && typeof p.id === "string")
      .map((p) => ({
        id: p.id,
        name: String(p.name || ""),
        role: String(p.role || ""),
        gender: p.gender === "male" || p.gender === "female" ? p.gender : "",
        birthDate: String(p.birthDate || ""),
        age: String(p.age || ""),
        photo: typeof p.photo === "string" ? p.photo : "",
        education: String(p.education || ""),
        work: String(p.work || ""),
        bio: String(p.bio || ""),
        parentIds: Array.isArray(p.parentIds)
          ? p.parentIds.filter((pid) => pid !== p.id && ids.has(pid)).slice(0, 2)
          : [],
        partnerId: p.partnerId && p.partnerId !== p.id && ids.has(p.partnerId) ? p.partnerId : null,
        isSelf: Boolean(p.isSelf)
      }));

    // Симметрия супружеских связей
    const byId = new Map(cleanPeople.map((p) => [p.id, p]));
    cleanPeople.forEach((p) => {
      if (p.partnerId) {
        const partner = byId.get(p.partnerId);
        if (!partner) {
          p.partnerId = null;
        } else if (partner.partnerId !== p.id) {
          partner.partnerId = p.id;
        }
      }
    });

    return {
      title: String(raw.title || "Семейное дерево").slice(0, 48) || "Семейное дерево",
      people: cleanPeople
    };
  }

  function treeUid() {
    return "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function isDemoMode() {
    return workspace.activeTreeId === DEMO_TREE_ID;
  }

  function ensureDemoTree() {
    if (!demoTree) {
      const data = createDemoData();
      demoTree = { id: DEMO_TREE_ID, title: "Пример дерева", people: data.people };
    }
    return demoTree;
  }

  function syncActiveState() {
    if (isDemoMode()) {
      state = ensureDemoTree();
      return;
    }
    let found = workspace.trees.find((t) => t.id === workspace.activeTreeId);
    if (!found) {
      found = workspace.trees[0];
      workspace.activeTreeId = found.id;
    }
    workspace.lastUserTreeId = found.id;
    state = found;
  }

  function saveToLocalStorage() {
    if (isDemoMode()) {
      el.saveStatus.textContent = "Образец";
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
      el.saveStatus.textContent = "Сохранено";
      el.saveStatus.style.opacity = "1";
    } catch (err) {
      el.saveStatus.textContent = "Память заполнена (скачайте .json)";
      showToast("Фотографии занимают много места — сохраните копию в файл .json");
    }
  }

  function encodeShareString(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeShareString(token) {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((token.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  }

  function loadInitialState() {
    // 1. Загружаем сохранённый список деревьев (или мигрируем с прошлых версий)
    let loadedWorkspace = false;
    try {
      const rawV3 = localStorage.getItem(STORAGE_KEY);
      if (rawV3) {
        const parsed = JSON.parse(rawV3);
        if (parsed && Array.isArray(parsed.trees) && parsed.trees.length > 0) {
          const cleanTrees = parsed.trees
            .map((t) => {
              const clean = sanitizeState(t);
              if (!clean) return null;
              return { id: String(t.id || treeUid()), title: clean.title, people: clean.people };
            })
            .filter(Boolean);
          if (cleanTrees.length > 0) {
            const firstId = cleanTrees[0].id;
            const lastId = cleanTrees.some((t) => t.id === parsed.lastUserTreeId) ? parsed.lastUserTreeId : firstId;
            const activeId =
              parsed.activeTreeId === DEMO_TREE_ID || cleanTrees.some((t) => t.id === parsed.activeTreeId)
                ? parsed.activeTreeId
                : lastId;
            workspace = { activeTreeId: activeId, lastUserTreeId: lastId, trees: cleanTrees };
            loadedWorkspace = true;
          }
        }
      }

      if (!loadedWorkspace) {
        const rawV2 = localStorage.getItem(V2_STORAGE_KEY);
        if (rawV2) {
          const cleanV2 = sanitizeState(JSON.parse(rawV2));
          if (cleanV2) {
            const tid = treeUid();
            workspace = {
              activeTreeId: tid,
              lastUserTreeId: tid,
              trees: [{ id: tid, title: cleanV2.title, people: cleanV2.people }]
            };
            loadedWorkspace = true;
          }
        }
      }

      if (!loadedWorkspace) {
        const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
          const cleanLegacy = sanitizeState(JSON.parse(legacy));
          const hasCustomPeople =
            cleanLegacy && cleanLegacy.people.some((p) => !String(p.id).startsWith("demo_"));
          if (hasCustomPeople) {
            const tid = treeUid();
            workspace = {
              activeTreeId: tid,
              lastUserTreeId: tid,
              trees: [{ id: tid, title: cleanLegacy.title, people: cleanLegacy.people }]
            };
            loadedWorkspace = true;
          }
        }
      }
    } catch (_) {
      // Игнорируем ошибку чтения
    }

    if (!loadedWorkspace) {
      const tid = treeUid();
      workspace = {
        activeTreeId: tid,
        lastUserTreeId: tid,
        trees: [{ id: tid, title: "Семейное дерево", people: [createSelfPerson()] }]
      };
    } else {
      // Если дерево пустое после прошлой версии — поставим стартовую карточку «Я»
      workspace.trees.forEach((t) => {
        if (t.people.length === 0) {
          t.people.push(createSelfPerson());
        }
      });
    }

    // 2. Проверяем ссылку (#tree=...) — добавляем как отдельное дерево и открываем
    const hash = window.location.hash || "";
    if (hash.startsWith("#tree=")) {
      try {
        const parsed = decodeShareString(hash.slice(6));
        const clean = sanitizeState(parsed);
        if (clean) {
          const newId = treeUid();
          // Если единственное дерево пустое, заменим его, иначе добавим рядом
          if (workspace.trees.length === 1 && workspace.trees[0].people.length === 0) {
            workspace.trees[0] = { id: workspace.trees[0].id, title: clean.title, people: clean.people };
            workspace.activeTreeId = workspace.trees[0].id;
            workspace.lastUserTreeId = workspace.trees[0].id;
          } else {
            workspace.trees.push({ id: newId, title: clean.title, people: clean.people });
            workspace.activeTreeId = newId;
            workspace.lastUserTreeId = newId;
          }
          history.replaceState(null, "", window.location.pathname + window.location.search);
          showToast("Дерево загружено по ссылке");
        }
      } catch (_) {
        // Игнорируем повреждённый хэш
      }
    }

    syncActiveState();
    if (!isDemoMode()) saveToLocalStorage();
  }

  // --- Сжатие загружаемых фотографий ---
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read error"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("image error"));
        img.onload = () => {
          const maxSide = 320;
          let { width, height } = img;
          if (width > maxSide || height > maxSide) {
            if (width >= height) {
              height = Math.round((height / width) * maxSide);
              width = maxSide;
            } else {
              width = Math.round((width / height) * maxSide);
              height = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // --- Движок раскладки дерева ---
  function computeTreeLayout(people) {
    const positions = new Map();
    const edges = [];
    if (people.length === 0) {
      return { positions, edges, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 }, unlinkedHeaderPos: null };
    }

    const byId = new Map(people.map((p) => [p.id, p]));
    const adj = new Map(people.map((p) => [p.id, new Set()]));

    people.forEach((p) => {
      if (p.partnerId && byId.has(p.partnerId)) {
        adj.get(p.id).add(p.partnerId);
        adj.get(p.partnerId).add(p.id);
      }
      (p.parentIds || []).forEach((pid) => {
        if (byId.has(pid)) {
          adj.get(p.id).add(pid);
          adj.get(pid).add(p.id);
        }
      });
    });

    // Находим компоненты связности
    const visited = new Set();
    const components = [];
    people.forEach((p) => {
      if (visited.has(p.id)) return;
      const comp = [];
      const queue = [p.id];
      visited.add(p.id);
      while (queue.length) {
        const cur = queue.shift();
        comp.push(cur);
        adj.get(cur).forEach((nb) => {
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        });
      }
      components.push(comp);
    });

    const connectedComps = components.filter((c) => c.length > 1);
    const singletons = components.filter((c) => c.length === 1).map((c) => c[0]);

    // Если вообще нет связей, но есть люди — выстраиваем всех в красивый ряд
    if (connectedComps.length === 0 && singletons.length > 0) {
      const cols = Math.min(4, singletons.length);
      singletons.forEach((id, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rowCount = Math.min(cols, singletons.length - row * cols);
        const rowWidth = rowCount * CARD_W + (rowCount - 1) * UNIT_GAP;
        const x = -rowWidth / 2 + col * (CARD_W + UNIT_GAP);
        const y = row * (CARD_H + 64);
        positions.set(id, { x, y, gen: row });
      });
      return finalizeBounds(positions, edges, null);
    }

    // Сортируем связанные ветки по размеру (главная ветка первая)
    connectedComps.sort((a, b) => b.length - a.length);

    let compOffsetX = 0;

    connectedComps.forEach((compIds, compIdx) => {
      const compSet = new Set(compIds);
      const gen = new Map();
      gen.set(compIds[0], 0);

      // Вычисляем поколения ограничением parent -> child и partner == partner
      for (let iter = 0; iter < compIds.length * 4; iter++) {
        let changed = false;
        compIds.forEach((id) => {
          const p = byId.get(id);
          if (p.partnerId && compSet.has(p.partnerId)) {
            if (gen.has(id) && !gen.has(p.partnerId)) {
              gen.set(p.partnerId, gen.get(id));
              changed = true;
            } else if (!gen.has(id) && gen.has(p.partnerId)) {
              gen.set(id, gen.get(p.partnerId));
              changed = true;
            }
          }
          (p.parentIds || []).forEach((pid) => {
            if (!compSet.has(pid)) return;
            if (gen.has(pid) && (!gen.has(id) || gen.get(id) < gen.get(pid) + 1)) {
              gen.set(id, gen.get(pid) + 1);
              changed = true;
            } else if (gen.has(id) && !gen.has(pid)) {
              gen.set(pid, gen.get(id) - 1);
              changed = true;
            }
          });
        });
        if (!changed) break;
      }

      let minG = Infinity;
      let maxG = -Infinity;
      compIds.forEach((id) => {
        const g = gen.get(id) ?? 0;
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
      });
      compIds.forEach((id) => gen.set(id, (gen.get(id) ?? 0) - minG));
      const numGens = maxG - minG + 1;

      // Группируем по поколениям в юниты (пара или одиночный человек)
      const genUnits = Array.from({ length: numGens }, () => []);
      const placedInUnit = new Set();

      compIds.forEach((id) => {
        if (placedInUnit.has(id)) return;
        const p = byId.get(id);
        const g = gen.get(id);
        if (p.partnerId && compSet.has(p.partnerId) && !placedInUnit.has(p.partnerId) && gen.get(p.partnerId) === g) {
          const partner = byId.get(p.partnerId);
          // Мужчина слева, женщина справа (или сохраняем порядок), чтобы пары выглядели опрятно
          let members = [p, partner];
          if (p.gender === "female" && partner.gender === "male") {
            members = [partner, p];
          }
          placedInUnit.add(p.id);
          placedInUnit.add(partner.id);
          genUnits[g].push({
            members: members.map((m) => m.id),
            width: CARD_W * 2 + COUPLE_GAP,
            x: 0
          });
        } else {
          placedInUnit.add(id);
          genUnits[g].push({
            members: [id],
            width: CARD_W,
            x: 0
          });
        }
      });

      const unitCenter = (u) => u.x + u.width / 2;
      const memberCenterX = (id, tempPos) => {
        const u = tempPos.get(id);
        return u ? u.cx : null;
      };

      const tempPos = new Map(); // id -> { cx }
      const syncTempPos = () => {
        genUnits.forEach((units) => {
          units.forEach((u) => {
            if (u.members.length === 2) {
              tempPos.set(u.members[0], { cx: u.x + CARD_W / 2 });
              tempPos.set(u.members[1], { cx: u.x + CARD_W + COUPLE_GAP + CARD_W / 2 });
            } else {
              tempPos.set(u.members[0], { cx: u.x + CARD_W / 2 });
            }
          });
        });
      };

      const layoutRowFromTargets = (units, targets) => {
        units.forEach((u, idx) => {
          u._target = targets[idx];
        });
        units.sort((a, b) => a._target - b._target);
        // Расставляем вокруг целевых центров без наложений
        units.forEach((u) => {
          u.x = u._target - u.width / 2;
        });
        for (let i = 1; i < units.length; i++) {
          const minX = units[i - 1].x + units[i - 1].width + UNIT_GAP;
          if (units[i].x < minX) {
            units[i].x = minX;
          }
        }
        // Слегка подтягиваем обратно влево к центру масс
        if (units.length > 0) {
          const avgShift =
            units.reduce((acc, u) => acc + (u._target - unitCenter(u)), 0) / units.length;
          // Сдвигаем аккуратно, не нарушая зазоры
          const testX = units.map((u) => u.x + avgShift);
          let ok = true;
          for (let i = 1; i < testX.length; i++) {
            if (testX[i] < testX[i - 1] + units[i - 1].width + UNIT_GAP - 0.1) ok = false;
          }
          if (ok) units.forEach((u, i) => (u.x = testX[i]));
        }
      };

      // Начальная расстановка каждого ряда
      genUnits.forEach((units) => {
        let curX = 0;
        units.forEach((u) => {
          u.x = curX;
          curX += u.width + UNIT_GAP;
        });
      });
      syncTempPos();

      const getUnitParentTarget = (u) => {
        const parentXs = [];
        u.members.forEach((mid) => {
          const p = byId.get(mid);
          (p.parentIds || []).forEach((pid) => {
            const cx = memberCenterX(pid, tempPos);
            if (cx !== null) parentXs.push(cx);
          });
        });
        return parentXs.length > 0 ? parentXs.reduce((s, v) => s + v, 0) / parentXs.length : null;
      };

      const getUnitChildTarget = (u) => {
        const childXs = [];
        u.members.forEach((mid) => {
          compIds.forEach((cid) => {
            const ch = byId.get(cid);
            if ((ch.parentIds || []).includes(mid)) {
              const cx = memberCenterX(cid, tempPos);
              if (cx !== null) childXs.push(cx);
            }
          });
        });
        return childXs.length > 0 ? childXs.reduce((s, v) => s + v, 0) / childXs.length : null;
      };

      const orientCouplesInRow = (units) => {
        const avgParentXForMember = (mid) => {
          const p = byId.get(mid);
          const xs = (p.parentIds || []).map((pid) => memberCenterX(pid, tempPos)).filter((v) => v !== null);
          return xs.length > 0 ? xs.reduce((s, v) => s + v, 0) / xs.length : null;
        };

        units.forEach((u) => {
          if (u.members.length !== 2) return;
          const x0 = avgParentXForMember(u.members[0]);
          const x1 = avgParentXForMember(u.members[1]);
          if (x0 !== null && x1 !== null) {
            if (x0 > x1 + 1) u.members = [u.members[1], u.members[0]];
          } else if (x0 !== null && x1 === null) {
            // Если родители есть только у левого супруга, ставим его на сторону ближе к его родителям
            if (x0 > unitCenter(u) + 40) u.members = [u.members[1], u.members[0]];
          } else if (x1 !== null && x0 === null) {
            if (x1 < unitCenter(u) - 40) u.members = [u.members[1], u.members[0]];
          }
        });
      };

      // Несколько итераций сглаживания (сверху вниз и снизу вверх)
      for (let pass = 0; pass < 5; pass++) {
        // Сверху вниз: ориентируемся на родителей
        for (let g = 1; g < numGens; g++) {
          const units = genUnits[g];
          orientCouplesInRow(units);
          const targets = units.map((u, idx) => {
            const pt = getUnitParentTarget(u);
            if (pt !== null) return pt;
            const ct = getUnitChildTarget(u);
            return ct !== null ? ct : unitCenter(u) + idx * 0.01;
          });
          layoutRowFromTargets(units, targets);
          syncTempPos();
        }

        // Снизу вверх: центрируем родителей над их детьми, сохраняя привязку к родителям сверху
        for (let g = numGens - 2; g >= 0; g--) {
          const units = genUnits[g];
          const targets = units.map((u, idx) => {
            const ct = getUnitChildTarget(u);
            const pt = getUnitParentTarget(u);
            if (ct !== null && pt !== null) return ct * 0.65 + pt * 0.35;
            if (ct !== null) return ct;
            if (pt !== null) return pt;
            return unitCenter(u) + idx * 0.01;
          });
          layoutRowFromTargets(units, targets);
          syncTempPos();
        }
      }

      // Финальный проход сверху вниз, чтобы дети без собственных детей не отрывались от своих родителей
      for (let g = 1; g < numGens; g++) {
        const units = genUnits[g];
        orientCouplesInRow(units);
        const targets = units.map((u, idx) => {
          const pt = getUnitParentTarget(u);
          const ct = getUnitChildTarget(u);
          if (pt !== null && ct !== null) return pt * 0.72 + ct * 0.28;
          if (pt !== null) return pt;
          if (ct !== null) return ct;
          return unitCenter(u) + idx * 0.01;
        });
        layoutRowFromTargets(units, targets);
        syncTempPos();
      }

      // Оптимизация перестановок (2-opt): минимизируем пересечения линий и длину перекладин
      const unitOfMember = new Map();
      const refreshUnitLookup = () => {
        genUnits.forEach((units) => units.forEach((u) => u.members.forEach((m) => unitOfMember.set(m, u))));
      };
      refreshUnitLookup();

      const packRowInOrder = (units) => {
        const targets = units.map((u) => {
          const pt = getUnitParentTarget(u);
          const ct = getUnitChildTarget(u);
          if (pt !== null && ct !== null) return (pt + ct) / 2;
          if (pt !== null) return pt;
          if (ct !== null) return ct;
          return unitCenter(u);
        });
        units.forEach((u, idx) => {
          u.x = targets[idx] - u.width / 2;
        });
        for (let i = 1; i < units.length; i++) {
          const minX = units[i - 1].x + units[i - 1].width + UNIT_GAP;
          if (units[i].x < minX) units[i].x = minX;
        }
        if (units.length > 0) {
          const avgShift =
            units.reduce((acc, u, idx) => acc + (targets[idx] - unitCenter(u)), 0) / units.length;
          const testX = units.map((u) => u.x + avgShift);
          let ok = true;
          for (let i = 1; i < testX.length; i++) {
            if (testX[i] < testX[i - 1] + units[i - 1].width + UNIT_GAP - 0.1) ok = false;
          }
          if (ok) units.forEach((u, i) => (u.x = testX[i]));
        }
      };

      const scoreComponentLayout = () => {
        let crossings = 0;
        let span = 0;
        const segmentsByGen = Array.from({ length: numGens }, () => []);

        compIds.forEach((cid) => {
          const ch = byId.get(cid);
          const validParents = (ch.parentIds || []).filter((pid) => compSet.has(pid));
          if (validParents.length === 0) return;
          const p0 = validParents[0];
          const pg = gen.get(p0);
          const cg = gen.get(cid);
          if (pg === undefined || cg === undefined) return;
          const pUnit = unitOfMember.get(p0);
          let px = memberCenterX(p0, tempPos);
          if (validParents.length === 2) {
            const p1 = validParents[1];
            const px1 = memberCenterX(p1, tempPos);
            if (px !== null && px1 !== null) px = (px + px1) / 2;
          }
          const cx = memberCenterX(cid, tempPos);
          if (px === null || cx === null) return;
          span += Math.abs(px - cx);
          if (cg === pg + 1) {
            segmentsByGen[pg].push({ px, cx, pKey: [...validParents].sort().join("_"), pUnit });
          }
        });

        segmentsByGen.forEach((segs) => {
          for (let i = 0; i < segs.length; i++) {
            for (let j = i + 1; j < segs.length; j++) {
              const a = segs[i];
              const b = segs[j];
              if (a.pKey === b.pKey) continue;
              if ((a.px < b.px - 1 && a.cx > b.cx + 1) || (a.px > b.px + 1 && a.cx < b.cx - 1)) {
                crossings += 1;
              }
            }
          }
        });

        return { crossings, span };
      };

      const isBetterScore = (cand, cur) =>
        cand.crossings < cur.crossings || (cand.crossings === cur.crossings && cand.span < cur.span - 4);

      const snapshotGenUnits = () =>
        genUnits.map((units) => ({
          order: [...units],
          xs: units.map((u) => u.x),
          members: units.map((u) => [...u.members])
        }));

      const restoreGenUnits = (snap) => {
        snap.forEach((s, g) => {
          genUnits[g] = [...s.order];
          genUnits[g].forEach((u, k) => {
            u.x = s.xs[k];
            u.members = [...s.members[k]];
          });
        });
        syncTempPos();
      };

      const cascadeDownFrom = (startG) => {
        for (let gg = startG + 1; gg < numGens; gg++) {
          const uList = genUnits[gg];
          orientCouplesInRow(uList);
          const targets = uList.map((u, idx) => {
            const pt = getUnitParentTarget(u);
            if (pt !== null) return pt;
            const ct = getUnitChildTarget(u);
            return ct !== null ? ct : unitCenter(u) + idx * 0.01;
          });
          layoutRowFromTargets(uList, targets);
          syncTempPos();
        }
      };

      let bestScore = scoreComponentLayout();
      for (let round = 0; round < 3; round++) {
        let improved = false;
        for (let g = 0; g < numGens; g++) {
          // Пробуем разворот пар (муж/жена)
          for (let i = 0; i < genUnits[g].length; i++) {
            const u = genUnits[g][i];
            if (u.members.length !== 2) continue;
            const snap = snapshotGenUnits();
            u.members = [u.members[1], u.members[0]];
            syncTempPos();
            cascadeDownFrom(g);
            const candScore = scoreComponentLayout();
            if (isBetterScore(candScore, bestScore)) {
              bestScore = candScore;
              improved = true;
            } else {
              restoreGenUnits(snap);
            }
          }

          // Пробуем перенести каждый юнит на любую позицию в ряду (с каскадным пересчётом нижних поколений)
          const rowLen = genUnits[g].length;
          if (rowLen <= 10) {
            for (let i = 0; i < rowLen; i++) {
              for (let j = 0; j < rowLen; j++) {
                if (i === j) continue;
                const snap = snapshotGenUnits();
                const moved = genUnits[g].splice(i, 1)[0];
                genUnits[g].splice(j, 0, moved);
                packRowInOrder(genUnits[g]);
                syncTempPos();
                cascadeDownFrom(g);
                const candScore = scoreComponentLayout();
                if (isBetterScore(candScore, bestScore)) {
                  bestScore = candScore;
                  improved = true;
                  break;
                } else {
                  restoreGenUnits(snap);
                }
              }
            }
          }
        }
        if (!improved) break;
      }

      // Финальное мягкое выравнивание без изменения найденного порядка
      for (let pass = 0; pass < 2; pass++) {
        for (let g = 0; g < numGens; g++) {
          packRowInOrder(genUnits[g]);
          syncTempPos();
        }
      }

      // Нормализуем ширину компоненты
      let cMinX = Infinity;
      let cMaxX = -Infinity;
      genUnits.forEach((units) => {
        units.forEach((u) => {
          if (u.x < cMinX) cMinX = u.x;
          if (u.x + u.width > cMaxX) cMaxX = u.x + u.width;
        });
      });

      const shiftX = compIdx === 0 ? -((cMinX + cMaxX) / 2) : compOffsetX - cMinX;

      const flipped = treeDirection === "fromSelf";
      genUnits.forEach((units, g) => {
        const visualRow = flipped ? numGens - 1 - g : g;
        const y = visualRow * (CARD_H + LEVEL_GAP);
        units.forEach((u) => {
          const ux = u.x + shiftX;
          if (u.members.length === 2) {
            positions.set(u.members[0], { x: ux, y, gen: g });
            positions.set(u.members[1], { x: ux + CARD_W + COUPLE_GAP, y, gen: g });
          } else {
            positions.set(u.members[0], { x: ux, y, gen: g });
          }
        });
      });

      compOffsetX = (cMaxX + shiftX) + 120;
    });

    // Размещаем одиночных несвязанных людей (если есть) аккуратно снизу от основной ветки
    let unlinkedHeaderPos = null;
    if (singletons.length > 0) {
      let mainMaxY = 0;
      positions.forEach((pos) => {
        if (pos.y + CARD_H > mainMaxY) mainMaxY = pos.y + CARD_H;
      });
      const startY = mainMaxY + 135;
      unlinkedHeaderPos = { x: 0, y: startY - 58 };
      const cols = Math.min(4, singletons.length);
      singletons.forEach((id, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rowCount = Math.min(cols, singletons.length - row * cols);
        const rowWidth = rowCount * CARD_W + (rowCount - 1) * UNIT_GAP;
        const x = -rowWidth / 2 + col * (CARD_W + UNIT_GAP);
        const y = startY + row * (CARD_H + 56);
        positions.set(id, { x, y, gen: 99 });
      });
    }

    // Формируем линии связей
    const partnerPairsDone = new Set();
    people.forEach((p) => {
      if (p.partnerId && positions.has(p.id) && positions.has(p.partnerId)) {
        const key = [p.id, p.partnerId].sort().join("__");
        if (!partnerPairsDone.has(key)) {
          partnerPairsDone.add(key);
          edges.push({ type: "partner", from: p.id, to: p.partnerId });
        }
      }
    });

    // Группируем детей по родительскому ключу, чтобы ветки выходили из общей точки пары
    const childGroups = new Map();
    people.forEach((p) => {
      const validParents = (p.parentIds || []).filter((pid) => positions.has(pid));
      if (validParents.length === 0) return;
      const key = [...validParents].sort().join("__");
      if (!childGroups.has(key)) {
        childGroups.set(key, { parentIds: validParents, childIds: [] });
      }
      childGroups.get(key).childIds.push(p.id);
    });

    childGroups.forEach((grp) => {
      edges.push({
        type: "family-branch",
        parentIds: grp.parentIds,
        childIds: grp.childIds
      });
    });

    return finalizeBounds(positions, edges, unlinkedHeaderPos);
  }

  function finalizeBounds(positions, edges, unlinkedHeaderPos) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    positions.forEach((pos) => {
      if (pos.x < minX) minX = pos.x;
      if (pos.y < minY) minY = pos.y;
      if (pos.x + CARD_W > maxX) maxX = pos.x + CARD_W;
      if (pos.y + CARD_H > maxY) maxY = pos.y + CARD_H;
    });
    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = 0;
      maxY = 0;
    }
    return {
      positions,
      edges,
      bounds: { minX, minY, maxX, maxY },
      unlinkedHeaderPos
    };
  }

  // --- Рендеринг дерева ---
  function renderAvatarHtml(person) {
    if (person.photo) {
      return `<img src="${escapeHtml(person.photo)}" alt="${escapeHtml(getPrimaryTitle(person))}" />`;
    }
    return escapeHtml(getInitials(person));
  }

  function getCardMetaLines(person) {
    const lines = [];
    const ageStr = formatAgeText(person);
    const datePart = (person.birthDate || "").trim();
    if (datePart && ageStr) {
      lines.push(`${datePart} · ${ageStr}`);
    } else if (datePart) {
      lines.push(`Род. ${datePart}`);
    } else if (ageStr) {
      lines.push(`Возраст: ${ageStr}`);
    }
    if ((person.work || "").trim()) {
      lines.push(person.work.trim());
    } else if ((person.education || "").trim()) {
      lines.push(person.education.trim());
    }
    return lines.slice(0, 2);
  }

  function getRelatedIdSet(centerId) {
    if (!centerId) return null;
    const p = getPersonById(centerId);
    if (!p) return null;
    const set = new Set([centerId]);
    if (p.partnerId) set.add(p.partnerId);
    (p.parentIds || []).forEach((pid) => set.add(pid));
    getChildrenOf(centerId).forEach((c) => set.add(c.id));
    return set;
  }

  function getSelfBloodlineSet() {
    const self = state.people.find((p) => p.isSelf);
    if (!self) return new Set();
    const set = new Set([self.id]);
    if (self.partnerId) set.add(self.partnerId);
    const up = [...(self.parentIds || [])];
    while (up.length) {
      const id = up.shift();
      if (set.has(id)) continue;
      set.add(id);
      const p = getPersonById(id);
      if (p && p.parentIds) up.push(...p.parentIds);
    }
    const down = getChildrenOf(self.id).map((c) => c.id);
    while (down.length) {
      const id = down.shift();
      if (set.has(id)) continue;
      set.add(id);
      getChildrenOf(id).forEach((c) => down.push(c.id));
    }
    return set;
  }

  function getFamilyBranchGeometry(edge, positions, nodeHeights = null) {
    const flipped = treeDirection === "fromSelf";
    const getH = (id) => (nodeHeights && nodeHeights.get(id)) || CARD_H;
    const childPositions = edge.childIds.map((cid) => ({ id: cid, pos: positions.get(cid) })).filter((c) => c.pos);
    if (childPositions.length === 0) return null;

    let startX;
    let startY;
    let clearanceY;

    if (edge.parentIds.length === 2) {
      const p1 = positions.get(edge.parentIds[0]);
      const p2 = positions.get(edge.parentIds[1]);
      if (p1 && p2) {
        const h1 = getH(edge.parentIds[0]);
        const h2 = getH(edge.parentIds[1]);
        const p1Obj = getPersonById(edge.parentIds[0]);
        const arePartners = p1Obj && p1Obj.partnerId === edge.parentIds[1] && Math.abs(p1.y - p2.y) < 10;
        if (arePartners) {
          const left = p1.x <= p2.x ? p1 : p2;
          const right = p1.x <= p2.x ? p2 : p1;
          const leftH = p1.x <= p2.x ? h1 : h2;
          const rightH = p1.x <= p2.x ? h2 : h1;
          const maxParentH = Math.max(leftH, rightH);
          startX = (left.x + CARD_W + right.x) / 2;
          startY = left.y + Math.min(leftH, rightH) / 2;
          clearanceY = flipped ? left.y - LEVEL_GAP * 0.38 : left.y + maxParentH + LEVEL_GAP * 0.38;
        } else {
          startX = (p1.x + CARD_W / 2 + p2.x + CARD_W / 2) / 2;
          startY = flipped ? Math.min(p1.y, p2.y) : Math.max(p1.y + h1, p2.y + h2);
          clearanceY = flipped ? startY - LEVEL_GAP * 0.38 : startY + LEVEL_GAP * 0.38;
        }
      }
    }
    if (startX === undefined) {
      const p1 = positions.get(edge.parentIds[0]);
      if (!p1) return null;
      const h1 = getH(edge.parentIds[0]);
      startX = p1.x + CARD_W / 2;
      startY = flipped ? p1.y : p1.y + h1;
      clearanceY = flipped ? startY - LEVEL_GAP * 0.38 : startY + LEVEL_GAP * 0.38;
    }

    const childAnchors = childPositions.map((c) => ({
      id: c.id,
      x: c.pos.x + CARD_W / 2,
      y: flipped ? c.pos.y + getH(c.id) : c.pos.y
    }));

    const childTargetYs = childAnchors.map((a) => (flipped ? a.y + LEVEL_GAP * 0.42 : a.y - LEVEL_GAP * 0.42));
    const barY = flipped
      ? Math.min(clearanceY, ...childTargetYs)
      : Math.max(clearanceY, ...childTargetYs);

    return { flipped, startX, startY, barY, clearanceY, childTargetYs, childAnchors };
  }

  function computeAllBranchGeometries(edges, positions, nodeHeights = null) {
    const geoms = new Map();
    const bands = new Map();

    edges.forEach((edge, idx) => {
      if (edge.type !== "family-branch") return;
      const geom = getFamilyBranchGeometry(edge, positions, nodeHeights);
      if (!geom) return;
      const xs = [geom.startX, ...geom.childAnchors.map((a) => a.x)];
      geom.minX = Math.min(...xs);
      geom.maxX = Math.max(...xs);
      geoms.set(idx, geom);

      if (geom.maxX - geom.minX >= 2) {
        const bandKey = positions.get(edge.parentIds[0])?.gen ?? 0;
        if (!bands.has(bandKey)) bands.set(bandKey, []);
        bands.get(bandKey).push(geom);
      }
    });

    // Разводим горизонтальные перекладины разных семей по высоте, чтобы они никогда не сливались в одну линию
    bands.forEach((list) => {
      if (list.length <= 1) return;
      list.sort((a, b) => a.minX - b.minX || a.maxX - b.maxX);
      const laneIntervals = [];
      list.forEach((geom) => {
        let placedLane = -1;
        for (let l = 0; l < laneIntervals.length; l++) {
          const overlaps = laneIntervals[l].some(
            (iv) => !(geom.maxX + 18 < iv.minX || geom.minX - 18 > iv.maxX)
          );
          if (!overlaps) {
            placedLane = l;
            laneIntervals[l].push({ minX: geom.minX, maxX: geom.maxX });
            break;
          }
        }
        if (placedLane === -1) {
          placedLane = laneIntervals.length;
          laneIntervals.push([{ minX: geom.minX, maxX: geom.maxX }]);
        }
        geom._lane = placedLane;
      });

      const totalLanes = laneIntervals.length;
      if (totalLanes > 1) {
        const step = Math.min(24, 48 / (totalLanes - 1));
        list.forEach((geom) => {
          geom.barY += (geom._lane - (totalLanes - 1) / 2) * step;
        });
      }

      if (list.length >= 2) {
        const BRANCH_PALETTE = ["#4F6D57", "#A46243", "#4A728D", "#8B586F", "#7E6F44"];
        list.forEach((geom, idx) => {
          geom.branchColor = BRANCH_PALETTE[idx % BRANCH_PALETTE.length];
        });

        // Если вертикальный ствол одной ветки попадает точно на спуск к ребёнку другой ветки — сдвигаем ствол чуть в сторону
        list.forEach((geom) => {
          geom.trunkX = geom.startX;
          const otherChildXs = [];
          list.forEach((other) => {
            if (other !== geom) {
              other.childAnchors.forEach((a) => otherChildXs.push(a.x));
            }
          });
          if (otherChildXs.some((cx) => Math.abs(cx - geom.trunkX) < 8)) {
            const candidateRight = geom.startX + 14;
            const candidateLeft = geom.startX - 14;
            const freeRight = !otherChildXs.some((cx) => Math.abs(cx - candidateRight) < 8);
            geom.trunkX = freeRight ? candidateRight : candidateLeft;
          }
        });
      }
    });

    return geoms;
  }

  function buildBranchPathD(geom) {
    const { flipped, startX, startY, barY, minX, maxX, childAnchors } = geom;
    const trunkX = geom.trunkX !== undefined ? geom.trunkX : startX;
    const arrowStopOffset = flipped ? 7 : -7;
    if (childAnchors.length === 1 && Math.abs(childAnchors[0].x - startX) < 1 && Math.abs(trunkX - startX) < 1) {
      return `M ${startX} ${startY} L ${startX} ${childAnchors[0].y + arrowStopOffset}`;
    }

    const dir = flipped ? -1 : 1;
    const xsAll = [trunkX, ...childAnchors.map((a) => a.x)];
    const hMin = Math.min(...xsAll);
    const hMax = Math.max(...xsAll);
    const r = Math.min(7, Math.max(0, (hMax - hMin) / 4));
    const parts = [];

    // Вертикальный ствол от родителей к перекладине (при необходимости с мягким отводом в сторону)
    if (Math.abs(trunkX - startX) > 0.5) {
      const jogY = startY + dir * 16;
      parts.push(`M ${startX} ${startY} L ${startX} ${jogY} L ${trunkX} ${jogY} L ${trunkX} ${barY}`);
    } else {
      parts.push(`M ${startX} ${startY} L ${startX} ${barY}`);
    }

    // Горизонтальная перекладина и скруглённые спуски к детям
    if (hMax - hMin > 0.5) {
      const leftDrop = childAnchors.find((a) => Math.abs(a.x - hMin) < 0.5);
      const rightDrop = childAnchors.find((a) => Math.abs(a.x - hMax) < 0.5);
      const hStart = leftDrop && r > 1 ? hMin + r : hMin - 1.1;
      const hEnd = rightDrop && r > 1 ? hMax - r : hMax + 1.1;
      parts.push(`M ${hStart} ${barY} L ${hEnd} ${barY}`);

      childAnchors.forEach((a) => {
        const endY = a.y + arrowStopOffset;
        if (leftDrop && a === leftDrop && r > 1) {
          parts.push(`M ${a.x + r} ${barY} Q ${a.x} ${barY} ${a.x} ${barY + dir * r} L ${a.x} ${endY}`);
        } else if (rightDrop && a === rightDrop && r > 1) {
          parts.push(`M ${a.x - r} ${barY} Q ${a.x} ${barY} ${a.x} ${barY + dir * r} L ${a.x} ${endY}`);
        } else {
          parts.push(`M ${a.x} ${barY} L ${a.x} ${endY}`);
        }
      });
    } else {
      childAnchors.forEach((a) => {
        parts.push(`M ${a.x} ${barY} L ${a.x} ${a.y + arrowStopOffset}`);
      });
    }

    return parts.join(" ");
  }

  function renderTree() {
    const hasPeople = state.people.length > 0;
    el.emptyState.hidden = hasPeople;
    el.nodesLayer.innerHTML = "";
    el.connectorsSvg.innerHTML = "";
    el.canvasWorld.classList.toggle("is-labels-hidden", labelsHidden);

    layoutResult = computeTreeLayout(state.people);
    const { positions, edges, unlinkedHeaderPos } = layoutResult;

    if (!hasPeople) return;

    const query = searchQuery.trim().toLowerCase();
    const activeFocusId = hoveredId || selectedId;
    const relatedSet = getRelatedIdSet(activeFocusId);
    const bloodlineSet = getSelfBloodlineSet();

    // Заголовок для несвязанных людей (если есть)
    if (unlinkedHeaderPos) {
      const badge = document.createElement("div");
      badge.className = "section-badge";
      badge.textContent = "Пока без связей в древе";
      badge.style.left = `${unlinkedHeaderPos.x}px`;
      badge.style.top = `${unlinkedHeaderPos.y}px`;
      badge.style.transform = "translateX(-50%)";
      el.nodesLayer.appendChild(badge);
    }

    // Сначала рендерим карточки узлов, чтобы знать их точную высоту для линий и стрелок
    const nodeHeights = new Map();
    const showSoleQuick = state.people.length <= 2;
    state.people.forEach((person) => {
      const pos = positions.get(person.id);
      if (!pos) return;

      const card = document.createElement("div");
      const genderClass =
        person.gender === "female"
          ? "person-node--female"
          : person.gender === "male"
          ? "person-node--male"
          : "";
      card.className = `person-node ${genderClass}`;
      card.dataset.id = person.id;
      card.style.left = `${pos.x}px`;
      card.style.top = `${pos.y}px`;

      if (person.isSelf) card.classList.add("is-self");
      if (showSoleQuick && (person.isSelf || state.people.length === 1)) card.classList.add("is-sole");
      if (selectedId === person.id) card.classList.add("is-selected");

      const title = getPrimaryTitle(person);
      const hasExplicitName = Boolean((person.name || "").trim());
      const roleText = (person.role || "").trim();

      const matchesSearch =
        query &&
        (title.toLowerCase().includes(query) ||
          roleText.toLowerCase().includes(query) ||
          (person.work || "").toLowerCase().includes(query));

      if (matchesSearch) {
        card.classList.add("is-search-match");
      } else if (query) {
        card.classList.add("is-dimmed");
      } else if (relatedSet && !relatedSet.has(person.id)) {
        card.classList.add("is-dimmed");
      }

      const metaLines = getCardMetaLines(person);

      card.innerHTML = `
        ${person.isSelf ? `<div class="self-star-badge" title="Это вы — начало дерева">★ <span>Я</span></div>` : ""}
        <div class="person-node__head">
          <div class="person-avatar">${renderAvatarHtml(person)}</div>
          <div class="person-node__title-wrap">
            <div class="person-node__name">${escapeHtml(title)}</div>
            ${
              !labelsHidden && hasExplicitName && roleText
                ? `<span class="person-node__role">${escapeHtml(roleText)}</span>`
                : !labelsHidden && !hasExplicitName && person.gender
                ? `<span class="person-node__role">${person.gender === "female" ? "Женщина" : "Мужчина"}</span>`
                : ""
            }
          </div>
        </div>
        ${
          metaLines.length > 0
            ? `<div class="person-node__meta">
                ${metaLines.map((l) => `<div class="person-node__meta-line">${escapeHtml(l)}</div>`).join("")}
              </div>`
            : ""
        }
        <div class="person-node__quick">
          <button class="quick-add-btn" data-quick="parent" type="button">+ Родитель</button>
          <button class="quick-add-btn" data-quick="partner" type="button">+ Пара</button>
          <button class="quick-add-btn" data-quick="child" type="button">+ Ребёнок</button>
        </div>
      `;

      card.addEventListener("mouseenter", () => {
        if (hoveredId !== person.id) {
          hoveredId = person.id;
          updateFocusClasses();
        }
      });

      card.addEventListener("mouseleave", () => {
        if (hoveredId === person.id) {
          hoveredId = null;
          updateFocusClasses();
        }
      });

      card.addEventListener("click", (ev) => {
        const quickBtn = ev.target.closest("[data-quick]");
        if (quickBtn) {
          ev.stopPropagation();
          openQuickAddModal(person.id, quickBtn.dataset.quick);
          return;
        }
        openDrawer(person.id);
      });

      el.nodesLayer.appendChild(card);
      nodeHeights.set(person.id, card.offsetHeight || CARD_H);
    });

    // Выравниваем высоту карточек внутри каждого ряда, чтобы пары и поколения смотрелись ровно
    const rowMaxH = new Map();
    el.nodesLayer.querySelectorAll(".person-node").forEach((card) => {
      const pos = positions.get(card.dataset.id);
      if (!pos) return;
      const rk = Math.round(pos.y);
      const h = nodeHeights.get(card.dataset.id) || CARD_H;
      if (h > (rowMaxH.get(rk) || 0)) rowMaxH.set(rk, h);
    });
    el.nodesLayer.querySelectorAll(".person-node").forEach((card) => {
      const pos = positions.get(card.dataset.id);
      if (!pos) return;
      const maxH = rowMaxH.get(Math.round(pos.y));
      if (maxH) {
        card.style.minHeight = `${maxH}px`;
        nodeHeights.set(card.dataset.id, maxH);
      }
    });

    // Рендерим SVG-линии по фактическим размерам карточек
    const svgNs = "http://www.w3.org/2000/svg";
    const branchGeoms = computeAllBranchGeometries(edges, positions, nodeHeights);
    edges.forEach((edge, edgeIdx) => {
      if (edge.type === "partner") {
        const a = positions.get(edge.from);
        const b = positions.get(edge.to);
        if (!a || !b) return;
        const left = a.x <= b.x ? a : b;
        const right = a.x <= b.x ? b : a;
        const leftH = nodeHeights.get(a.x <= b.x ? edge.from : edge.to) || CARD_H;
        const rightH = nodeHeights.get(a.x <= b.x ? edge.to : edge.from) || CARD_H;
        const midH = Math.min(leftH, rightH) / 2;
        const x1 = left.x + CARD_W;
        const y1 = left.y + midH;
        const x2 = right.x;
        const y2 = right.y + midH;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;

        const isRel = relatedSet ? activeFocusId === edge.from || activeFocusId === edge.to : false;
        const isDim = Boolean(relatedSet && !isRel);

        const path = document.createElementNS(svgNs, "path");
        path.setAttribute("d", `M ${x1} ${y1} L ${x2} ${y2}`);
        path.setAttribute("class", "tree-edge tree-edge--partner");
        path.dataset.edgeIdx = String(edgeIdx);
        if (isRel) path.classList.add("is-highlighted");
        if (isDim) path.classList.add("is-dimmed");
        el.connectorsSvg.appendChild(path);

        const badge = document.createElementNS(svgNs, "circle");
        badge.setAttribute("cx", String(mx));
        badge.setAttribute("cy", String(my));
        badge.setAttribute("r", "10");
        badge.setAttribute("class", `couple-heart${isDim ? " is-dimmed" : ""}`);
        badge.dataset.edgeIdx = String(edgeIdx);
        el.connectorsSvg.appendChild(badge);

        const heart = document.createElementNS(svgNs, "path");
        heart.setAttribute(
          "d",
          `M ${mx} ${my + 4} C ${mx - 6} ${my - 0.2}, ${mx - 5.2} ${my - 5.2}, ${mx - 2.1} ${my - 5.2} C ${mx - 0.6} ${my - 5.2}, ${mx} ${my - 3.9}, ${mx} ${my - 3.1} C ${mx} ${my - 3.9}, ${mx + 0.6} ${my - 5.2}, ${mx + 2.1} ${my - 5.2} C ${mx + 5.2} ${my - 5.2}, ${mx + 6} ${my - 0.2}, ${mx} ${my + 4} Z`
        );
        heart.setAttribute("class", `couple-heart-glyph${isDim ? " is-dimmed" : ""}`);
        heart.dataset.edgeIdx = String(edgeIdx);
        el.connectorsSvg.appendChild(heart);
      } else if (edge.type === "family-branch") {
        const geom = branchGeoms.get(edgeIdx);
        if (!geom) return;
        const { flipped, childAnchors, branchColor } = geom;

        const isRel = relatedSet
          ? edge.parentIds.includes(activeFocusId) || edge.childIds.includes(activeFocusId)
          : false;
        const isDim = Boolean(relatedSet && !isRel);
        const isBlood =
          bloodlineSet.size > 0 &&
          edge.parentIds.some((pid) => bloodlineSet.has(pid)) &&
          edge.childIds.some((cid) => bloodlineSet.has(cid));

        const pathD = buildBranchPathD(geom);

        // Светлый зазор-мостик в точках пересечения разных веток
        const halo = document.createElementNS(svgNs, "path");
        halo.setAttribute("d", pathD);
        halo.setAttribute("class", `tree-edge-halo${isDim ? " is-dimmed" : ""}`);
        halo.dataset.edgeIdx = String(edgeIdx);
        el.connectorsSvg.appendChild(halo);

        const path = document.createElementNS(svgNs, "path");
        path.setAttribute("d", pathD);
        path.setAttribute("class", `tree-edge${isBlood ? " tree-edge--bloodline" : ""}`);
        if (branchColor) path.style.stroke = branchColor;
        path.dataset.edgeIdx = String(edgeIdx);
        if (isRel) path.classList.add("is-highlighted");
        if (isDim) path.classList.add("is-dimmed");
        el.connectorsSvg.appendChild(path);

        // Направленные стрелки от родителей к детям
        childAnchors.forEach((a) => {
          const tipY = a.y;
          const baseY = flipped ? tipY + 8 : tipY - 8;
          const arrow = document.createElementNS(svgNs, "polygon");
          arrow.setAttribute("points", `${a.x},${tipY} ${a.x - 4.5},${baseY} ${a.x + 4.5},${baseY}`);
          arrow.setAttribute("class", `edge-arrow${isBlood ? " edge-arrow--bloodline" : ""}`);
          if (branchColor) arrow.style.fill = branchColor;
          arrow.dataset.edgeIdx = String(edgeIdx);
          if (isRel) arrow.classList.add("is-highlighted");
          if (isDim) arrow.classList.add("is-dimmed");
          el.connectorsSvg.appendChild(arrow);
        });
      }
    });
  }

  // Лёгкое обновление подсветки связей без перестройки DOM (чтобы анимации не дёргались)
  function updateFocusClasses() {
    const query = searchQuery.trim().toLowerCase();
    const activeFocusId = hoveredId || selectedId;
    const relatedSet = getRelatedIdSet(activeFocusId);

    el.nodesLayer.querySelectorAll(".person-node").forEach((node) => {
      const id = node.dataset.id;
      node.classList.toggle("is-selected", selectedId === id);
      if (query) return;
      node.classList.toggle("is-dimmed", Boolean(relatedSet && !relatedSet.has(id)));
    });

    el.connectorsSvg.querySelectorAll("[data-edge-idx]").forEach((svgEl) => {
      const idx = Number(svgEl.dataset.edgeIdx);
      const edge = layoutResult.edges[idx];
      if (!edge) return;
      if (!relatedSet) {
        svgEl.classList.remove("is-highlighted", "is-dimmed");
        return;
      }
      const isRel =
        edge.type === "partner"
          ? activeFocusId === edge.from || activeFocusId === edge.to
          : edge.parentIds.includes(activeFocusId) || edge.childIds.includes(activeFocusId);
      if (svgEl.classList.contains("tree-edge") || svgEl.classList.contains("edge-arrow")) {
        svgEl.classList.toggle("is-highlighted", isRel);
      }
      svgEl.classList.toggle("is-dimmed", !isRel);
    });
  }

  // --- Рендеринг списка ---
  function renderList() {
    el.listGrid.classList.toggle("is-labels-hidden", labelsHidden);
    const query = searchQuery.trim().toLowerCase();
    const filtered = state.people.filter((p) => {
      if (listGenderFilter !== "all" && p.gender !== listGenderFilter) return false;
      if (!query) return true;
      return (
        (p.name || "").toLowerCase().includes(query) ||
        (p.role || "").toLowerCase().includes(query) ||
        (p.work || "").toLowerCase().includes(query) ||
        (p.education || "").toLowerCase().includes(query) ||
        (p.bio || "").toLowerCase().includes(query)
      );
    });

    el.listCountHint.textContent = `Показано: ${pluralPeople(filtered.length)}`;
    el.listGrid.innerHTML = "";

    if (filtered.length === 0) {
      el.listGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 48px 16px; color: var(--ink-soft);">
          Никого не найдено. Попробуйте изменить запрос или добавьте нового человека.
        </div>
      `;
      return;
    }

    filtered.forEach((p) => {
      const card = document.createElement("article");
      const gClass = p.gender === "female" ? "list-card--female" : p.gender === "male" ? "list-card--male" : "";
      const avClass = p.gender === "female" ? "person-avatar--female" : p.gender === "male" ? "person-avatar--male" : "";
      card.className = `list-card ${gClass}`;

      const title = getPrimaryTitle(p);
      const hasName = Boolean((p.name || "").trim());
      const roleText = (p.role || "").trim();
      const ageText = formatAgeText(p);

      card.innerHTML = `
        <div class="list-card__top">
          <div class="person-avatar ${avClass}">${renderAvatarHtml(p)}</div>
          <div class="person-node__title-wrap">
            <div class="person-node__name">${escapeHtml(title)}</div>
            ${
              !labelsHidden && hasName && roleText
                ? `<span class="person-node__role" style="background: rgba(255,255,255,0.65);">${escapeHtml(roleText)}</span>`
                : ""
            }
          </div>
        </div>
        <div class="list-card__details">
          ${p.birthDate || ageText ? `<div>${escapeHtml([p.birthDate, ageText].filter(Boolean).join(" · "))}</div>` : ""}
          ${p.work ? `<div>Работа: ${escapeHtml(p.work)}</div>` : ""}
          ${p.education ? `<div>Образование: ${escapeHtml(p.education)}</div>` : ""}
        </div>
        ${p.bio ? `<p class="list-card__bio">${escapeHtml(p.bio)}</p>` : ""}
      `;

      card.addEventListener("click", () => openDrawer(p.id));
      el.listGrid.appendChild(card);
    });
  }

  // --- Плавная камера ---
  function applyCameraTransform() {
    el.canvasWorld.style.transform = `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.scale})`;
    const bgScale = 28 * cam.scale;
    el.canvasGrid.style.backgroundSize = `${bgScale}px ${bgScale}px`;
    el.canvasGrid.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
    el.zoomResetBtn.textContent = `${Math.round(cam.scale * 100)}%`;
  }

  function startCameraAnimation() {
    if (rafId !== null) return;
    const step = () => {
      const k = 0.2;
      cam.x += (targetCam.x - cam.x) * k;
      cam.y += (targetCam.y - cam.y) * k;
      cam.scale += (targetCam.scale - cam.scale) * k;

      applyCameraTransform();

      const done =
        Math.abs(targetCam.x - cam.x) < 0.25 &&
        Math.abs(targetCam.y - cam.y) < 0.25 &&
        Math.abs(targetCam.scale - cam.scale) < 0.002;

      if (done) {
        cam.x = targetCam.x;
        cam.y = targetCam.y;
        cam.scale = targetCam.scale;
        applyCameraTransform();
        rafId = null;
      } else {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
  }

  function fitToScreen(instant = false) {
    const rect = el.canvasViewport.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    if (state.people.length === 0) {
      targetCam.scale = 1;
      targetCam.x = rect.width / 2;
      targetCam.y = rect.height / 2;
    } else {
      const { minX, minY, maxX, maxY } = layoutResult.bounds;
      const treeW = Math.max(240, maxX - minX);
      const treeH = Math.max(160, maxY - minY);
      const pad = 64;
      const sx = (rect.width - pad * 2) / treeW;
      const sy = (rect.height - pad * 2) / treeH;
      const scale = Math.max(0.14, Math.min(1.12, sx, sy));

      targetCam.scale = scale;
      targetCam.x = rect.width / 2 - ((minX + maxX) / 2) * scale;
      targetCam.y = rect.height / 2 - ((minY + maxY) / 2) * scale;
    }

    if (instant) {
      cam.x = targetCam.x;
      cam.y = targetCam.y;
      cam.scale = targetCam.scale;
      applyCameraTransform();
    } else {
      startCameraAnimation();
    }
  }

  function focusPersonInTree(personId) {
    const pos = layoutResult.positions.get(personId);
    if (!pos) return;
    const rect = el.canvasViewport.getBoundingClientRect();
    const scale = Math.max(0.85, Math.min(1.1, targetCam.scale));
    targetCam.scale = scale;
    targetCam.x = rect.width / 2 - (pos.x + CARD_W / 2) * scale;
    targetCam.y = rect.height / 2 - (pos.y + CARD_H / 2) * scale;
    startCameraAnimation();
  }

  function zoomAt(clientX, clientY, factor) {
    const rect = el.canvasViewport.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    const newScale = Math.max(0.12, Math.min(2.1, targetCam.scale * factor));
    const ratio = newScale / targetCam.scale;

    targetCam.x = px - (px - targetCam.x) * ratio;
    targetCam.y = py - (py - targetCam.y) * ratio;
    targetCam.scale = newScale;
    startCameraAnimation();
  }

  // Настройка перетаскивания и зума холста
  function initCanvasInteractions() {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let origCamX = 0;
    let origCamY = 0;

    el.canvasViewport.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".person-node")) return;
      isDragging = true;
      startX = ev.clientX;
      startY = ev.clientY;
      origCamX = targetCam.x;
      origCamY = targetCam.y;
      el.canvasViewport.classList.add("is-panning");
      el.canvasViewport.setPointerCapture(ev.pointerId);
    });

    el.canvasViewport.addEventListener("pointermove", (ev) => {
      if (!isDragging) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      targetCam.x = origCamX + dx;
      targetCam.y = origCamY + dy;
      cam.x = targetCam.x;
      cam.y = targetCam.y;
      applyCameraTransform();
    });

    const stopDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      el.canvasViewport.classList.remove("is-panning");
    };

    el.canvasViewport.addEventListener("pointerup", stopDrag);
    el.canvasViewport.addEventListener("pointercancel", stopDrag);

    el.canvasViewport.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.12 : 0.89;
        zoomAt(ev.clientX, ev.clientY, factor);
      },
      { passive: false }
    );

    el.zoomInBtn.addEventListener("click", () => {
      const rect = el.canvasViewport.getBoundingClientRect();
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.2);
    });

    el.zoomOutBtn.addEventListener("click", () => {
      const rect = el.canvasViewport.getBoundingClientRect();
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.83);
    });

    el.zoomResetBtn.addEventListener("click", () => fitToScreen(false));
    el.fitViewBtn.addEventListener("click", () => fitToScreen(false));
  }

  // --- Боковая карточка человека (Drawer) ---
  function openDrawer(personId) {
    const person = getPersonById(personId);
    if (!person) return;
    selectedId = personId;
    updateFocusClasses();

    const heroGenderClass =
      person.gender === "female"
        ? "drawer-hero--female"
        : person.gender === "male"
        ? "drawer-hero--male"
        : "";
    const avClass =
      person.gender === "female"
        ? "person-avatar--female"
        : person.gender === "male"
        ? "person-avatar--male"
        : "";

    const title = getPrimaryTitle(person);
    const hasName = Boolean((person.name || "").trim());
    const roleText = (person.role || "").trim();
    const ageText = formatAgeText(person);
    const parents = (person.parentIds || []).map(getPersonById).filter(Boolean);
    const partner = person.partnerId ? getPersonById(person.partnerId) : null;
    const children = getChildrenOf(person.id);

    const relPillHtml = (relPerson, label) => `
      <button class="relation-pill" data-jump-id="${escapeHtml(relPerson.id)}" type="button">
        <span>${escapeHtml(getPrimaryTitle(relPerson))}</span>
        <span class="relation-pill__tag">${escapeHtml(label)}</span>
      </button>
    `;

    el.drawerContent.innerHTML = `
      <div class="drawer-hero ${heroGenderClass}">
        <div class="person-avatar ${avClass}">${renderAvatarHtml(person)}</div>
        <div>
          <h2 id="drawerTitle" class="drawer-hero__title">${escapeHtml(title)}</h2>
          <div class="drawer-hero__sub">
            ${hasName && roleText ? `<span class="person-node__role" style="margin:0; background: rgba(255,255,255,0.72);">${escapeHtml(roleText)}</span>` : ""}
            <span style="font-size: 0.82rem; color: var(--ink-soft);">${escapeHtml(getGenderLabel(person.gender))}</span>
          </div>
        </div>
      </div>

      <div class="drawer-actions">
        <button class="btn btn--primary" id="drawerEditBtn" type="button">Редактировать</button>
        <button class="btn btn--ghost" id="drawerAddChildBtn" type="button">+ Ребёнок</button>
        <button class="btn btn--ghost" id="drawerAddPartnerBtn" type="button">+ Пара</button>
        <button class="btn btn--ghost" id="drawerFocusTreeBtn" type="button">Показать в древе</button>
      </div>

      <div class="drawer-info-grid">
        <div class="info-tile">
          <div class="info-tile__label">Дата рождения</div>
          <div class="info-tile__value">${escapeHtml(person.birthDate || "Не указана")}</div>
        </div>
        <div class="info-tile">
          <div class="info-tile__label">Возраст</div>
          <div class="info-tile__value">${escapeHtml(ageText || "Не указан")}</div>
        </div>
        <div class="info-tile info-tile--full">
          <div class="info-tile__label">Образование</div>
          <div class="info-tile__value">${escapeHtml(person.education || "Не указано")}</div>
        </div>
        <div class="info-tile info-tile--full">
          <div class="info-tile__label">Работа</div>
          <div class="info-tile__value">${escapeHtml(person.work || "Не указана")}</div>
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-section__label">Краткая биография</div>
        <div class="bio-box">${escapeHtml(person.bio || "Записей о биографии пока нет.")}</div>
      </div>

      ${
        parents.length || partner || children.length
          ? `<div class="drawer-section">
              <div class="drawer-section__label">Родственные связи</div>
              <div class="relation-pills">
                ${parents.map((pr) => relPillHtml(pr, "родитель")).join("")}
                ${partner ? relPillHtml(partner, "пара") : ""}
                ${children.map((ch) => relPillHtml(ch, "ребёнок")).join("")}
              </div>
            </div>`
          : ""
      }

      <div class="drawer-section" style="margin-top: 24px; padding-top: 14px; border-top: 1px solid var(--border);">
        <button class="btn btn--danger-ghost" id="drawerDeleteBtn" type="button">Удалить из дерева</button>
      </div>
    `;

    el.drawerContent.querySelectorAll("[data-jump-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.dataset.jumpId;
        if (viewMode === "tree") focusPersonInTree(nextId);
        openDrawer(nextId);
      });
    });

    document.getElementById("drawerEditBtn").addEventListener("click", () => {
      closeDrawer();
      openEditModal(person.id);
    });

    document.getElementById("drawerAddChildBtn").addEventListener("click", () => {
      closeDrawer();
      openQuickAddModal(person.id, "child");
    });

    document.getElementById("drawerAddPartnerBtn").addEventListener("click", () => {
      closeDrawer();
      openQuickAddModal(person.id, "partner");
    });

    document.getElementById("drawerFocusTreeBtn").addEventListener("click", () => {
      setViewMode("tree");
      closeDrawer();
      setTimeout(() => focusPersonInTree(person.id), 60);
    });

    document.getElementById("drawerDeleteBtn").addEventListener("click", () => {
      deletePerson(person.id);
    });

    el.detailDrawer.classList.add("is-open");
    el.detailDrawer.setAttribute("aria-hidden", "false");
  }

  function closeDrawer() {
    el.detailDrawer.classList.remove("is-open");
    el.detailDrawer.setAttribute("aria-hidden", "true");
    selectedId = null;
    updateFocusClasses();
  }

  // --- Модальное окно добавления / редактирования ---
  function setPhotoPreview(dataUrl) {
    formPhotoData = dataUrl || "";
    if (formPhotoData) {
      el.photoPreview.src = formPhotoData;
      el.photoPreview.hidden = false;
      el.photoPlaceholder.hidden = true;
      el.removePhotoBtn.hidden = false;
    } else {
      el.photoPreview.src = "";
      el.photoPreview.hidden = true;
      el.photoPlaceholder.hidden = false;
      el.removePhotoBtn.hidden = true;
    }
  }

  function populateRelationSelects(excludeId = null, currentPerson = null) {
    const others = state.people.filter((p) => p.id !== excludeId);
    const buildOptions = (list) =>
      list
        .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(getPrimaryTitle(p))}</option>`)
        .join("");

    const assignedParents = new Set((currentPerson && currentPerson.parentIds) || []);
    const femaleOptions = others.filter((p) => p.gender === "female" || (!p.gender && assignedParents.has(p.id)));
    const maleOptions = others.filter((p) => p.gender === "male" || (!p.gender && assignedParents.has(p.id)));

    el.fieldParent1.innerHTML = `<option value="">— Не выбрана —</option>` + buildOptions(femaleOptions);
    el.fieldParent2.innerHTML = `<option value="">— Не выбран —</option>` + buildOptions(maleOptions);
    el.fieldPartner.innerHTML = `<option value="">— Не выбран —</option>` + buildOptions(others);

    if (others.length > 0) {
      el.childrenCheckGroup.hidden = false;
      el.childrenCheckboxes.innerHTML = others
        .map((p) => {
          const isChild = excludeId && (p.parentIds || []).includes(excludeId);
          return `
            <label class="child-check">
              <input type="checkbox" value="${escapeHtml(p.id)}" ${isChild ? "checked" : ""} />
              <span>${escapeHtml(getPrimaryTitle(p))}</span>
            </label>
          `;
        })
        .join("");
    } else {
      el.childrenCheckGroup.hidden = true;
      el.childrenCheckboxes.innerHTML = "";
    }
  }

  function setGenderRadio(val) {
    const radios = el.personForm.querySelectorAll('input[name="gender"]');
    radios.forEach((r) => {
      r.checked = r.value === (val || "");
    });
  }

  function showModal() {
    el.personModal.hidden = false;
    el.personModal.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => {
      el.personModal.classList.add("is-open");
      el.fieldName.focus();
    });
  }

  function closeModal() {
    el.personModal.classList.remove("is-open");
    el.personModal.setAttribute("aria-hidden", "true");
    pendingChildId = null;
    setTimeout(() => {
      if (!el.personModal.classList.contains("is-open")) {
        el.personModal.hidden = true;
      }
    }, 260);
  }

  function openAddModal() {
    pendingChildId = null;
    el.modalTitle.textContent = "Добавить человека";
    el.personForm.reset();
    el.fieldId.value = "";
    el.fieldIsSelf.checked = state.people.length === 0;
    el.deleteInModalBtn.hidden = true;
    setPhotoPreview("");
    setGenderRadio("");
    populateRelationSelects(null);
    showModal();
  }

  function openQuickAddModal(sourceId, relationType) {
    openAddModal();
    const src = getPersonById(sourceId);
    if (!src) return;

    if (relationType === "child") {
      el.modalTitle.textContent = `Добавить ребёнка (${getPrimaryTitle(src)})`;
      populateRelationSelects(null, { parentIds: [src.id, src.partnerId].filter(Boolean) });
      if (src.gender === "male") {
        el.fieldParent2.value = src.id;
        if (src.partnerId) el.fieldParent1.value = src.partnerId;
      } else {
        el.fieldParent1.value = src.id;
        if (src.partnerId) el.fieldParent2.value = src.partnerId;
      }
    } else if (relationType === "partner") {
      el.modalTitle.textContent = `Добавить пару (${getPrimaryTitle(src)})`;
      el.fieldPartner.value = src.id;
      if (src.gender === "male") setGenderRadio("female");
      else if (src.gender === "female") setGenderRadio("male");
    } else if (relationType === "parent") {
      pendingChildId = src.id;
      el.modalTitle.textContent = `Добавить родителя (${getPrimaryTitle(src)})`;
      const cb = el.childrenCheckboxes.querySelector(`input[value="${CSS.escape(src.id)}"]`);
      if (cb) cb.checked = true;
      if (Array.isArray(src.parentIds) && src.parentIds.length === 1) {
        const existingParent = getPersonById(src.parentIds[0]);
        if (existingParent && !existingParent.partnerId) {
          el.fieldPartner.value = existingParent.id;
          if (existingParent.gender === "male") setGenderRadio("female");
          else if (existingParent.gender === "female") setGenderRadio("male");
        }
      }
    }
  }

  function openEditModal(personId) {
    const p = getPersonById(personId);
    if (!p) return;
    pendingChildId = null;
    el.modalTitle.textContent = "Редактировать данные";
    el.fieldId.value = p.id;
    el.fieldName.value = p.name || "";
    el.fieldRole.value = p.role || "";
    el.fieldBirthDate.value = p.birthDate || "";
    el.fieldAge.value = p.age || "";
    el.fieldEducation.value = p.education || "";
    el.fieldWork.value = p.work || "";
    el.fieldBio.value = p.bio || "";
    el.fieldIsSelf.checked = Boolean(p.isSelf);
    setGenderRadio(p.gender || "");
    setPhotoPreview(p.photo || "");
    populateRelationSelects(p.id, p);

    const parents = (p.parentIds || []).map(getPersonById).filter(Boolean);
    const mom = parents.find((pr) => pr.gender === "female") || parents.find((pr) => pr.gender !== "male") || null;
    const dad = parents.find((pr) => pr !== mom) || null;
    el.fieldParent1.value = (mom && mom.id) || "";
    el.fieldParent2.value = (dad && dad.id) || "";
    el.fieldPartner.value = p.partnerId || "";
    el.deleteInModalBtn.hidden = false;

    showModal();
  }

  function savePersonFromForm(ev) {
    ev.preventDefault();
    const editId = el.fieldId.value.trim();
    const isNew = !editId;
    const id = editId || uid();

    const genderRadio = el.personForm.querySelector('input[name="gender"]:checked');
    const gender = genderRadio ? genderRadio.value : "";

    const p1 = el.fieldParent1.value;
    const p2 = el.fieldParent2.value;
    const parentIds = Array.from(new Set([p1, p2].filter((x) => x && x !== id))).slice(0, 2);

    const newPartnerId = el.fieldPartner.value && el.fieldPartner.value !== id ? el.fieldPartner.value : null;

    const isSelf = Boolean(el.fieldIsSelf.checked);

    const personData = {
      id,
      name: el.fieldName.value.trim(),
      role: el.fieldRole.value.trim(),
      gender,
      birthDate: el.fieldBirthDate.value.trim(),
      age: el.fieldAge.value.trim(),
      photo: formPhotoData,
      education: el.fieldEducation.value.trim(),
      work: el.fieldWork.value.trim(),
      bio: el.fieldBio.value.trim(),
      parentIds,
      partnerId: newPartnerId,
      isSelf
    };

    if (isSelf) {
      state.people.forEach((other) => {
        if (other.id !== id) other.isSelf = false;
      });
    }

    // Если человек забыл заполнить и имя, и роль, дадим понятное обозначение
    if (!personData.name && !personData.role) {
      personData.role = gender === "female" ? "Родственница" : gender === "male" ? "Родственник" : "Член семьи";
    }

    // Обновляем список
    if (isNew) {
      state.people.push(personData);
    } else {
      const idx = state.people.findIndex((p) => p.id === id);
      if (idx !== -1) state.people[idx] = personData;
    }

    // Синхронизируем супружеские связи
    state.people.forEach((other) => {
      if (other.id === id) return;
      if (other.partnerId === id && other.id !== newPartnerId) {
        other.partnerId = null;
      }
      if (other.id === newPartnerId) {
        other.partnerId = id;
      }
    });

    // Синхронизируем выбранных детей
    const checkedChildIds = new Set(
      Array.from(el.childrenCheckboxes.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.value)
    );
    if (pendingChildId) checkedChildIds.add(pendingChildId);

    state.people.forEach((other) => {
      if (other.id === id) return;
      const curParents = new Set(other.parentIds || []);
      if (checkedChildIds.has(other.id)) {
        if (!curParents.has(id) && curParents.size < 2) {
          curParents.add(id);
        }
      } else {
        curParents.delete(id);
      }
      other.parentIds = Array.from(curParents);
    });

    saveToLocalStorage();
    closeModal();
    refreshAll(isNew);
    showToast(isNew ? "Человек добавлен в дерево" : "Изменения сохранены");
  }

  function deletePerson(personId) {
    const person = getPersonById(personId);
    if (!person) return;
    const title = getPrimaryTitle(person);
    if (!confirm(`Удалить «${title}» из семейного дерева?`)) return;

    state.people = state.people.filter((p) => p.id !== personId);
    state.people.forEach((p) => {
      if (p.partnerId === personId) p.partnerId = null;
      if (Array.isArray(p.parentIds)) {
        p.parentIds = p.parentIds.filter((pid) => pid !== personId);
      }
    });

    if (selectedId === personId) closeDrawer();
    saveToLocalStorage();
    refreshAll(false);
    showToast("Запись удалена");
  }

  // --- Переключение режимов и общее обновление ---
  function setViewMode(mode) {
    viewMode = mode;
    const isTree = mode === "tree";
    el.treeView.hidden = !isTree;
    el.listView.hidden = isTree;
    el.viewTreeBtn.classList.toggle("is-active", isTree);
    el.viewListBtn.classList.toggle("is-active", !isTree);
    el.viewTreeBtn.setAttribute("aria-selected", String(isTree));
    el.viewListBtn.setAttribute("aria-selected", String(!isTree));
    if (!isTree) renderList();
  }

  function updateTopbarMode() {
    const demo = isDemoMode();
    el.treeTitleInput.readOnly = demo;
    el.treeTitleInput.value = state.title;
    el.memberCountLabel.textContent = pluralPeople(state.people.length);
    el.saveStatus.textContent = demo ? "Образец" : "Сохранено";
    el.directionLabel.textContent = treeDirection === "fromSelf" ? "От меня" : "Предки сверху";
    if (el.legendArrow) el.legendArrow.textContent = treeDirection === "fromSelf" ? "↑" : "↓";
    el.toggleDirectionBtn.classList.toggle("is-active", treeDirection === "fromSelf");
    el.toggleLabelsBtn.classList.toggle("is-active", labelsHidden);
    el.labelsToggleText.textContent = labelsHidden ? "Показать родство текстом" : "Без подписей родства";

    if (demo) {
      el.demoTopBtn.classList.add("btn--return");
      el.demoTopBtn.title = "Вернуться к своему дереву";
      el.demoTopBtn.innerHTML = `
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M12.5 5L7.5 10l5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>К моему дереву</span>
      `;
    } else {
      el.demoTopBtn.classList.remove("btn--return");
      el.demoTopBtn.title = "Посмотреть готовый пример семейного дерева";
      el.demoTopBtn.innerHTML = `
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 16V9M10 11.5C10 8.5 7 7.5 5 6M10 10C10 7.5 13 6.5 15 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          <circle cx="10" cy="5.5" r="2" stroke="currentColor" stroke-width="1.4"/>
          <circle cx="5" cy="5.5" r="1.7" stroke="currentColor" stroke-width="1.4"/>
          <circle cx="15" cy="5" r="1.7" stroke="currentColor" stroke-width="1.4"/>
        </svg>
        <span>Пример дерева</span>
      `;
    }
  }

  function renderTreesMenu() {
    el.treesCountBadge.textContent = String(workspace.trees.length);
    el.treesList.innerHTML = "";
    const canDelete = workspace.trees.length > 1;

    workspace.trees.forEach((t) => {
      const row = document.createElement("div");
      const active = workspace.activeTreeId === t.id;
      row.className = `tree-item${active ? " is-active" : ""}`;
      row.innerHTML = `
        <button class="tree-item__select" type="button">
          <span class="tree-item__name">${escapeHtml(t.title || "Семейное дерево")}</span>
          <span class="tree-item__meta">${pluralPeople(t.people.length)}${active ? " · открыто" : ""}</span>
        </button>
        ${
          canDelete
            ? `<button class="tree-item__del" type="button" title="Удалить это дерево" aria-label="Удалить дерево">
                <svg viewBox="0 0 20 20" fill="none" width="15" height="15"><path d="M6 6l8 8m0-8l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
              </button>`
            : ""
        }
      `;

      row.querySelector(".tree-item__select").addEventListener("click", () => {
        el.treesDropdown.hidden = true;
        el.treesMenuBtn.setAttribute("aria-expanded", "false");
        switchToTree(t.id);
      });

      const delBtn = row.querySelector(".tree-item__del");
      if (delBtn) {
        delBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          deleteUserTree(t.id);
        });
      }

      el.treesList.appendChild(row);
    });

    el.switchDemoItem.classList.toggle("is-active", isDemoMode());
  }

  function switchToTree(treeId) {
    if (workspace.activeTreeId === treeId) return;
    workspace.activeTreeId = treeId;
    syncActiveState();
    closeDrawer();
    selectedId = null;
    hoveredId = null;
    searchQuery = "";
    el.searchInput.value = "";
    if (!isDemoMode()) {
      saveToLocalStorage();
    }
    refreshAll(true);
    showToast(isDemoMode() ? "Открыт пример дерева" : `Открыто дерево «${state.title}»`);
  }

  function createNewTree(titleRaw) {
    const cleanTitle = (titleRaw || "").trim().slice(0, 48) || `Дерево ${workspace.trees.length + 1}`;
    const newTree = { id: treeUid(), title: cleanTitle, people: [createSelfPerson()] };
    workspace.trees.push(newTree);
    el.treesDropdown.hidden = true;
    el.treesMenuBtn.setAttribute("aria-expanded", "false");
    switchToTree(newTree.id);
    showToast(`Создано дерево «${cleanTitle}»`);
  }

  function deleteUserTree(treeId) {
    if (workspace.trees.length <= 1) return;
    const target = workspace.trees.find((t) => t.id === treeId);
    if (!target) return;
    if (!confirm(`Удалить дерево «${target.title}»?`)) return;

    workspace.trees = workspace.trees.filter((t) => t.id !== treeId);
    if (workspace.activeTreeId === treeId || workspace.lastUserTreeId === treeId) {
      workspace.activeTreeId = workspace.trees[0].id;
      workspace.lastUserTreeId = workspace.trees[0].id;
    }
    syncActiveState();
    saveToLocalStorage();
    refreshAll(true);
    showToast("Дерево удалено");
  }

  function refreshAll(shouldFit = false) {
    updateTopbarMode();
    renderTreesMenu();
    renderTree();
    renderList();
    if (shouldFit || !hasFittedOnce) {
      hasFittedOnce = true;
      fitToScreen(!shouldFit);
    }
  }

  // --- Экспорт в PNG ---
  async function exportTreeAsPng() {
    if (state.people.length === 0) {
      showToast("Сначала добавьте хотя бы одного человека");
      return;
    }

    const { positions, edges, bounds } = layoutResult;
    const pad = 70;
    const scale = 2;
    const width = Math.max(800, bounds.maxX - bounds.minX + pad * 2);
    const height = Math.max(500, bounds.maxY - bounds.minY + pad * 2 + 54);

    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // Фон
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "#f7f3ea");
    grad.addColorStop(1, "#ede5d6");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const offsetX = -bounds.minX + pad;
    const offsetY = -bounds.minY + pad + 42;

    // Заголовок
    ctx.fillStyle = "#2b2723";
    ctx.font = "700 28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(state.title || "Семейное дерево", width / 2, 42);

    // Линии
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    const bloodlineSet = getSelfBloodlineSet();
    const pngBranchGeoms = computeAllBranchGeometries(edges, positions, null);
    edges.forEach((edge, edgeIdx) => {
      if (edge.type === "partner") {
        const a = positions.get(edge.from);
        const b = positions.get(edge.to);
        if (!a || !b) return;
        const left = a.x <= b.x ? a : b;
        const right = a.x <= b.x ? b : a;
        const x1 = left.x + offsetX + CARD_W;
        const y1 = left.y + offsetY + CARD_H / 2;
        const x2 = right.x + offsetX;
        const y2 = right.y + offsetY + CARD_H / 2;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;

        ctx.strokeStyle = "rgba(196, 104, 89, 0.65)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.fillStyle = "#fffdf9";
        ctx.strokeStyle = "#d48274";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#c46859";
        ctx.font = "700 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("♥", mx, my + 0.5);
      } else if (edge.type === "family-branch") {
        const geom = pngBranchGeoms.get(edgeIdx);
        if (!geom) return;
        const { flipped, childAnchors, branchColor } = geom;
        const isBlood =
          bloodlineSet.size > 0 &&
          edge.parentIds.some((pid) => bloodlineSet.has(pid)) &&
          edge.childIds.some((cid) => bloodlineSet.has(cid));

        const p2d = new Path2D(buildBranchPathD(geom));
        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.strokeStyle = "#f3ede1";
        ctx.lineWidth = 7;
        ctx.stroke(p2d);

        ctx.strokeStyle = branchColor || (isBlood ? "rgba(82, 110, 88, 0.78)" : "rgba(102, 92, 78, 0.45)");
        ctx.lineWidth = isBlood ? 2.6 : 2.2;
        ctx.stroke(p2d);
        ctx.restore();

        ctx.fillStyle = branchColor || (isBlood ? "rgba(82, 110, 88, 0.9)" : "rgba(102, 92, 78, 0.65)");
        childAnchors.forEach((a) => {
          const ax = a.x + offsetX;
          const tipY = a.y + offsetY;
          const baseY = flipped ? tipY + 8 : tipY - 8;
          ctx.beginPath();
          ctx.moveTo(ax, tipY);
          ctx.lineTo(ax - 4.5, baseY);
          ctx.lineTo(ax + 4.5, baseY);
          ctx.closePath();
          ctx.fill();
        });
      }
    });

    // Подгружаем фото для канваса
    const loadedImgs = new Map();
    await Promise.all(
      state.people.map(
        (p) =>
          new Promise((res) => {
            if (!p.photo) return res();
            const im = new Image();
            im.onload = () => {
              loadedImgs.set(p.id, im);
              res();
            };
            im.onerror = () => res();
            im.src = p.photo;
          })
      )
    );

    const drawRoundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    state.people.forEach((p) => {
      const pos = positions.get(p.id);
      if (!pos) return;
      const x = pos.x + offsetX;
      const y = pos.y + offsetY;

      const palette =
        p.gender === "female"
          ? { bg: "#fdf2ef", border: "#dfa59a", accent: "#c46859", ink: "#883f33" }
          : p.gender === "male"
          ? { bg: "#eef5f8", border: "#92b6c9", accent: "#4b7b94", ink: "#2b5469" }
          : { bg: "#f4f1ea", border: "#c9c0b0", accent: "#768072", ink: "#575249" };

      ctx.save();
      ctx.shadowColor = "rgba(45, 36, 25, 0.08)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;
      drawRoundRect(x, y, CARD_W, CARD_H, 16);
      ctx.fillStyle = palette.bg;
      ctx.fill();
      ctx.restore();

      drawRoundRect(x, y, CARD_W, CARD_H, 16);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Аватар
      const ax = x + 39;
      const ay = y + 38;
      const ar = 23;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.clip();
      const img = loadedImgs.get(p.id);
      if (img) {
        ctx.drawImage(img, ax - ar, ay - ar, ar * 2, ar * 2);
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
        ctx.fillStyle = palette.ink;
        ctx.font = "700 18px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(getInitials(p), ax, ay + 1);
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Имя и роль
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#2b2723";
      ctx.font = "700 14px Manrope, sans-serif";
      const title = getPrimaryTitle(p);
      ctx.fillText(title.slice(0, 20), x + 72, y + 20, CARD_W - 86);

      if (!labelsHidden && (p.name || "").trim() && (p.role || "").trim()) {
        ctx.fillStyle = palette.ink;
        ctx.font = "600 11px Manrope, sans-serif";
        ctx.fillText(p.role.trim().slice(0, 22), x + 72, y + 42, CARD_W - 86);
      }

      const meta = getCardMetaLines(p);
      ctx.fillStyle = "#665f57";
      ctx.font = "500 11px Manrope, sans-serif";
      meta.forEach((line, idx) => {
        ctx.fillText(line.slice(0, 30), x + 16, y + 80 + idx * 17, CARD_W - 32);
      });
    });

    const link = document.createElement("a");
    link.download = "semeinoe-derevo.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("Картинка сохранена");
  }

  // --- События интерфейса ---
  function bindEvents() {
    el.treeTitleInput.addEventListener("input", () => {
      if (isDemoMode()) return;
      state.title = el.treeTitleInput.value.trim() || "Семейное дерево";
      saveToLocalStorage();
      renderTreesMenu();
    });

    el.viewTreeBtn.addEventListener("click", () => setViewMode("tree"));
    el.viewListBtn.addEventListener("click", () => setViewMode("list"));

    el.searchInput.addEventListener("input", () => {
      searchQuery = el.searchInput.value;
      if (viewMode === "tree") renderTree();
      else renderList();
    });

    el.genderFilterChips.addEventListener("click", (ev) => {
      const chip = ev.target.closest("[data-filter]");
      if (!chip) return;
      listGenderFilter = chip.dataset.filter;
      el.genderFilterChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c === chip));
      renderList();
    });

    function toggleDemoMode() {
      if (isDemoMode()) {
        const backId = workspace.lastUserTreeId || workspace.trees[0].id;
        switchToTree(backId);
      } else {
        switchToTree(DEMO_TREE_ID);
      }
    }

    el.addPersonBtn.addEventListener("click", openAddModal);
    el.demoTopBtn.addEventListener("click", toggleDemoMode);
    el.emptyAddBtn.addEventListener("click", openAddModal);
    el.emptyDemoBtn.addEventListener("click", () => switchToTree(DEMO_TREE_ID));

    // Меню переключения деревьев
    el.treesMenuBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      el.saveDropdown.hidden = true;
      el.saveMenuBtn.setAttribute("aria-expanded", "false");
      const isHidden = el.treesDropdown.hidden;
      el.treesDropdown.hidden = !isHidden;
      el.treesMenuBtn.setAttribute("aria-expanded", String(isHidden));
      if (isHidden) renderTreesMenu();
    });

    el.createTreeForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const val = el.newTreeNameInput.value;
      el.newTreeNameInput.value = "";
      createNewTree(val);
    });

    el.switchDemoItem.addEventListener("click", () => {
      el.treesDropdown.hidden = true;
      el.treesMenuBtn.setAttribute("aria-expanded", "false");
      switchToTree(DEMO_TREE_ID);
    });

    // Меню сохранения
    el.saveMenuBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      el.treesDropdown.hidden = true;
      el.treesMenuBtn.setAttribute("aria-expanded", "false");
      const isHidden = el.saveDropdown.hidden;
      el.saveDropdown.hidden = !isHidden;
      el.saveMenuBtn.setAttribute("aria-expanded", String(isHidden));
    });

    document.addEventListener("click", (ev) => {
      if (!el.saveDropdown.hidden && !ev.target.closest(".save-menu-wrap")) {
        el.saveDropdown.hidden = true;
        el.saveMenuBtn.setAttribute("aria-expanded", "false");
      }
      if (!el.treesDropdown.hidden && !ev.target.closest(".trees-menu-wrap")) {
        el.treesDropdown.hidden = true;
        el.treesMenuBtn.setAttribute("aria-expanded", "false");
      }
    });

    el.exportJsonBtn.addEventListener("click", () => {
      el.saveDropdown.hidden = true;
      const exportObj = { title: state.title, people: state.people };
      const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "semeinoe-derevo.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Файл дерева сохранён");
    });

    el.importJsonBtn.addEventListener("click", () => {
      el.saveDropdown.hidden = true;
      el.importFileInput.click();
    });

    el.importFileInput.addEventListener("change", async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        const clean = sanitizeState(JSON.parse(text));
        if (!clean) throw new Error("invalid");
        const newId = treeUid();
        if (workspace.trees.length === 1 && workspace.trees[0].people.length === 0) {
          workspace.trees[0] = { id: workspace.trees[0].id, title: clean.title, people: clean.people };
          workspace.activeTreeId = workspace.trees[0].id;
        } else {
          workspace.trees.push({ id: newId, title: clean.title, people: clean.people });
          workspace.activeTreeId = newId;
        }
        syncActiveState();
        saveToLocalStorage();
        closeDrawer();
        refreshAll(true);
        showToast("Дерево загружено из файла");
      } catch (_) {
        showToast("Не удалось прочитать файл — проверьте формат .json");
      }
    });

    el.copyShareLinkBtn.addEventListener("click", async () => {
      el.saveDropdown.hidden = true;
      const shareObj = { title: state.title, people: state.people };
      let token = encodeShareString(shareObj);
      let strippedPhotos = false;
      if (token.length > 24000) {
        const lite = {
          title: state.title,
          people: state.people.map((p) => ({ ...p, photo: "" }))
        };
        token = encodeShareString(lite);
        strippedPhotos = true;
      }
      const shareUrl = `${window.location.origin}${window.location.pathname}#tree=${token}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast(
          strippedPhotos
            ? "Ссылка скопирована (без тяжёлых фото; для полной копии скачайте .json)"
            : "Ссылка на дерево скопирована"
        );
      } catch (_) {
        prompt("Скопируйте ссылку на дерево:", shareUrl);
      }
    });

    el.exportPngBtn.addEventListener("click", () => {
      el.saveDropdown.hidden = true;
      exportTreeAsPng();
    });

    el.resetDemoBtn.addEventListener("click", () => {
      el.saveDropdown.hidden = true;
      switchToTree(DEMO_TREE_ID);
    });

    el.clearTreeBtn.addEventListener("click", () => {
      el.saveDropdown.hidden = true;
      if (isDemoMode()) {
        demoTree = null;
        syncActiveState();
        closeDrawer();
        refreshAll(true);
        showToast("Пример сброшен");
        return;
      }
      if (state.people.length > 0 && !confirm("Сбросить дерево и начать заново с карточки «Я»?")) return;
      state.people = [createSelfPerson()];
      saveToLocalStorage();
      closeDrawer();
      refreshAll(true);
      showToast("Дерево сброшено к карточке «Я»");
    });

    el.toggleDirectionBtn.addEventListener("click", () => {
      treeDirection = treeDirection === "fromSelf" ? "ancestorsTop" : "fromSelf";
      updateTopbarMode();
      renderTree();
      fitToScreen(false);
    });

    el.toggleLabelsBtn.addEventListener("click", () => {
      labelsHidden = !labelsHidden;
      updateTopbarMode();
      renderTree();
      renderList();
    });

    // Модальное окно и фото
    el.closeModalBtn.addEventListener("click", closeModal);
    el.cancelModalBtn.addEventListener("click", closeModal);
    el.modalBackdrop.addEventListener("click", closeModal);
    el.personForm.addEventListener("submit", savePersonFromForm);

    el.deleteInModalBtn.addEventListener("click", () => {
      const id = el.fieldId.value;
      closeModal();
      if (id) deletePerson(id);
    });

    el.quickRoles.addEventListener("click", (ev) => {
      const pill = ev.target.closest(".role-pill");
      if (!pill) return;
      el.fieldRole.value = pill.dataset.role;
      if (pill.dataset.gender) {
        setGenderRadio(pill.dataset.gender);
      }
    });

    const FEMALE_ROLES = new Set([
      "мама", "мать", "бабушка", "прабабушка", "тётя", "тетя",
      "сестра", "дочь", "дочка", "жена", "супруга", "внучка",
      "свекровь", "тёща", "теща", "племянница", "невестка"
    ]);
    const MALE_ROLES = new Set([
      "папа", "отец", "дедушка", "дед", "прадедушка", "прадед",
      "дядя", "брат", "сын", "муж", "супруг", "внук",
      "свёкор", "свекор", "тесть", "племянник", "зять"
    ]);

    el.fieldRole.addEventListener("input", () => {
      const checked = el.personForm.querySelector('input[name="gender"]:checked');
      if (checked) return;
      const firstWord = el.fieldRole.value.trim().toLowerCase().split(/[\s,.;:()-]+/)[0];
      if (!firstWord) return;
      if (FEMALE_ROLES.has(firstWord)) {
        setGenderRadio("female");
      } else if (MALE_ROLES.has(firstWord)) {
        setGenderRadio("male");
      }
    });

    el.fieldPhoto.addEventListener("change", async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      try {
        const compressed = await compressImageFile(file);
        setPhotoPreview(compressed);
      } catch (_) {
        showToast("Не удалось загрузить изображение");
      }
    });

    el.photoDropZone.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      el.photoDropZone.classList.add("is-dragover");
    });

    el.photoDropZone.addEventListener("dragleave", () => {
      el.photoDropZone.classList.remove("is-dragover");
    });

    el.photoDropZone.addEventListener("drop", async (ev) => {
      ev.preventDefault();
      el.photoDropZone.classList.remove("is-dragover");
      const file = ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (!file || !file.type.startsWith("image/")) return;
      try {
        const compressed = await compressImageFile(file);
        setPhotoPreview(compressed);
      } catch (_) {
        showToast("Не удалось загрузить изображение");
      }
    });

    el.removePhotoBtn.addEventListener("click", () => setPhotoPreview(""));

    // Drawer
    el.closeDrawerBtn.addEventListener("click", closeDrawer);
    el.drawerBackdrop.addEventListener("click", closeDrawer);

    // Горячие клавиши
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (!el.personModal.hidden) closeModal();
        else if (el.detailDrawer.classList.contains("is-open")) closeDrawer();
        else if (!el.saveDropdown.hidden) el.saveDropdown.hidden = true;
        else if (!el.treesDropdown.hidden) el.treesDropdown.hidden = true;
      }
    });

    window.addEventListener("resize", () => {
      if (viewMode === "tree") fitToScreen(false);
    });
  }

  // --- Запуск ---
  loadInitialState();
  bindEvents();
  initCanvasInteractions();
  refreshAll(true);
})();
