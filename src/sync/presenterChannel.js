/**
 * Real-time BroadcastChannel synchronization between Main Stage and Presenter View.
 * Channels are scoped per `deckId` (`markslide:presenter:<deckId>`).
 */

function channelNameForDeck(deckId) {
  return `markslide:presenter:${deckId || 'default-deck'}`;
}

export function createPresenterChannel({ deckId = 'default-deck', onMessage } = {}) {
  let currentDeckId = deckId;
  /** @type {BroadcastChannel | null} */
  let channel = null;

  function bindChannel(targetDeckId) {
    if (channel) {
      channel.close();
      channel = null;
    }

    currentDeckId = targetDeckId || 'default-deck';
    if (typeof BroadcastChannel !== 'function') return;

    channel = new BroadcastChannel(channelNameForDeck(currentDeckId));
    channel.addEventListener('message', (event) => {
      if (event.data && typeof event.data === 'object') {
        onMessage?.(event.data);
      }
    });
  }

  bindChannel(deckId);

  function post(payload) {
    if (!channel) return;
    channel.postMessage({
      ...payload,
      deckId: currentDeckId,
      timestamp: Date.now(),
    });
  }

  return {
    getDeckId: () => currentDeckId,

    isSupported: () => typeof BroadcastChannel === 'function',

    setDeckId(nextDeckId) {
      if (!nextDeckId || nextDeckId === currentDeckId) return;
      post({ type: 'SWITCH_DECK', nextDeckId });
      bindChannel(nextDeckId);
    },

    rebind(nextDeckId) {
      bindChannel(nextDeckId);
    },

    sendSyncState({ slideIndex, slides, config }) {
      // Send clean serializable slide snapshots
      const serializableSlides = (slides || []).map((s) => ({
        index: s.index,
        hash: s.hash,
        html: s.html,
        notes: s.notes || '',
        directives: s.directives || { layout: 'default' },
      }));

      post({
        type: 'SYNC_STATE',
        slideIndex: Number(slideIndex) || 0,
        slides: serializableSlides,
        config: {
          title: config?.title || 'Untitled Presentation',
          theme: config?.theme || 'minimal-light',
          ratio: config?.ratio === '4:3' ? '4:3' : '16:9',
          paginate: config?.paginate !== false,
          transition: config?.transition || 'fade',
        },
        theme: config?.theme || 'minimal-light',
      });
    },

    sendReady() {
      post({ type: 'PRESENTER_READY' });
    },

    sendNavigate(action, slideIndex) {
      post({ type: 'NAVIGATE', action, slideIndex });
    },

    close() {
      if (channel) {
        channel.close();
        channel = null;
      }
    },
  };
}
