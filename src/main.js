import './styles/app.css';
import './themes/base.css';
import './themes/minimal-light.css';
import './themes/slate-dark.css';
import './themes/paper-serif.css';
import './themes/terminal.css';

import { deckState } from './core/state.js';
import { upsertFrontmatterField } from './core/splitter.js';
import { STARTER_DECK_MARKDOWN } from './core/starterDeck.js';
import {
  deleteDeck,
  getActiveDeckId,
  getDeck,
  isUsingStorageFallback,
  listDecks,
  saveDeck,
  setActiveDeckId,
} from './storage/db.js';
import { revokeAllAssetUrls } from './storage/assetManager.js';
import { openMarkdownFile, saveMarkdownFile } from './storage/fileIO.js';
import { createPresenterChannel } from './sync/presenterChannel.js';
import { initSplitPane } from './ui/splitPane.js';
import { createEditor } from './ui/editor.js';
import { createPreviewStage } from './ui/stage.js';
import { createToolbar } from './ui/toolbar.js';
import { createOverviewGrid } from './ui/overview.js';
import { createPresentationController } from './ui/fullscreen.js';
import { createExportModal } from './ui/exportModal.js';

function newDeckId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `deck-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function createBlankDeckMarkdown(title = 'New Presentation') {
  return `---
title: ${title}
theme: minimal-light
ratio: 16:9
paginate: true
transition: fade
---

<!-- layout: cover -->

# ${title}

Start writing slides separated by \`---\`

---

## Second Slide

- Point one
- Point two
`;
}

