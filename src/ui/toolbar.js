/**
 * Top navigation toolbar matching DESIGN.md (`56px` height, paper-white canvas,
 * pill controls, custom popover dropdown menus, mobile More menu, primary black CTA).
 */

const THEMES = [
  { id: 'minimal-light', label: 'Minimal Light', swatch: '#ffffff', border: '#d4d4d4' },
  { id: 'slate-dark', label: 'Slate Dark', swatch: '#0f172a', border: '#0f172a' },
  { id: 'paper-serif', label: 'Paper Serif', swatch: '#faf8f5', border: '#d6d3d1' },
  { id: 'terminal', label: 'Terminal', swatch: '#171717', border: '#27c93f' },
];

function createSvgIcon(paths, size = 14) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('shrink-0');

  for (const d of paths) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
  }
  return svg;
}

function createChevronIcon() {
  return createSvgIcon(['M4 6l4 4 4-4'], 13);
}

function createCheckIcon() {
  return createSvgIcon(['M3.5 8.5l3 3 6-6.5'], 13);
}

export function createToolbar({
  headerEl,
  onSelectDeck,
  onNewDeck,
  onDeleteDeck,
  onOpenFile,
  onSaveFile,
  onThemeChange,
  onRatioToggle,
  onPresent,
  onPresenterView,
  onOverview,
  onExport,
}) {
  headerEl.className =
    'relative z-30 h-14 px-3 sm:px-3.5 border-b border-[var(--color-hairline)] bg-[var(--color-canvas)] ' +
    'flex items-center justify-between gap-2 shrink-0';

  // Left group: Brand + Decks dropdown + Desktop File/Deck pills
  const leftGroup = document.createElement('div');
  leftGroup.className = 'flex items-center gap-1.5 shrink-0';

  const brand = document.createElement('span');
  brand.className = 'text-[15px] font-semibold tracking-tight text-[var(--color-ink)] pr-1';
  brand.textContent = 'Markslide';

  const deckDropdown = document.createElement('div');
  deckDropdown.className = 'ms-dropdown';

  const deckMenuBtn = document.createElement('button');
  deckMenuBtn.type = 'button';
  deckMenuBtn.id = 'btn-decks-menu';
  deckMenuBtn.className =
    'ms-pill-btn ms-pill-btn-secondary !bg-[var(--color-surface-soft)] !px-2.5';
  deckMenuBtn.setAttribute('aria-haspopup', 'listbox');
  deckMenuBtn.setAttribute('aria-expanded', 'false');
  deckMenuBtn.setAttribute('aria-label', 'Switch deck');
  const deckBtnLabel = document.createElement('span');
  deckBtnLabel.textContent = 'Decks';
  deckMenuBtn.append(deckBtnLabel, createChevronIcon());

  const deckMenuList = document.createElement('div');
  deckMenuList.id = 'deck-menu-list';
  deckMenuList.className = 'ms-dropdown-menu ms-dropdown-menu-left min-w-[220px] max-w-[280px]';
  deckMenuList.setAttribute('role', 'listbox');
  deckMenuList.setAttribute('aria-label', 'Saved decks');
  deckMenuList.hidden = true;

  deckDropdown.append(deckMenuBtn, deckMenuList);

  const newDeckBtn = document.createElement('button');
  newDeckBtn.type = 'button';
  newDeckBtn.id = 'btn-new-deck';
  newDeckBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  newDeckBtn.textContent = '+ New';

  const deleteDeckBtn = document.createElement('button');
  deleteDeckBtn.type = 'button';
  deleteDeckBtn.id = 'btn-delete-deck';
  deleteDeckBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  deleteDeckBtn.textContent = 'Delete';

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.id = 'btn-open-md';
  openBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  openBtn.textContent = 'Open';
  openBtn.title = 'Open local .md file';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.id = 'btn-save-md';
  saveBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  saveBtn.textContent = 'Save';
  saveBtn.title = 'Save .md file (Ctrl/Cmd + S)';

  leftGroup.append(brand, deckDropdown, newDeckBtn, deleteDeckBtn, openBtn, saveBtn);

  // Right group: Desktop controls + Mobile/Tablet "More" menu + Present CTA
  const rightGroup = document.createElement('div');
  rightGroup.className = 'flex items-center gap-1.5 shrink-0';

  const saveStateEl = document.createElement('span');
  saveStateEl.id = 'save-indicator';
  saveStateEl.className = 'text-xs font-mono text-[var(--color-mute)] px-1 hidden 2xl:inline';
  saveStateEl.textContent = 'Saved';

  // Custom Theme dropdown (visible >= xl)
  const themeDropdown = document.createElement('div');
  themeDropdown.className = 'ms-dropdown !hidden xl:!inline-flex';

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.id = 'theme-switcher';
  themeBtn.className =
    'ms-pill-btn ms-pill-btn-secondary !bg-[var(--color-surface-soft)] !px-2.5';
  themeBtn.setAttribute('aria-haspopup', 'listbox');
  themeBtn.setAttribute('aria-expanded', 'false');
  themeBtn.setAttribute('aria-label', 'Slide theme');

  const themeBtnLabel = document.createElement('span');
  themeBtnLabel.textContent = 'Minimal Light';
  themeBtn.append(themeBtnLabel, createChevronIcon());

  const themeMenuList = document.createElement('div');
  themeMenuList.id = 'theme-menu-list';
  themeMenuList.className = 'ms-dropdown-menu ms-dropdown-menu-right';
  themeMenuList.setAttribute('role', 'listbox');
  themeMenuList.setAttribute('aria-label', 'Slide themes');
  themeMenuList.hidden = true;

  let activeThemeId = 'minimal-light';
  let activeRatio = '16:9';
  let canDeleteDeck = false;

  function renderThemeMenu() {
    themeMenuList.replaceChildren();
    for (const t of THEMES) {
      const selected = t.id === activeThemeId;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ms-dropdown-item';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(selected));
      item.dataset.themeId = t.id;

      const left = document.createElement('span');
      left.className = 'flex items-center gap-2.5 min-w-0';

      const swatch = document.createElement('span');
      swatch.className = 'w-2.5 h-2.5 rounded-full shrink-0';
      swatch.style.backgroundColor = t.swatch;
      swatch.style.border = `1px solid ${t.border}`;

      const name = document.createElement('span');
      name.className = 'truncate';
      name.textContent = t.label;

      left.append(swatch, name);
      item.append(left);
      if (selected) {
        item.append(createCheckIcon());
      }

      item.addEventListener('click', () => {
        closeAllMenus();
        onThemeChange?.(t.id);
      });

      themeMenuList.append(item);
    }
  }

  renderThemeMenu();
  themeDropdown.append(themeBtn, themeMenuList);

  const ratioBtn = document.createElement('button');
  ratioBtn.type = 'button';
  ratioBtn.id = 'btn-ratio-toggle';
  ratioBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 font-mono !hidden xl:!inline-flex';
  ratioBtn.textContent = '16:9';
  ratioBtn.title = 'Toggle slide aspect ratio (16:9 / 4:3)';

  const overviewBtn = document.createElement('button');
  overviewBtn.type = 'button';
  overviewBtn.id = 'btn-overview';
  overviewBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  overviewBtn.textContent = 'Grid';
  overviewBtn.title = 'Slide Overview Grid (G / O)';

  const presenterBtn = document.createElement('button');
  presenterBtn.type = 'button';
  presenterBtn.id = 'btn-presenter';
  presenterBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  presenterBtn.textContent = 'Presenter';
  presenterBtn.title = 'Open Presenter View (P)';

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.id = 'btn-export';
  exportBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-2.5 !hidden xl:!inline-flex';
  exportBtn.textContent = 'Export';

  const docsLink = document.createElement('a');
  docsLink.id = 'btn-docs';
  docsLink.href = '/docs.html';
  docsLink.className =
    'ms-pill-btn ms-pill-btn-secondary !px-2.5 no-underline !hidden xl:!inline-flex';
  docsLink.textContent = 'Docs';
  docsLink.title = 'Open User Manual & Documentation';

  // Compact "More" menu for viewports < 1280px (phones & tablets)
  const moreDropdown = document.createElement('div');
  moreDropdown.className = 'ms-dropdown xl:!hidden';

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.id = 'btn-mobile-more';
  moreBtn.className = 'ms-pill-btn ms-pill-btn-secondary !px-3';
  moreBtn.setAttribute('aria-haspopup', 'menu');
  moreBtn.setAttribute('aria-expanded', 'false');
  moreBtn.setAttribute('aria-label', 'More actions');
  const moreLabel = document.createElement('span');
  moreLabel.textContent = 'Menu';
  moreBtn.append(moreLabel, createChevronIcon());

  const moreMenuList = document.createElement('div');
  moreMenuList.id = 'mobile-more-menu';
  moreMenuList.className =
    'ms-dropdown-menu ms-dropdown-menu-right min-w-[230px] max-h-[calc(100dvh-72px)] overflow-y-auto';
  moreMenuList.setAttribute('role', 'menu');
  moreMenuList.hidden = true;

  function makeMenuSectionLabel(text) {
    const label = document.createElement('div');
    label.className =
      'px-2.5 pt-1.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--color-mute)]';
    label.textContent = text;
    return label;
  }

  function makeMenuAction(id, label, handler, { disabled = false, rightText = '' } = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'ms-dropdown-item disabled:opacity-40 disabled:cursor-not-allowed';
    btn.setAttribute('role', 'menuitem');
    btn.disabled = disabled;

    const span = document.createElement('span');
    span.textContent = label;
    btn.append(span);

    if (rightText) {
      const tag = document.createElement('span');
      tag.className = 'text-xs font-mono text-[var(--color-body)]';
      tag.textContent = rightText;
      btn.append(tag);
    }

    btn.addEventListener('click', () => {
      closeAllMenus();
      handler?.();
    });
    return btn;
  }

  function makeMenuDivider() {
    const hr = document.createElement('div');
    hr.className = 'border-t border-[var(--color-hairline)] my-1';
    return hr;
  }

  function renderMoreMenu() {
    moreMenuList.replaceChildren();

    moreMenuList.append(
      makeMenuSectionLabel('Deck'),
      makeMenuAction('mob-new-deck', '+ New Deck', onNewDeck),
      makeMenuAction('mob-delete-deck', 'Delete Current Deck', onDeleteDeck, {
        disabled: !canDeleteDeck,
      }),
      makeMenuAction('mob-open-md', 'Open .md File', onOpenFile),
      makeMenuAction('mob-save-md', 'Save .md File', onSaveFile),
      makeMenuDivider(),
      makeMenuSectionLabel('View & Export'),
      makeMenuAction('mob-ratio', 'Aspect Ratio', onRatioToggle, { rightText: activeRatio }),
      makeMenuAction('mob-grid', 'Slide Overview Grid', onOverview),
      makeMenuAction('mob-presenter', 'Presenter View', onPresenterView),
      makeMenuAction('mob-export', 'Export HTML / PDF', onExport),
      makeMenuAction('mob-docs', 'User Manual / Docs', () => {
        window.location.href = '/docs.html';
      }),
      makeMenuDivider(),
      makeMenuSectionLabel('Theme')
    );

    for (const t of THEMES) {
      const selected = t.id === activeThemeId;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ms-dropdown-item';
      item.setAttribute('role', 'menuitemradio');
      item.setAttribute('aria-checked', String(selected));
      item.setAttribute('aria-selected', String(selected));
      item.dataset.themeId = t.id;

      const left = document.createElement('span');
      left.className = 'flex items-center gap-2.5 min-w-0';

      const swatch = document.createElement('span');
      swatch.className = 'w-2.5 h-2.5 rounded-full shrink-0';
      swatch.style.backgroundColor = t.swatch;
      swatch.style.border = `1px solid ${t.border}`;

      const name = document.createElement('span');
      name.textContent = t.label;

      left.append(swatch, name);
      item.append(left);
      if (selected) item.append(createCheckIcon());

      item.addEventListener('click', () => {
        closeAllMenus();
        onThemeChange?.(t.id);
      });

      moreMenuList.append(item);
    }
  }

  renderMoreMenu();
  moreDropdown.append(moreBtn, moreMenuList);

  const presentBtn = document.createElement('button');
  presentBtn.type = 'button';
  presentBtn.id = 'btn-present';
  presentBtn.className = 'ms-pill-btn ms-pill-btn-primary !px-3.5';
  presentBtn.textContent = 'Present';
  presentBtn.title = 'Start Fullscreen Presentation (F)';

  rightGroup.append(
    saveStateEl,
    themeDropdown,
    ratioBtn,
    overviewBtn,
    presenterBtn,
    exportBtn,
    docsLink,
    moreDropdown,
    presentBtn
  );

  headerEl.replaceChildren(leftGroup, rightGroup);

  function closeDeckMenu() {
    deckMenuList.hidden = true;
    deckMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function closeThemeMenu() {
    themeMenuList.hidden = true;
    themeBtn.setAttribute('aria-expanded', 'false');
  }

  function closeMoreMenu() {
    moreMenuList.hidden = true;
    moreBtn.setAttribute('aria-expanded', 'false');
  }

  function closeAllMenus() {
    closeDeckMenu();
    closeThemeMenu();
    closeMoreMenu();
  }

  deckMenuBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = deckMenuList.hidden;
    closeThemeMenu();
    closeMoreMenu();
    deckMenuList.hidden = !willOpen;
    deckMenuBtn.setAttribute('aria-expanded', String(willOpen));
  });

  themeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = themeMenuList.hidden;
    closeDeckMenu();
    closeMoreMenu();
    themeMenuList.hidden = !willOpen;
    themeBtn.setAttribute('aria-expanded', String(willOpen));
  });

  moreBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = moreMenuList.hidden;
    closeDeckMenu();
    closeThemeMenu();
    if (willOpen) renderMoreMenu();
    moreMenuList.hidden = !willOpen;
    moreBtn.setAttribute('aria-expanded', String(willOpen));
  });

  document.addEventListener('pointerdown', (event) => {
    if (
      !deckDropdown.contains(event.target) &&
      !themeDropdown.contains(event.target) &&
      !moreDropdown.contains(event.target)
    ) {
      closeAllMenus();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!deckMenuList.hidden) {
      event.preventDefault();
      closeDeckMenu();
      deckMenuBtn.focus();
    } else if (!themeMenuList.hidden) {
      event.preventDefault();
      closeThemeMenu();
      themeBtn.focus();
    } else if (!moreMenuList.hidden) {
      event.preventDefault();
      closeMoreMenu();
      moreBtn.focus();
    }
  });

  newDeckBtn.addEventListener('click', () => {
    closeAllMenus();
    onNewDeck?.();
  });
  deleteDeckBtn.addEventListener('click', () => {
    closeAllMenus();
    onDeleteDeck?.();
  });
  openBtn.addEventListener('click', () => {
    closeAllMenus();
    onOpenFile?.();
  });
  saveBtn.addEventListener('click', () => {
    closeAllMenus();
    onSaveFile?.();
  });
  ratioBtn.addEventListener('click', () => {
    closeAllMenus();
    onRatioToggle?.();
  });
  overviewBtn.addEventListener('click', () => {
    closeAllMenus();
    onOverview?.();
  });
  presenterBtn.addEventListener('click', () => {
    closeAllMenus();
    onPresenterView?.();
  });
  exportBtn.addEventListener('click', () => {
    closeAllMenus();
    onExport?.();
  });
  presentBtn.addEventListener('click', () => {
    closeAllMenus();
    onPresent?.();
  });

  return {
    setDecks(decks, activeId) {
      deckMenuList.replaceChildren();
      for (const deck of decks) {
        const selected = deck.id === activeId;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'ms-dropdown-item';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(selected));
        item.dataset.deckId = deck.id;

        const titleSpan = document.createElement('span');
        titleSpan.className = 'truncate';
        titleSpan.textContent = deck.title || 'Untitled Presentation';

        item.append(titleSpan);
        if (selected) {
          item.append(createCheckIcon());
        }

        item.addEventListener('click', () => {
          closeAllMenus();
          onSelectDeck?.(deck.id);
        });

        deckMenuList.append(item);
      }
      canDeleteDeck = decks.length > 1;
      deleteDeckBtn.disabled = !canDeleteDeck;
      if (!moreMenuList.hidden) renderMoreMenu();
    },

    setConfig(config) {
      if (!config) return;
      activeThemeId = config.theme || 'minimal-light';
      activeRatio = config.ratio || '16:9';
      const activeTheme = THEMES.find((t) => t.id === activeThemeId) || THEMES[0];
      themeBtnLabel.textContent = activeTheme.label;
      renderThemeMenu();
      ratioBtn.textContent = activeRatio;
      if (!moreMenuList.hidden) renderMoreMenu();
    },

    setSaveStatus(label) {
      saveStateEl.textContent = label;
    },
  };
}
