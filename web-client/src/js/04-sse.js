// =========================================================================
  // 3. REUSABLE SSE MANAGER
  // =========================================================================
  const sseManager = {
    eventSource: null,
    currentPin: null,

    connect(pin) {
      this.disconnect();
      this.currentPin = pin;
      this.eventSource = new EventSource(`${API_BASE}/api/events?pin=${encodeURIComponent(pin)}`);

      this.eventSource.onopen = () => {
        console.log(`[SSE] Connected to room [${pin}]`);
      };

      this.eventSource.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          this.handleEvent(data);
        } catch (err) {
          console.error('[SSE] JSON parse error', err);
        }
      };

      this.eventSource.onerror = (err) => {
        console.warn('[SSE] Connection warning', err);
      };
    },

    disconnect() {
      if (this.eventSource) {
        this.eventSource.close();
        this.eventSource = null;
      }
      this.currentPin = null;
    },

    handleEvent(data) {
      switch (data.type) {
        case 'CONNECTED':
          console.log('[SSE] Room connected:', data.pin);
          break;

        case 'PEERS_UPDATED':
          if (appState.view === 'discovery') {
            refreshDiscoveryPeers();
          }
          break;

        case 'PAIR_REQUEST':
          handleIncomingPairRequest(data.senderName, data.pin, data.senderAvatar, data.senderDeviceId);
          break;

        case 'PAIR_RESPONSE':
          handlePairResponse(data.accepted, data.receiverName, data.receiverAvatar, data.receiverDeviceId);
          break;

        case 'TRANSFER_START':
          handleReceiverTransferStart(data);
          break;

        case 'TRANSFER_PROGRESS':
        case 'UPLOAD_PROGRESS':
          handleReceiverTransferProgress(data);
          break;

        case 'FILE_AVAILABLE':
          handleReceiverFileAvailable(data);
          break;

        default:
          console.log('[SSE] Unknown event type:', data.type);
      }
    },
  };