export async function bootstrap() {
  const root = document.getElementById('app');
  const toolbarEl = document.getElementById('app-toolbar');
  const mobileTabsEl = document.getElementById('mobile-pane-tabs');
  const workspaceEl = document.getElementById('workspace');
  const editorPaneEl = document.getElementById('editor-pane');
  const dividerEl = document.getElementById('split-divider');
  const previewPaneEl = document.getElementById('preview-pane');

  if (!root || !toolbarEl || !workspaceEl || !editorPaneEl || !dividerEl || !previewPaneEl) {
    return;
  }

  let activeMobilePane = 'editor';

  function applyMobilePaneVisibility() {
    if (activeMobilePane === 'editor') {
      editorPaneEl.classList.remove('hidden', 'md:flex');
      editorPaneEl.classList.add('flex', 'flex-1', 'w-full', 'md:w-auto');
      previewPaneEl.classList.remove('flex', 'flex-1', 'w-full', 'md:w-auto');
      previewPaneEl.classList.add('hidden', 'md:flex');
    } else {
      previewPaneEl.classList.remove('hidden', 'md:flex');
      previewPaneEl.classList.add('flex', 'flex-1', 'w-full', 'md:w-auto');
      editorPaneEl.classList.remove('flex', 'flex-1', 'w-full', 'md:w-auto');
      editorPaneEl.classList.add('hidden', 'md:flex');
    }
  }

  function setupMobilePaneTabs() {
    if (!mobileTabsEl) return;

    const pillTrack = document.createElement('div');
    pillTrack.className =
      'inline-flex p-0.5 rounded-full bg-[var(--color-canvas)] border border-[var(--color-hairline)] gap-1';
    pillTrack.setAttribute('role', 'tablist');
    pillTrack.setAttribute('aria-label', 'Workspace view');

    const editorTab = document.createElement('button');
    editorTab.type = 'button';
    editorTab.id = 'mobile-tab-editor';
    editorTab.setAttribute('role', 'tab');
    editorTab.textContent = 'Editor';

    const previewTab = document.createElement('button');
    previewTab.type = 'button';
    previewTab.id = 'mobile-tab-preview';
    previewTab.setAttribute('role', 'tab');
    previewTab.textContent = 'Preview';

    function syncTabStyles() {
      const isEditor = activeMobilePane === 'editor';
      editorTab.setAttribute('aria-selected', String(isEditor));
      previewTab.setAttribute('aria-selected', String(!isEditor));

      editorTab.className =
        'h-7 px-4 rounded-full text-xs font-medium cursor-pointer transition-colors ' +
        (isEditor
          ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
          : 'text-[var(--color-charcoal)] hover:text-[var(--color-ink)]');

      previewTab.className =
        'h-7 px-4 rounded-full text-xs font-medium cursor-pointer transition-colors ' +
        (!isEditor
          ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
          : 'text-[var(--color-charcoal)] hover:text-[var(--color-ink)]');

      applyMobilePaneVisibility();
    }

    editorTab.addEventListener('click', () => {
      activeMobilePane = 'editor';
      syncTabStyles();
    });

    previewTab.addEventListener('click', () => {
      activeMobilePane = 'preview';
      syncTabStyles();
      stage.rescale();
    });

    pillTrack.append(editorTab, previewTab);
    mobileTabsEl.replaceChildren(pillTrack);
    syncTabStyles();
  }

  let activeDeck = null;
  let allDecks = [];
  let currentFileHandle = null;
  let autosaveTimer = null;
  let isHydratingDeck = false;
  let presenterWindow = null;

  const splitPane = initSplitPane({
    containerEl: workspaceEl,
    leftEl: editorPaneEl,
    dividerEl,
    rightEl: previewPaneEl,
  });

  const stage = createPreviewStage({
    containerEl: previewPaneEl,
    onPrev: () => {
      const s = deckState.getState();
      deckState.setActiveSlide(s.activeSlideIndex - 1);
    },
    onNext: () => {
      const s = deckState.getState();
      deckState.setActiveSlide(s.activeSlideIndex + 1);
    },
  });

  const overview = createOverviewGrid({
    getState: () => deckState.getState(),
    onSelectSlide: (idx) => {
      deckState.setActiveSlide(idx);
    },
  });

  let editorRef = null;
  const exportModal = createExportModal({
    getState: () => deckState.getState(),
    onNotify: (msg, tone) => editorRef?.showNotice(msg, tone),
  });

  const presenterChannel = createPresenterChannel({
    deckId: 'default-deck',
    onMessage(msg) {
      if (msg.type === 'PRESENTER_READY') {
        const s = deckState.getState();
        presenterChannel.sendSyncState({
          slideIndex: s.activeSlideIndex,
          slides: s.slides,
          config: s.config,
        });
        return;
      }

      if (msg.type === 'NAVIGATE') {
        const s = deckState.getState();
        if (msg.action === 'prev') {
          deckState.setActiveSlide(s.activeSlideIndex - 1);
        } else if (msg.action === 'next') {
          deckState.setActiveSlide(s.activeSlideIndex + 1);
        } else if (msg.action === 'goto' && typeof msg.slideIndex === 'number') {
          deckState.setActiveSlide(msg.slideIndex);
        }
      }
    },
  });

  function openPresenterView() {
    const deckId = activeDeck?.id || 'default-deck';
    const url = `/presenter.html?deckId=${encodeURIComponent(deckId)}`;
    if (presenterWindow && !presenterWindow.closed) {
      presenterWindow.focus();
      const s = deckState.getState();
      presenterChannel.sendSyncState({
        slideIndex: s.activeSlideIndex,
        slides: s.slides,
        config: s.config,
      });
      return;
    }

    presenterWindow = window.open(
      url,
      'markslide-presenter',
      'popup=yes,width=1200,height=780'
    );

    if (!presenterWindow) {
      editor.showNotice(
        'Popup blocked by browser. Allow popups to open Presenter View.',
        'warning'
      );
    }
  }

  const presentation = createPresentationController({
    getState: () => deckState.getState(),
    onPrev: () => {
      const s = deckState.getState();
      deckState.setActiveSlide(s.activeSlideIndex - 1);
    },
    onNext: () => {
      const s = deckState.getState();
      deckState.setActiveSlide(s.activeSlideIndex + 1);
    },
    onFirst: () => deckState.setActiveSlide(0),
    onLast: () => {
      const s = deckState.getState();
      deckState.setActiveSlide(Math.max(0, s.slides.length - 1));
    },
    onToggleOverview: () => overview.toggle(),
    isOverviewOpen: () => overview.isOpen(),
    onCloseOverview: () => overview.close(),
    isModalOpen: () => exportModal.isOpen(),
    onCloseModal: () => exportModal.close(),
    onOpenPresenter: () => openPresenterView(),
    onSave: () => handleSaveToDisk(),
  });

  const editor = createEditor({
    containerEl: editorPaneEl,
    getDeckId: () => activeDeck?.id || 'default-deck',
    onInput: (markdown, line) => {
      toolbar.setSaveStatus('Saving…');
      deckState.syncCursorLine(line);
      deckState.setMarkdown(markdown);
      scheduleAutosave(markdown);
    },
    onCursorLine: (line) => {
      deckState.syncCursorLine(line);
    },
    onToggleSyncScroll: (enabled) => {
      deckState.setSyncScroll(enabled);
    },
    onSaveShortcut: () => {
      handleSaveToDisk();
    },
  });
  editorRef = editor;
  setupMobilePaneTabs();

  const toolbar = createToolbar({
    headerEl: toolbarEl,
    onSelectDeck: async (deckId) => {
      await flushAutosave();
      const target = await getDeck(deckId);
      if (target) await loadDeck(target);
    },
    onNewDeck: async () => {
      await flushAutosave();
      const count = allDecks.length + 1;
      const title = `Untitled Deck ${count}`;
      const created = await saveDeck({
        id: newDeckId(),
        title,
        markdown: createBlankDeckMarkdown(title),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      allDecks = await listDecks();
      await loadDeck(created);
      editor.focus();
    },
    onDeleteDeck: async () => {
      if (!activeDeck || allDecks.length <= 1) return;
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      await deleteDeck(activeDeck.id);
      allDecks = await listDecks();
      if (allDecks.length > 0) {
        await loadDeck(allDecks[0]);
      }
    },
    onOpenFile: async () => {
      try {
        const result = await openMarkdownFile();
        if (!result) return;
        await flushAutosave();
        currentFileHandle = result.fileHandle;
        const deckTitle = result.name.replace(/\.(md|markdown|txt)$/i, '');
        const created = await saveDeck({
          id: newDeckId(),
          title: deckTitle || 'Imported Deck',
          markdown: result.content,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        allDecks = await listDecks();
        await loadDeck(created);
        editor.showNotice(`Opened "${result.name}".`, 'info');
      } catch (err) {
        editor.showNotice(err instanceof Error ? err.message : 'Failed to open file', 'error');
      }
    },
    onSaveFile: () => {
      handleSaveToDisk();
    },
    onThemeChange: (nextTheme) => {
      const updated = upsertFrontmatterField(deckState.getState().rawMarkdown, 'theme', nextTheme);
      applyProgrammaticMarkdown(updated);
    },
    onRatioToggle: () => {
      const current = deckState.getState().config?.ratio === '4:3' ? '4:3' : '16:9';
      const nextRatio = current === '16:9' ? '4:3' : '16:9';
      const updated = upsertFrontmatterField(deckState.getState().rawMarkdown, 'ratio', nextRatio);
      applyProgrammaticMarkdown(updated);
    },
    onPresent: () => {
      presentation.enter();
    },
    onPresenterView: () => {
      openPresenterView();
    },
    onOverview: () => {
      overview.toggle();
    },
    onExport: () => {
      exportModal.open();
    },
  });

  async function persistDeckSnapshot(markdown) {
    if (!activeDeck) return;
    const state = deckState.getState();
    const nextTitle = state.config?.title || activeDeck.title || 'Untitled Presentation';
    const titleChanged = nextTitle !== activeDeck.title;

    activeDeck = await saveDeck({
      ...activeDeck,
      title: nextTitle,
      markdown,
      updatedAt: Date.now(),
    });

    if (titleChanged) {
      allDecks = await listDecks();
      toolbar.setDecks(allDecks, activeDeck.id);
    }
    toolbar.setSaveStatus('Saved');
  }

  function scheduleAutosave(markdown) {
    if (isHydratingDeck) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      persistDeckSnapshot(markdown);
    }, 350);
  }

  async function flushAutosave() {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
      await persistDeckSnapshot(deckState.getState().rawMarkdown);
    }
  }

  function applyProgrammaticMarkdown(nextMarkdown) {
    editor.setValue(nextMarkdown);
    toolbar.setSaveStatus('Saving…');
    deckState.setMarkdown(nextMarkdown, { immediate: true }).then(() => {
      persistDeckSnapshot(nextMarkdown);
    });
  }

  async function handleSaveToDisk() {
    try {
      await flushAutosave();
      const state = deckState.getState();
      const suggested = `${state.config?.title || activeDeck?.title || 'presentation'}.md`;
      const res = await saveMarkdownFile(state.rawMarkdown, suggested, currentFileHandle);
      if (res.saved) {
        currentFileHandle = res.fileHandle;
        toolbar.setSaveStatus('Saved');
        editor.showNotice(`Saved "${res.name}".`, 'info');
      }
    } catch (err) {
      editor.showNotice(err instanceof Error ? err.message : 'Failed to save file', 'error');
    }
  }

  async function loadDeck(deck) {
    isHydratingDeck = true;
    revokeAllAssetUrls();
    activeDeck = deck;
    currentFileHandle = null;
    setActiveDeckId(deck.id);
    deckState.setDeckId(deck.id);
    presenterChannel.setDeckId(deck.id);
    editor.setValue(deck.markdown, { resetCursor: true });
    toolbar.setDecks(allDecks, deck.id);
    await deckState.setMarkdown(deck.markdown, { immediate: true });
    toolbar.setSaveStatus('Saved');
    isHydratingDeck = false;
  }

  let lastBroadcastSignature = '';

  deckState.subscribe((state) => {
    toolbar.setConfig(state.config);
    editor.setCompileStats(state.lastCompileStats, state.slides.length);
    stage.update(state);
    overview.update();
    presentation.update();

    const syncSig = `${state.deckId}:${state.activeSlideIndex}:${state.config?.theme}:${state.config?.ratio}:${state.config?.paginate}:${state.slides.map((s) => s.hash).join(',')}`;
    if (state.slides.length > 0 && syncSig !== lastBroadcastSignature) {
      lastBroadcastSignature = syncSig;
      presenterChannel.sendSyncState({
        slideIndex: state.activeSlideIndex,
        slides: state.slides,
        config: state.config,
      });
    }

    if (!isHydratingDeck && activeDeck && state.config?.title && state.config.title !== activeDeck.title) {
      activeDeck.title = state.config.title;
      saveDeck({
        ...activeDeck,
        title: state.config.title,
        markdown: state.rawMarkdown,
        updatedAt: Date.now(),
      }).then(async () => {
        allDecks = await listDecks();
        toolbar.setDecks(allDecks, activeDeck.id);
      });
    }
  });

  // Hydrate decks from IndexedDB (or fallback localStorage)
  allDecks = await listDecks();
  if (allDecks.length === 0) {
    const starter = await saveDeck({
      id: newDeckId(),
      title: 'Welcome to Markslide',
      markdown: STARTER_DECK_MARKDOWN,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    allDecks = [starter];
  }

  const preferredId = getActiveDeckId();
  const initialDeck = allDecks.find((d) => d.id === preferredId) || allDecks[0];
  await loadDeck(initialDeck);

  if (isUsingStorageFallback()) {
    editor.showNotice(
      'IndexedDB unavailable in this context; using localStorage fallback for text decks.',
      'warning'
    );
  }

  window.addEventListener('pagehide', () => {
    revokeAllAssetUrls();
    presenterChannel.close();
    exportModal.destroy();
    presentation.destroy();
    overview.destroy();
    splitPane.destroy();
    stage.destroy();
    editor.destroy();
    deckState.destroy();
  });

  root.dataset.ready = 'phase-5';
}

bootstrap();
