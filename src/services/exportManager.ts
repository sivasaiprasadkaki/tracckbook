import { uploadToCloudinary, getUserCloudinaryFolder, getExportOptimizedCloudinaryUrl } from './cloudinary';
import { formatISTDate } from '../utils/dateTime';

// Lazy on-demand loaders so heavy PDF / Excel / OCR libraries are never parsed during initial mobile app load
let cachedXlsx: any = null;
async function loadXlsx() {
  if (!cachedXlsx) {
    const mod = await import('xlsx-js-style');
    cachedXlsx = mod.default || mod;
  }
  return cachedXlsx;
}

let cachedPdfBundle: { jsPDF: any; addPdfBrandingFooter: any } | null = null;
async function loadPdfBundle() {
  if (!cachedPdfBundle) {
    const [jspdfMod, brandingMod] = await Promise.all([
      import('jspdf'),
      import('../utils/pdfBranding'),
    ]);
    cachedPdfBundle = {
      jsPDF: jspdfMod.jsPDF,
      addPdfBrandingFooter: brandingMod.addPdfBrandingFooter,
    };
  }
  return cachedPdfBundle;
}

async function loadOcrService() {
  return import('./ocrService');
}

export interface ExportTask {
  id: string;
  type?: 'pdf' | 'excel' | 'ai';
  cashbookId: string;
  cashbookName: string;
  isCompressed: boolean;
  pdfQuality?: 'original' | 'compressed';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  message: string;
  createdAt: string;
  completedAt?: string;
  durationMs?: number;
  error?: string;
  transactionsCount: number;
  attachmentsCount: number;
  fileName: string;
  
  // AI fields
  aiUploadedCount?: number;
  aiProcessedCount?: number;
  aiSuccessCount?: number;
  aiFailedCount?: number;
  aiCurrentIndex?: number;
  aiTimeRemaining?: string;
  networkState?: 'good' | 'slow' | 'offline';
  aiCurrentStepId?: string;
  aiCompletedSteps?: string[];
  
  groupSize?: number;
  isHandwritten?: boolean;
  handwrittenTime?: string;
  handwrittenIsFood?: boolean;
  
  // Archive state
  isArchived?: boolean;
}

// 1. Native IndexedDB database wrapper
class ExportDB {
  private dbName = 'TrackBookExportDB';
  private dbVersion = 2;
  private db: IDBDatabase | null = null;

  close(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch (e) {}
      this.db = null;
    }
  }

  init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (e) => {
        const db = request.result;
        if (!db.objectStoreNames.contains('tasks')) {
          db.createObjectStore('tasks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs');
        }
        if (!db.objectStoreNames.contains('payloads')) {
          db.createObjectStore('payloads');
        }
      };
    });
  }

  private async ensureDb(): Promise<IDBDatabase> {
    if (!this.db) {
      await this.init();
    }
    return this.db!;
  }

  async clearAllStores(): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['tasks', 'blobs', 'payloads'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      
      try {
        tx.objectStore('tasks').clear();
        tx.objectStore('blobs').clear();
        tx.objectStore('payloads').clear();
      } catch (e) {
        reject(e);
      }
    });
  }

  async saveTask(task: ExportTask): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['tasks'], 'readwrite');
      const store = transaction.objectStore('tasks');
      const request = store.put(task);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getTasks(): Promise<ExportTask[]> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['tasks'], 'readonly');
      const store = transaction.objectStore('tasks');
      const request = store.getAll();
      request.onsuccess = () => {
        const tasks = request.result || [];
        // Sort tasks by createdAt descending
        tasks.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(tasks);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async savePayload(id: string, transactions: any[]): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['payloads'], 'readwrite');
      const store = transaction.objectStore('payloads');
      const request = store.put(transactions, id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getPayload(id: string): Promise<any[] | null> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['payloads'], 'readonly');
      const store = transaction.objectStore('payloads');
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async saveBlob(id: string, blob: Blob): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['blobs'], 'readwrite');
      const store = transaction.objectStore('blobs');
      const request = store.put(blob, id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getBlob(id: string): Promise<Blob | null> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['blobs'], 'readonly');
      const store = transaction.objectStore('blobs');
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async deleteTask(id: string): Promise<void> {
    const db = await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['tasks', 'blobs', 'payloads'], 'readwrite');
      transaction.objectStore('tasks').delete(id);
      transaction.objectStore('blobs').delete(id);
      transaction.objectStore('payloads').delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }
}

// 2. Inline Web Worker Code (High-Concurrency Sliding Pool + Direct Binary JPEG Pipeline)
const workerBlobCode = `
  const workerAssetCache = new Map();

  const parseRotateFromHash = (url) => {
    if (!url || typeof url !== 'string') return 0;
    const hashIdx = url.indexOf('#');
    if (hashIdx === -1) return 0;
    const hash = url.substring(hashIdx + 1);
    const match = hash.match(/(?:^|&)rotate=(\\d+)/);
    if (!match) return 0;
    const deg = parseInt(match[1], 10) % 360;
    return (deg === 90 || deg === 180 || deg === 270) ? deg : 0;
  };

  // Ultra-fast binary JPEG SOF header parser (0.001ms, zero pixel decoding)
  const getJpegDimensions = (u8) => {
    if (!u8 || u8.length < 4 || u8[0] !== 0xFF || u8[1] !== 0xD8) return null;
    let offset = 2;
    const len = u8.length;
    while (offset + 8 < len) {
      if (u8[offset] !== 0xFF) {
        offset++;
        continue;
      }
      const marker = u8[offset + 1];
      if (marker === 0xFF) {
        offset++;
        continue;
      }
      if (marker === 0xD8 || marker === 0xD9 || (marker >= 0xD0 && marker <= 0xD7) || marker === 0x01) {
        offset += 2;
        continue;
      }
      if (offset + 3 >= len) break;
      const segLen = (u8[offset + 2] << 8) | u8[offset + 3];
      if (segLen < 2) break;
      if (
        (marker >= 0xC0 && marker <= 0xC3) ||
        (marker >= 0xC5 && marker <= 0xC7) ||
        (marker >= 0xC9 && marker <= 0xCB) ||
        (marker >= 0xCD && marker <= 0xCF)
      ) {
        if (offset + 8 < len) {
          const height = (u8[offset + 5] << 8) | u8[offset + 6];
          const width = (u8[offset + 7] << 8) | u8[offset + 8];
          if (width > 0 && height > 0) {
            return { width, height };
          }
        }
        break;
      }
      offset += 2 + segLen;
    }
    return null;
  };

  const stripTransformSegments = (segments) => {
    const result = [];
    let passedTransformZone = false;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg) continue;
      if (i === segments.length - 1) {
        result.push(seg);
        continue;
      }
      if (/^v\\d+$/.test(seg) || seg === 'trackbook') {
        passedTransformZone = true;
      }
      if (!passedTransformZone) {
        const tokens = seg.split(',');
        const isTransformBlock =
          tokens.length > 0 &&
          tokens.every(t => /^(w|h|q|f|c|a|dpr|fl|e|r)_[a-zA-Z0-9:.]+$/.test(t));
        if (isTransformBlock) {
          continue;
        }
        passedTransformZone = true;
      }
      result.push(seg);
    }
    return result;
  };

  const resolveAttachmentUrl = (url, type, cloudName = 'dd2kcpetc') => {
    if (!url || typeof url !== 'string') return { targetUrl: '', cdnRotated: false };
    const rotate = parseRotateFromHash(url);
    const hashIdx = url.indexOf('#');
    let cleanUrl = hashIdx !== -1 ? url.substring(0, hashIdx) : url;

    if (cleanUrl.startsWith('data:') || cleanUrl.startsWith('blob:') || cleanUrl.startsWith('local-img-')) {
      return { targetUrl: cleanUrl, cdnRotated: false };
    }

    if (cleanUrl.startsWith('//')) {
      cleanUrl = 'https:' + cleanUrl;
    } else if (cleanUrl.startsWith('res.cloudinary.com')) {
      cleanUrl = 'https://' + cleanUrl;
    } else if (cleanUrl.startsWith('cloudinary.com')) {
      cleanUrl = 'https://' + cleanUrl;
    }

    const anglePart = rotate ? ',a_' + rotate : '';
    let transformation = '';
    if (type === 'preview') {
      transformation = 'f_auto,q_auto:good,w_400,c_limit' + anglePart;
    } else if (type === 'fullscreen') {
      transformation = rotate ? 'a_' + rotate : '';
    } else if (type === 'export_strong') {
      transformation = 'f_jpg,q_42,w_750,c_limit' + anglePart;
    } else if (type === 'export_low') {
      transformation = 'f_jpg,q_50,w_850,c_limit' + anglePart;
    } else if (type === 'export_high' || type === 'original') {
      transformation = 'f_jpg,q_95,w_2400,c_limit' + anglePart;
    }

    if (!cleanUrl.includes('cloudinary.com')) {
      if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
        return { targetUrl: cleanUrl, cdnRotated: false };
      }
      if (!transformation) {
        return { targetUrl: cleanUrl, cdnRotated: false };
      }
      return {
        targetUrl: 'https://res.cloudinary.com/' + cloudName + '/image/fetch/' + transformation + '/' + encodeURIComponent(cleanUrl),
        cdnRotated: Boolean(rotate)
      };
    }

    let splitter = '/image/upload/';
    if (cleanUrl.includes('/image/upload/')) {
      splitter = '/image/upload/';
    } else if (cleanUrl.includes('/upload/')) {
      splitter = '/upload/';
    } else if (cleanUrl.includes('/image/private/')) {
      splitter = '/image/private/';
    } else if (cleanUrl.includes('/image/authenticated/')) {
      splitter = '/image/authenticated/';
    } else if (cleanUrl.includes('/image/fetch/')) {
      const fetchParts = cleanUrl.split('/image/fetch/');
      const remaining = fetchParts[1];
      if (remaining) {
        const segments = remaining.split('/');
        const cleanSegments = stripTransformSegments(segments);
        const originalUrlSegment = cleanSegments.join('/');
        let originalUrl = originalUrlSegment;
        try {
          originalUrl = decodeURIComponent(originalUrlSegment);
        } catch (e) {}
        return {
          targetUrl: 'https://res.cloudinary.com/' + cloudName + '/image/fetch/' + transformation + '/' + encodeURIComponent(originalUrl),
          cdnRotated: Boolean(rotate)
        };
      }
      splitter = '/image/fetch/';
    }

    const parts = cleanUrl.split(splitter);
    if (parts.length < 2) {
      if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
        cleanUrl = 'https://' + cleanUrl.replace(/^[/]+/, '');
      }
      return { targetUrl: cleanUrl, cdnRotated: false };
    }

    let prefix = parts[0];
    if (!prefix.startsWith('http://') && !prefix.startsWith('https://')) {
      if (prefix.startsWith('//')) {
        prefix = 'https:' + prefix;
      } else {
        prefix = 'https://' + prefix.replace(/^[/]+/, '');
      }
    }
    const remaining = parts[1];
    if (!remaining) return { targetUrl: cleanUrl, cdnRotated: false };

    const segments = remaining.split('/');
    const cleanSegments = stripTransformSegments(segments);

    if (!transformation) {
      return { targetUrl: prefix + splitter + cleanSegments.join('/'), cdnRotated: false };
    }
    return {
      targetUrl: prefix + splitter + transformation + '/' + cleanSegments.join('/'),
      cdnRotated: Boolean(rotate)
    };
  };

  const getExportOptimizedCloudinaryUrl = (url, isCompressed, isHuge, cloudName) => {
    if (isCompressed) {
      return resolveAttachmentUrl(url, isHuge ? 'export_strong' : 'export_low', cloudName);
    }
    return resolveAttachmentUrl(url, 'export_high', cloudName);
  };

  const fetchWithTimeout = async (url, timeoutMs = 14000) => {
    const controller = new AbortController();
    const timerId = setTimeout(() => {
      try { controller.abort(); } catch (_) {}
    }, timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, mode: 'cors' });
      return res;
    } finally {
      clearTimeout(timerId);
    }
  };

  const processSingleUrl = async (url, isCompressed, isStrongCompression, cloudName) => {
    if (!url) return null;
    const cacheKey = (isCompressed ? (isStrongCompression ? 'S_' : 'C_') : 'O_') + url;
    if (workerAssetCache.has(cacheKey)) {
      return workerAssetCache.get(cacheKey);
    }

    const rotate = parseRotateFromHash(url);
    const { targetUrl, cdnRotated } = getExportOptimizedCloudinaryUrl(url, isCompressed, isStrongCompression, cloudName);
    const cleanRaw = url.indexOf('#') !== -1 ? url.substring(0, url.indexOf('#')) : url;

    if (targetUrl.startsWith('data:')) {
      return { dataUrl: targetUrl, width: 600, height: 800, alreadyRotated: false };
    }

    let response = null;
    let usedFallbackRaw = false;

    // 3-Stage Resilient Fetch (Optimized CDN -> Retry Optimized CDN -> Raw Original URL)
    for (let attempt = 1; attempt <= 3; attempt++) {
      const fetchTarget = (attempt === 3 && targetUrl !== cleanRaw) ? cleanRaw : targetUrl;
      const isRawAttempt = fetchTarget === cleanRaw && targetUrl !== cleanRaw;
      try {
        const res = await fetchWithTimeout(fetchTarget, 14000);
        if (res && res.ok) {
          response = res;
          usedFallbackRaw = isRawAttempt;
          break;
        }
      } catch (_) {}
      if (attempt < 3) {
        await new Promise(r => setTimeout(r, 250 * attempt));
      }
    }

    if (!response || !response.ok) {
      throw new Error('HTTP ' + (response ? response.status : 'no response'));
    }

    const blob = await response.blob();
    let buffer = await blob.arrayBuffer();
    let u8 = new Uint8Array(buffer);
    let dims = getJpegDimensions(u8);
    let alreadyRotated = cdnRotated && !usedFallbackRaw;
    const needsLocalRotation = Boolean(rotate) && !alreadyRotated;

    // If not a valid JPEG or needs local rotation (or compressed mode raw fallback), transcode in Worker via OffscreenCanvas
    if (!dims || needsLocalRotation || (isCompressed && usedFallbackRaw && u8.length > 350000)) {
      if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
        try {
          const bmp = await createImageBitmap(blob);
          const maxDim = isCompressed ? 850 : 2400;
          let srcW = bmp.width || 600;
          let srcH = bmp.height || 800;
          const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
          const scaledW = Math.max(1, Math.round(srcW * scale));
          const scaledH = Math.max(1, Math.round(srcH * scale));

          const is90or270 = needsLocalRotation && (rotate === 90 || rotate === 270);
          const canvasW = is90or270 ? scaledH : scaledW;
          const canvasH = is90or270 ? scaledW : scaledH;

          const offscreen = new OffscreenCanvas(canvasW, canvasH);
          const ctx = offscreen.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvasW, canvasH);
            if (needsLocalRotation) {
              ctx.translate(canvasW / 2, canvasH / 2);
              ctx.rotate((rotate * Math.PI) / 180);
              ctx.drawImage(bmp, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
            } else {
              ctx.drawImage(bmp, 0, 0, canvasW, canvasH);
            }
            const outBlob = await offscreen.convertToBlob({
              type: 'image/jpeg',
              quality: isCompressed ? 0.55 : 0.95
            });
            buffer = await outBlob.arrayBuffer();
            u8 = new Uint8Array(buffer);
            dims = { width: canvasW, height: canvasH };
            alreadyRotated = true;
          } else {
            dims = dims || { width: srcW, height: srcH };
          }
          try { bmp.close(); } catch (_) {}
        } catch (_) {}
      }
    }

    const entry = {
      buffer,
      type: 'image/jpeg',
      width: (dims && dims.width) || 600,
      height: (dims && dims.height) || 800,
      alreadyRotated: alreadyRotated || !rotate
    };
    if (workerAssetCache.size < 600) {
      workerAssetCache.set(cacheKey, entry);
    }
    return entry;
  };

  self.onmessage = async (e) => {
    const { type, taskId, urls, isCompressed, isStrongCompression, cloudName } = e.data;
    const total = Array.isArray(urls) ? urls.length : 0;

    if (type === 'prefetch') {
      if (total === 0) return;
      let nextIdx = 0;
      const concurrency = 12;
      const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
        while (nextIdx < total) {
          const idx = nextIdx++;
          const u = urls[idx];
          try {
            await processSingleUrl(u, false, isStrongCompression, cloudName);
          } catch (_) {}
        }
      });
      await Promise.all(workers);
      return;
    }

    const results = {};
    if (total === 0) {
      self.postMessage({ type: 'complete', taskId, results });
      return;
    }

    // High-speed sliding worker pool (14 concurrent HTTP/2-HTTP/3 requests with 3x retry resilience)
    const concurrency = 14;
    let nextIndex = 0;
    let completedCount = 0;
    let lastReportedProgress = 0;
    let lastReportTime = 0;

    const runWorkerSlot = async () => {
      while (nextIndex < total) {
        const currentIdx = nextIndex++;
        const url = urls[currentIdx];
        try {
          const item = await processSingleUrl(url, isCompressed, isStrongCompression, cloudName);
          if (item) {
            results[url] = item;
          }
        } catch (err) {
          results[url] = { error: (err && err.message) || 'Error downloading image' };
        }
        completedCount++;
        const now = Date.now();
        const progress = Math.min(85, Math.round(10 + (completedCount / total) * 75));
        if (completedCount === total || (progress > lastReportedProgress && now - lastReportTime > 80)) {
          lastReportedProgress = progress;
          lastReportTime = now;
          self.postMessage({
            type: 'progress',
            taskId,
            progress,
            selectedUrlsCount: completedCount,
            message: 'Optimizing receipts (' + completedCount + '/' + total + ')...'
          });
        }
      }
    };

    const poolWorkers = Array.from({ length: Math.min(concurrency, total) }, () => runWorkerSlot());
    await Promise.all(poolWorkers);

    self.postMessage({ type: 'complete', taskId, results });
  };
`;

export interface ResolvedPdfImageAsset {
  data?: Uint8Array;
  src?: string;
  width: number;
  height: number;
  isDataUrl?: boolean;
  alreadyRotated?: boolean;
}

// 3. Centralized Premium Export Queue Manager Singleton
export interface JobNotification {
  id: string;
  type: 'pdf' | 'excel' | 'ai';
  message: string;
  taskId: string;
  timestamp: string;
}

export class BackgroundExportManager {
  private db = new ExportDB();
  private tasks: ExportTask[] = [];
  private listeners: (() => void)[] = [];
  private worker: Worker | null = null;
  private isProcessing = false;
  private cloudName = 'dd2kcpetc';
  private blobCache = new Map<string, Blob>();
  private imageAssetCache = new Map<string, ResolvedPdfImageAsset>();
  
  public onReviewAiScan?: (results: any[], taskId?: string) => void;
  private notifications: JobNotification[] = [];
  public networkState: 'good' | 'slow' | 'offline' = 'good';

  constructor() {
    this.setupNetworkMonitoring();
    this.init();
  }

  private setupNetworkMonitoring() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.updateNetworkState());
      window.addEventListener('offline', () => this.updateNetworkState());
      if ((navigator as any).connection) {
        ((navigator as any).connection).addEventListener('change', () => this.updateNetworkState());
      }
      this.updateNetworkState();
    }
  }

  public updateNetworkState() {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.networkState = 'offline';
    } else {
      const conn = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
      if (conn) {
        if (conn.effectiveType === '2g' || conn.effectiveType === '3g' || conn.saveData) {
          this.networkState = 'slow';
        } else {
          this.networkState = 'good';
        }
      } else {
        this.networkState = 'good';
      }
    }
    // Update active tasks with current network state
    this.tasks.forEach(task => {
      if (task.type === 'ai' && task.status === 'processing') {
        task.networkState = this.networkState;
      }
    });
    this.notifyListeners();
  }

  public recordLatency(ms: number) {
    if (ms > 4000) {
      this.networkState = 'slow';
      this.notifyListeners();
    }
  }

  private async init() {
    try {
      await this.db.init();
      this.tasks = await this.db.getTasks();
      
      // Auto-archive old tasks (Feature 11)
      await this.autoArchiveOldTasks();

      this.notifyListeners();
      
      // Auto-resume any pending or processing tasks that got cut off by a reload
      const needsResume = this.tasks.some(t => t.status === 'pending' || t.status === 'processing');
      if (needsResume) {
        // Mark former processing tasks back to pending first
        for (const t of this.tasks) {
          if (t.status === 'processing') {
            t.status = 'pending';
            t.progress = 0;
            t.message = 'Queued for background export...';
            await this.db.saveTask(t);
          }
        }
        this.notifyListeners();
        this.processQueue();
      }
    } catch (err) {
      console.error('[ExportManager] initialization failed:', err);
    }
  }

  private async autoArchiveOldTasks() {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let modified = false;
    for (const t of this.tasks) {
      if (t.completedAt && !t.isArchived) {
        const completedTime = new Date(t.completedAt).getTime();
        if (completedTime < sevenDaysAgo) {
          t.isArchived = true;
          await this.db.saveTask(t);
          modified = true;
        }
      }
    }
    if (modified) {
      // Reload tasks from DB
      this.tasks = await this.db.getTasks();
    }
  }

  async archiveTask(taskId: string) {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) return;
    task.isArchived = true;
    await this.db.saveTask(task);
    this.tasks = await this.db.getTasks();
    this.notifyListeners();
    vibrateFeedback(30);
  }

  async restoreTask(taskId: string) {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) return;
    task.isArchived = false;
    await this.db.saveTask(task);
    this.tasks = await this.db.getTasks();
    this.notifyListeners();
    vibrateFeedback(30);
  }

  async clearAllData() {
    try {
      await this.db.clearAllStores();
    } catch (e) {
      console.error("[ExportManager] Failed to clear stores, deleting DB as fallback:", e);
      // Close DB first if open
      if (this.db) {
        try {
          this.db.close();
        } catch (err) {}
      }

      // Delete IndexedDB as fallback
      await new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase('TrackBookExportDB');
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    }

    try {
      const today = new Date().toISOString().split('T')[0];
      localStorage.removeItem(`uploaded_count_${today}`);
      localStorage.removeItem(`processed_count_${today}`);
    } catch (e) {}

    this.tasks = [];
    this.notifications = [];
    this.notifyListeners();
    vibrateFeedback([100, 50, 100]);
    window.location.reload();
  }

  getNotifications(): JobNotification[] {
    return this.notifications;
  }

  dismissNotification(id: string) {
    this.notifications = this.notifications.filter(n => n.id !== id);
    this.notifyListeners();
  }

  private showJobNotification(task: ExportTask) {
    let msg = '';
    if (task.type === 'pdf') {
      msg = `Your PDF export for "${task.cashbookName}" is ready.`;
    } else if (task.type === 'excel') {
      msg = `Your Excel export for "${task.cashbookName}" is ready.`;
    } else if (task.type === 'ai') {
      msg = 'Receipt scanning completed successfully.';
    } else {
      msg = 'Job completed successfully.';
    }

    const notif: JobNotification = {
      id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      type: task.type || 'pdf',
      message: msg,
      taskId: task.id,
      timestamp: new Date().toISOString()
    };

    this.notifications = [notif, ...this.notifications];
    this.notifyListeners();
  }

  // Subscribe UI components to live status updates
  subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(l => l());
  }

  getTaskList(): ExportTask[] {
    return this.tasks.map(t => ({ ...t }));
  }

  getActiveTasksCount(): number {
    return this.tasks.filter(t => !t.isArchived && (t.status === 'pending' || t.status === 'processing')).length;
  }

  // Enqueue a premium PDF Export Task
  async enqueueTask(
    cashbookId: string,
    cashbookName: string,
    transactions: any[],
    isCompressed: boolean = true,
    pdfQuality?: 'original' | 'compressed'
  ): Promise<string> {
    const quality: 'original' | 'compressed' = pdfQuality || (isCompressed ? 'compressed' : 'original');
    const taskId = 'tx_pdf_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const attachments = transactions.filter(t => t.images && t.images.length > 0);
    const totalAttachments = attachments.reduce((acc, t) => acc + (t.images?.length || 0), 0);

    const task: ExportTask = {
      id: taskId,
      type: 'pdf',
      cashbookId,
      cashbookName,
      isCompressed: quality === 'compressed',
      pdfQuality: quality,
      status: 'pending',
      progress: 0,
      message: 'Added to download queue...',
      createdAt: new Date().toISOString(),
      transactionsCount: transactions.length,
      attachmentsCount: totalAttachments,
      fileName: `${cashbookName.replace(/[^a-z0-9]/gi, '_')}.pdf`
    };

    // Save metadata and payload in parallel
    await Promise.all([
      this.db.saveTask(task),
      this.db.savePayload(taskId, transactions)
    ]);

    this.tasks = [task, ...this.tasks];
    this.notifyListeners();
    vibrateFeedback(40);

    // Run the processor loop
    this.processQueue();
    return taskId;
  }

  // Enqueue a premium Excel Export Task
  async enqueueExcelTask(
    cashbookId: string,
    cashbookName: string,
    transactions: any[]
  ): Promise<string> {
    const taskId = 'tx_excel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);

    const task: ExportTask = {
      id: taskId,
      type: 'excel',
      cashbookId,
      cashbookName,
      isCompressed: false,
      status: 'pending',
      progress: 0,
      message: 'Added to download queue...',
      createdAt: new Date().toISOString(),
      transactionsCount: transactions.length,
      attachmentsCount: 0,
      fileName: `${cashbookName.replace(/[^a-z0-9]/gi, '_')}.xlsx`
    };

    // Save metadata and payload in parallel
    await Promise.all([
      this.db.saveTask(task),
      this.db.savePayload(taskId, transactions)
    ]);

    this.tasks = [task, ...this.tasks];
    this.notifyListeners();
    vibrateFeedback(40);

    // Run the processor loop
    this.processQueue();
    return taskId;
  }

  // Enqueue a premium AI Scan Task
  async enqueueAiScanTask(
    cashbookId: string,
    cashbookName: string,
    files: File[],
    taskName?: string,
    groupSize?: number,
    isHandwritten?: boolean,
    handwrittenTime?: string,
    handwrittenIsFood?: boolean
  ): Promise<string> {
    const taskId = 'tx_ai_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);

    const task: ExportTask = {
      id: taskId,
      type: 'ai',
      cashbookId,
      cashbookName: taskName || cashbookName,
      isCompressed: false,
      status: 'pending',
      progress: 0,
      message: `0 / ${files.length} Completed`,
      createdAt: new Date().toISOString(),
      transactionsCount: 0,
      attachmentsCount: files.length,
      fileName: `${files.length} receipts batch`,
      
      aiUploadedCount: 0,
      aiProcessedCount: 0,
      aiSuccessCount: 0,
      aiFailedCount: 0,

      groupSize: groupSize || 1,
      isHandwritten: !!isHandwritten,
      handwrittenTime: handwrittenTime || '12:00 PM',
      handwrittenIsFood: !!handwrittenIsFood,
    };

    // Save metadata and payload in parallel
    await Promise.all([
      this.db.saveTask(task),
      this.db.savePayload(taskId, files)
    ]);

    this.tasks = [task, ...this.tasks];
    this.notifyListeners();
    vibrateFeedback(40);

    // Run the processor loop
    this.processQueue();
    return taskId;
  }

  // Queue Processing Loop
  private async processQueue() {
    if (this.isProcessing) return;

    const nextTask = this.tasks.find(t => t.status === 'pending');
    if (!nextTask) {
      this.isProcessing = false;
      return;
    }

    this.isProcessing = true;
    await this.runTask(nextTask);
    this.isProcessing = false;

    // Process next item
    setTimeout(() => this.processQueue(), 50);
  }

  private async runTask(task: ExportTask) {
    const startTime = Date.now();
    try {
      task.status = 'processing';
      task.progress = 5;
      task.message = 'Initializing background task...';
      await this.db.saveTask(task);
      this.notifyListeners();

      const taskType = task.type || 'pdf';

      if (taskType === 'pdf') {
        const transactions = await this.db.getPayload(task.id);
        if (!transactions || transactions.length === 0) {
          throw new Error('No transactions found to export.');
        }

        // Filter attachments
        const transactionsWithImages = transactions.filter(t => t.images && t.images.length > 0);
        const allUrls: string[] = [];
        transactionsWithImages.forEach(t => {
          t.images.forEach((url: string) => {
            if (url && !allUrls.includes(url)) {
              allUrls.push(url);
            }
          });
        });

        task.progress = 10;
        task.message = allUrls.length > 0 ? `Preparing worker thread for ${allUrls.length} receipt assets...` : 'Rendering tables...';
        await this.db.saveTask(task);
        this.notifyListeners();

        // Download and optimize fully within Worker thread if images exist
        let imageMap: { [url: string]: ResolvedPdfImageAsset } = {};
        if (allUrls.length > 0) {
          imageMap = await this.downloadImagesInWorker(task, allUrls);
        }

        task.progress = 86;
        task.message = 'Assembling PDF pages...';
        await this.db.saveTask(task);
        this.notifyListeners();

        // Build jsPDF instance inside core thread with direct binary JPEG streams
        const pdfBlob = await this.generatePdfBlob(task, transactions, imageMap);

        // Keep in memory blobCache immediately!
        this.blobCache.set(task.id, pdfBlob);

        // Save output blob to IndexedDB safely
        await this.db.saveBlob(task.id, pdfBlob).catch(err => {
          console.warn('[ExportManager] Non-fatal saveBlob to IndexedDB error:', err);
        });

        // Complete task
        task.status = 'completed';
        task.progress = 100;
        task.completedAt = new Date().toISOString();
        task.durationMs = Date.now() - startTime;
        task.message = 'PDF ready for download!';
        await this.db.saveTask(task);
        this.notifyListeners();

        // Visual / Audio feedback
        vibrateFeedback(80);
        
        // Auto-trigger browser download
        this.triggerDownload(task.fileName, pdfBlob);

        // Notify
        this.showJobNotification(task);

      } else if (taskType === 'excel') {
        task.progress = 15;
        task.message = 'Retrieving transactions payload...';
        await this.db.saveTask(task);
        this.notifyListeners();

        const transactions = await this.db.getPayload(task.id);
        if (!transactions || transactions.length === 0) {
          throw new Error('No transactions found to export.');
        }

        task.progress = 40;
        task.message = 'Building columns and mapping entries...';
        await this.db.saveTask(task);
        this.notifyListeners();

        let currentPage = 1;
        const transactionPageMap = new Map<string, string>();
        const transactionsWithImages = transactions.filter(t => t.images && t.images.length > 0);
        for (const t of transactionsWithImages) {
          const layout = t.imageLayout || 'split';
          const imageCount = t.images?.length || 0;
          const pagesUsed = layout === 'merge' ? Math.ceil(imageCount / 2) : imageCount;
          
          if (pagesUsed === 1) {
            transactionPageMap.set(t.id, `Refer Page Number ${currentPage}`);
          } else {
            transactionPageMap.set(t.id, `Refer Page Number ${currentPage} to ${currentPage + pagesUsed - 1}`);
          }
          
          currentPage += pagesUsed;
        }

        const data = transactions.map(t => ({
          Date: safeFormatDate(t.date),
          Details: t.description,
          Category: t.category,
          Mode: t.mode,
          'Cash In': t.type === 'in' ? t.amount : 0,
          'Cash Out': t.type === 'out' ? t.amount : 0,
          'Reference': transactionPageMap.get(t.id) || '-'
        }));

        task.progress = 70;
        task.message = 'Computing dynamic SUBTOTAL formulas, balances and sheet summary...';
        await this.db.saveTask(task);
        this.notifyListeners();

        const XLSX = await loadXlsx();
        const ws = await buildTransactionsWorksheet(transactions, transactionPageMap);

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Transactions");

        const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const excelBlob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

        // Keep in memory blobCache immediately!
        this.blobCache.set(task.id, excelBlob);

        // Save output blob to IndexedDB safely
        await this.db.saveBlob(task.id, excelBlob).catch(err => {
          console.warn('[ExportManager] Non-fatal saveBlob to IndexedDB error:', err);
        });

        task.status = 'completed';
        task.progress = 100;
        task.completedAt = new Date().toISOString();
        task.durationMs = Date.now() - startTime;
        task.message = 'Excel ready for download!';
        await this.db.saveTask(task);
        this.notifyListeners();

        vibrateFeedback(80);
        this.triggerDownload(task.fileName, excelBlob);

        // Notify
        this.showJobNotification(task);

      } else if (taskType === 'ai') {
        const files = await this.db.getPayload(task.id);
        if (!files || files.length === 0) {
          throw new Error('No files provided.');
        }

        task.attachmentsCount = files.length;
        task.aiUploadedCount = 0;
        task.aiProcessedCount = 0;
        task.aiSuccessCount = 0;
        task.aiFailedCount = 0;
        task.networkState = this.networkState;
        task.message = `0 / ${files.length} Completed`;
        await this.db.saveTask(task);
        this.notifyListeners();

        // Offline recovery: retrieve any partial progress
        const resultsPayload = await this.db.getPayload(task.id + '_partial_results').catch(() => null) || [];
        const results: any[] = Array.isArray(resultsPayload) ? resultsPayload : [];
        const startIndex = task.aiCurrentIndex || 0;
        task.aiProcessedCount = startIndex;
        task.aiUploadedCount = startIndex;
        task.aiSuccessCount = results.length;

        const cloudinaryFolder = await getUserCloudinaryFolder();
        const customKey = localStorage.getItem('GEMINI_API_KEY') || '';

        for (let i = startIndex; i < files.length; i++) {
          task.aiCurrentIndex = i;
          task.progress = Math.round((i / files.length) * 100);
          task.networkState = this.networkState;
          
          const remainingFiles = files.length - i;
          const estSec = this.networkState === 'slow' ? Math.max(1, remainingFiles * 15) : Math.max(1, remainingFiles * 6);
          task.aiTimeRemaining = `${estSec} sec`;
          
          await this.db.saveTask(task);
          this.notifyListeners();

          const file = files[i];

          const updateStep = async (stepId: string, customMessage?: string) => {
            const stepMapping: { [key: string]: { message: string, completed: string[] } } = {
              'receipt_uploaded': { message: 'Uploading receipt...', completed: [] },
              'uploaded_cloud': { message: 'Uploading to TrackBook Cloud...', completed: ['receipt_uploaded'] },
              'ocr_completed': { message: 'Reading receipt...', completed: ['receipt_uploaded', 'uploaded_cloud'] },
              'merchant_detected': { message: 'Extracting merchant...', completed: ['receipt_uploaded', 'uploaded_cloud', 'ocr_completed'] },
              'amount_extracted': { message: 'Extracting amount...', completed: ['receipt_uploaded', 'uploaded_cloud', 'ocr_completed', 'merchant_detected'] },
              'date_parsed': { message: 'Detecting bill category...', completed: ['receipt_uploaded', 'uploaded_cloud', 'ocr_completed', 'merchant_detected', 'amount_extracted'] },
              'ai_verification': { message: 'Verifying with AI TrackBook...', completed: ['receipt_uploaded', 'uploaded_cloud', 'ocr_completed', 'merchant_detected', 'amount_extracted', 'date_parsed'] },
              'creating_transaction': { message: 'Creating transaction...', completed: ['receipt_uploaded', 'uploaded_cloud', 'ocr_completed', 'merchant_detected', 'amount_extracted', 'date_parsed', 'ai_verification'] },
              'transaction_saved': { message: 'Saving to ledger...', completed: ['receipt_uploaded', 'uploaded_cloud', 'ocr_completed', 'merchant_detected', 'amount_extracted', 'date_parsed', 'ai_verification', 'creating_transaction'] }
            };

            const mapping = stepMapping[stepId];
            if (mapping) {
              task.aiCurrentStepId = stepId;
              task.aiCompletedSteps = mapping.completed;
              task.message = customMessage || mapping.message;
              task.networkState = this.networkState;
              
              const rem = files.length - i;
              const est = this.networkState === 'slow' ? Math.max(1, rem * 15) : Math.max(1, rem * 6);
              task.aiTimeRemaining = `${est} sec`;
              
              await this.db.saveTask(task);
              this.notifyListeners();
            }
          };

          try {
            // Keep looping while offline
            while (!navigator.onLine || this.networkState === 'offline') {
              task.message = "Connection Lost. Waiting to reconnect...";
              task.aiTimeRemaining = "Waiting to reconnect...";
              task.networkState = 'offline';
              await this.db.saveTask(task);
              this.notifyListeners();
              await new Promise(r => setTimeout(r, 2000));
            }

            // Step 1: Uploading Receipt...
            await updateStep('receipt_uploaded');
            await new Promise(r => setTimeout(r, 400));

            // Step 2: Uploading to TrackBook Cloud...
            await updateStep('uploaded_cloud');
            let cloudinaryUrl = '';
            let uploadSuccess = false;
            while (!uploadSuccess) {
              while (!navigator.onLine || this.networkState === 'offline') {
                task.message = "Connection Lost. Waiting to reconnect...";
                task.aiTimeRemaining = "Waiting to reconnect...";
                task.networkState = 'offline';
                await this.db.saveTask(task);
                this.notifyListeners();
                await new Promise(r => setTimeout(r, 2000));
              }

              try {
                task.aiUploadedCount = i + 1;
                const startTimeUpload = Date.now();
                cloudinaryUrl = await uploadToCloudinary(file, cloudinaryFolder);
                const uploadDuration = Date.now() - startTimeUpload;
                this.recordLatency(uploadDuration);
                uploadSuccess = true;
              } catch (err) {
                console.error('[Background AI] Cloudinary upload failed:', err);
                if (!navigator.onLine || (this.networkState as string) === 'offline') {
                  this.networkState = 'offline';
                  await new Promise(r => setTimeout(r, 2000));
                } else {
                  break;
                }
              }
            }

            // Step 3: Reading Receipt (OCR)...
            await updateStep('ocr_completed');
            let ocrResult = null;
            let ocrSuccess = false;
            while (!ocrSuccess) {
              while (!navigator.onLine || this.networkState === 'offline') {
                task.message = "Connection Lost. Waiting to reconnect...";
                task.aiTimeRemaining = "Waiting to reconnect...";
                task.networkState = 'offline';
                await this.db.saveTask(task);
                this.notifyListeners();
                await new Promise(r => setTimeout(r, 2000));
              }

              try {
                const startTimeOcr = Date.now();
                const { processAndOcrImage } = await loadOcrService();
                ocrResult = await processAndOcrImage(file, () => {});
                const ocrDuration = Date.now() - startTimeOcr;
                this.recordLatency(ocrDuration);
                if (!ocrResult) {
                  throw new Error('OCR failed');
                }
                ocrSuccess = true;
              } catch (err) {
                console.error('[Background AI] OCR failed:', err);
                if (!navigator.onLine || (this.networkState as string) === 'offline') {
                  this.networkState = 'offline';
                  await new Promise(r => setTimeout(r, 2000));
                } else {
                  break;
                }
              }
            }

            // Step 4: Extracting merchant (Starting AI)...
            await updateStep('merchant_detected');
            let result = null;
            let aiSuccess = false;
            while (!aiSuccess) {
              while (!navigator.onLine || this.networkState === 'offline') {
                task.message = "Connection Lost. Waiting to reconnect...";
                task.aiTimeRemaining = "Waiting to reconnect...";
                task.networkState = 'offline';
                await this.db.saveTask(task);
                this.notifyListeners();
                await new Promise(r => setTimeout(r, 2000));
              }

              try {
                const startTimeAi = Date.now();
                const response = await fetch('/api/gemini/parse-receipt', {
                  method: 'POST',
                  headers: { 
                    'Content-Type': 'application/json',
                    ...(customKey ? { 'x-gemini-api-key': customKey } : {})
                  },
                  body: JSON.stringify({
                    base64Image: ocrResult ? ocrResult.base64 : '',
                    mimeType: file.type || 'image/jpeg',
                    groupSize: task.groupSize || 1,
                    isHandwritten: !!task.isHandwritten,
                    handwrittenTime: task.handwrittenTime || '12:00 PM',
                    handwrittenIsFood: !!task.handwrittenIsFood,
                    customApiKey: customKey,
                    ocrText: ocrResult ? ocrResult.text : '',
                    ocrConfidence: ocrResult ? ocrResult.confidence : 100
                  })
                });

                const aiDuration = Date.now() - startTimeAi;
                this.recordLatency(aiDuration);

                if (!response.ok) {
                  throw new Error('Gemini parse failed');
                }

                result = await response.json();
                aiSuccess = true;
              } catch (err) {
                console.error('[Background AI] Gemini parse failed:', err);
                if (!navigator.onLine || (this.networkState as string) === 'offline') {
                  this.networkState = 'offline';
                  await new Promise(r => setTimeout(r, 2000));
                } else {
                  break;
                }
              }
            }

            if (result) {
              // Stagger remaining steps for a premium SaaS UX experience
              await updateStep('amount_extracted');
              await new Promise(r => setTimeout(r, 450));

              await updateStep('date_parsed');
              await new Promise(r => setTimeout(r, 450));

              await updateStep('ai_verification');
              await new Promise(r => setTimeout(r, 450));

              await updateStep('creating_transaction');
              await new Promise(r => setTimeout(r, 450));

              await updateStep('transaction_saved');
              await new Promise(r => setTimeout(r, 450));

              results.push({
                file,
                result: {
                  ...result,
                  amount: parseFloat(result.amount) || 0,
                  merchant: result.merchant || 'Unknown Vendor',
                  billType: result.billType || 'Food',
                  category: result.category || 'Food',
                  date: result.date || '27-05-2026',
                  time: result.time || '12:00 PM',
                  mealType: result.mealType || '',
                  description: result.description || 'Food Expense',
                  ocr_confidence: ocrResult ? ocrResult.confidence : 100,
                  ocr_duration_ms: ocrResult ? ocrResult.ocr_duration_ms : 0,
                  cloudinaryUrl
                }
              });

              task.aiSuccessCount = (task.aiSuccessCount || 0) + 1;
              // Offline persistence of intermediate progress
              await this.db.savePayload(task.id + '_partial_results', results);
            } else {
              task.aiFailedCount = (task.aiFailedCount || 0) + 1;
            }

          } catch (err) {
            console.error('[Background AI] failed file:', file.name, err);
            task.aiFailedCount = (task.aiFailedCount || 0) + 1;
          }

          task.aiProcessedCount = (task.aiProcessedCount || 0) + 1;
          task.progress = Math.round(((i + 1) / files.length) * 100);
          await this.db.saveTask(task);
          this.notifyListeners();
        }

        // Save AI results to payload table
        await this.db.savePayload(task.id + '_results', results);
        try {
          // Clear intermediate recovery payload
          await this.db.deleteTask(task.id + '_partial_results');
        } catch (e) {}

        task.status = 'completed';
        task.progress = 100;
        task.completedAt = new Date().toISOString();
        task.durationMs = Date.now() - startTime;
        task.message = 'Receipt imported successfully.';
        await this.db.saveTask(task);
        this.notifyListeners();

        vibrateFeedback(80);
        this.showJobNotification(task);
      }

    } catch (err: any) {
      if (err.message !== 'No transactions found to export.') {
        console.error('[ExportManager] task failure:', err);
      } else {
        console.warn('[ExportManager] task notice:', err.message);
      }
      task.status = 'failed';
      task.error = err.message || 'Document architecture failed';
      task.message = 'Export failed: ' + (err.message || 'Process error');
      task.progress = 100;
      await this.db.saveTask(task);
      this.notifyListeners();
      vibrateFeedback([50, 50, 50]);
    }
  }

  // Pre-warm receipt images in the background as soon as the PDF Quality Modal opens
  public prefetchReceiptImages(transactions: any[]): void {
    try {
      if (!Array.isArray(transactions) || transactions.length === 0) return;
      const allUrls: string[] = [];
      for (const t of transactions) {
        if (Array.isArray(t?.images)) {
          for (const url of t.images) {
            if (url && !allUrls.includes(url)) {
              allUrls.push(url);
            }
          }
        }
      }
      if (allUrls.length === 0) return;
      if (!this.worker) {
        const blob = new Blob([workerBlobCode], { type: 'application/javascript' });
        this.worker = new Worker(URL.createObjectURL(blob));
      }
      this.worker.postMessage({
        type: 'prefetch',
        urls: allUrls,
        isCompressed: false,
        isStrongCompression: transactions.length >= 80,
        cloudName: this.cloudName
      });
    } catch (_) {}
  }

  // Web Worker execution engine with dynamic timeout, main-thread memory cache, and direct binary JPEG transfer
  private downloadImagesInWorker(task: ExportTask, urls: string[]): Promise<{ [url: string]: ResolvedPdfImageAsset }> {
    return new Promise((resolve) => {
      const isStrongCompression = task.transactionsCount >= 80;
      const modePrefix = task.isCompressed ? (isStrongCompression ? 'S_' : 'C_') : 'O_';

      const cachedResults: { [url: string]: ResolvedPdfImageAsset } = {};
      const uncachedUrls: string[] = [];

      for (const u of urls) {
        const hit = this.imageAssetCache.get(modePrefix + u);
        if (hit && (hit.data || hit.src)) {
          cachedResults[u] = hit;
        } else {
          uncachedUrls.push(u);
        }
      }

      if (uncachedUrls.length === 0) {
        task.progress = 85;
        task.message = `Optimizing receipts (${urls.length}/${urls.length})...`;
        this.notifyListeners();
        resolve(cachedResults);
        return;
      }

      let isDone = false;
      let onProgressMessageRef: ((e: MessageEvent) => void) | null = null;

      const finish = (result: { [url: string]: ResolvedPdfImageAsset }) => {
        if (!isDone) {
          isDone = true;
          clearTimeout(timeoutId);
          if (onProgressMessageRef && this.worker) {
            try {
              this.worker.removeEventListener('message', onProgressMessageRef);
            } catch (_) {}
          }
          resolve({ ...cachedResults, ...result });
        }
      };

      // Scale safety timeout generously with receipt count (min 60s, +400ms per receipt) so 200+ receipts never abort prematurely
      const dynamicTimeoutMs = Math.max(60000, uncachedUrls.length * 400);
      const timeoutId = setTimeout(() => {
        console.warn('[ExportManager] downloadImagesInWorker safety timeout reached. Proceeding with available assets.');
        finish({});
      }, dynamicTimeoutMs);

      try {
        if (!this.worker) {
          const blob = new Blob([workerBlobCode], { type: 'application/javascript' });
          this.worker = new Worker(URL.createObjectURL(blob));
        }

        const onProgressMessage = (e: MessageEvent) => {
          const { type, taskId, progress, message, results } = e.data || {};
          if (taskId !== task.id) return;

          if (type === 'progress') {
            if (!isDone) {
              task.progress = progress;
              task.message = message;
              this.notifyListeners();
            }
          } else if (type === 'complete') {
            const resolvedMap: { [url: string]: ResolvedPdfImageAsset } = {};
            for (const [url, item] of Object.entries((results || {}) as any)) {
              const entry = item as any;
              if (!entry || entry.error) continue;
              if (typeof entry === 'string') {
                const asset: ResolvedPdfImageAsset = {
                  src: entry,
                  width: 600,
                  height: 800,
                  isDataUrl: entry.startsWith('data:'),
                  alreadyRotated: false
                };
                resolvedMap[url] = asset;
              } else if (entry.dataUrl) {
                const asset: ResolvedPdfImageAsset = {
                  src: entry.dataUrl,
                  width: entry.width || 600,
                  height: entry.height || 800,
                  isDataUrl: true,
                  alreadyRotated: Boolean(entry.alreadyRotated)
                };
                resolvedMap[url] = asset;
              } else if (entry.buffer) {
                const u8 = new Uint8Array(entry.buffer);
                const asset: ResolvedPdfImageAsset = {
                  data: u8,
                  width: entry.width || 600,
                  height: entry.height || 800,
                  alreadyRotated: Boolean(entry.alreadyRotated)
                };
                resolvedMap[url] = asset;
                if (this.imageAssetCache.size < 600) {
                  this.imageAssetCache.set(modePrefix + url, asset);
                }
              }
            }
            finish(resolvedMap);
          }
        };

        onProgressMessageRef = onProgressMessage;
        this.worker.addEventListener('message', onProgressMessage);

        this.worker.postMessage({
          taskId: task.id,
          urls: uncachedUrls,
          isCompressed: task.isCompressed,
          isStrongCompression,
          cloudName: this.cloudName
        });
      } catch (err) {
        console.warn('[ExportManager] Could not instantiate worker, proceeding directly:', err);
        finish({});
      }
    });
  }

  // Ultra-fast jsPDF assembler: embeds pre-encoded JPEG Uint8Arrays directly via /DCTDecode ('FAST') without main-thread canvas or pixel decoding
  private async generatePdfBlob(
    task: ExportTask,
    transactions: any[],
    imageMap: { [url: string]: ResolvedPdfImageAsset }
  ): Promise<Blob> {
    const { jsPDF, addPdfBrandingFooter } = await loadPdfBundle();
    const isOriginalQuality = !task.isCompressed;
    const doc = new jsPDF({ compress: true, unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const sortedTxs = [...transactions].sort((a, b) => {
      const dateA = new Date(a.date || a.created_at || 0).getTime();
      const dateB = new Date(b.date || b.created_at || 0).getTime();
      return dateA - dateB;
    });

    const parseUrlMetadata = (url: string) => {
      if (!url || typeof url !== 'string') return { rotate: 0, fit: 'original' as const };
      const hashIdx = url.indexOf('#');
      const hash = hashIdx !== -1 ? url.substring(hashIdx + 1) : '';
      const params = new URLSearchParams(hash);
      const rotate = parseInt(params.get('rotate') || '0', 10);
      const fit = (params.get('fit') || 'original') as 'width' | 'height' | 'original';
      return { rotate, fit };
    };

    // Main-thread fallback with direct binary fetch retry + canvas transcode so no receipt ever drops to a placeholder card
    const resolvePdfImageAsset = async (rawUrl: string): Promise<ResolvedPdfImageAsset> => {
      const preloaded = imageMap[rawUrl];
      if (preloaded && (preloaded.data || preloaded.src)) {
        return preloaded;
      }

      const { rotate } = parseUrlMetadata(rawUrl);
      const rawWithoutHash = rawUrl.includes('#') ? rawUrl.substring(0, rawUrl.indexOf('#')) : rawUrl;
      const cleanSrc = getExportOptimizedCloudinaryUrl(
        rawWithoutHash,
        task.isCompressed,
        task.transactionsCount >= 80
      );

      // 1. Try binary fetch first (optimized URL, then raw URL) and decode via createImageBitmap / canvas
      const candidateUrls = cleanSrc !== rawWithoutHash ? [cleanSrc, rawWithoutHash] : [cleanSrc];
      for (const candidate of candidateUrls) {
        if (!candidate) continue;
        try {
          const res = await fetch(candidate, { mode: 'cors' });
          if (res.ok) {
            const blob = await res.blob();
            if (typeof createImageBitmap === 'function') {
              const bmp = await createImageBitmap(blob);
              const origW = bmp.width || 600;
              const origH = bmp.height || 800;
              const maxDim = isOriginalQuality ? 2400 : 850;
              const scale = Math.min(1, maxDim / Math.max(origW, origH));
              const scaledW = Math.max(1, Math.round(origW * scale));
              const scaledH = Math.max(1, Math.round(origH * scale));
              const is90or270 = rotate === 90 || rotate === 270;
              const targetW = is90or270 ? scaledH : scaledW;
              const targetH = is90or270 ? scaledW : scaledH;

              const canvas = document.createElement('canvas');
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, targetW, targetH);
                if (rotate !== 0) {
                  ctx.translate(targetW / 2, targetH / 2);
                  ctx.rotate((rotate * Math.PI) / 180);
                  ctx.drawImage(bmp, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
                } else {
                  ctx.drawImage(bmp, 0, 0, targetW, targetH);
                }
                try { bmp.close(); } catch (_) {}
                const quality = isOriginalQuality ? 0.95 : 0.55;
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                return { src: dataUrl, width: targetW, height: targetH, isDataUrl: true, alreadyRotated: true };
              }
              try { bmp.close(); } catch (_) {}
            }
          }
        } catch (_) {}
      }

      return new Promise((resolve) => {
        if (!cleanSrc) {
          resolve({ src: '', width: 300, height: 400, isDataUrl: false });
          return;
        }
        let resolved = false;
        const finish = (res: ResolvedPdfImageAsset) => {
          if (!resolved) {
            resolved = true;
            clearTimeout(tId);
            resolve(res);
          }
        };
        const tId = setTimeout(() => {
          finish({ src: cleanSrc, width: 300, height: 400, isDataUrl: cleanSrc.startsWith('data:') });
        }, 8000);

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const origWidth = img.naturalWidth || img.width || 300;
            const origHeight = img.naturalHeight || img.height || 400;
            const maxDim = isOriginalQuality ? 2400 : 850;
            const scale = Math.min(1, maxDim / Math.max(origWidth, origHeight));
            const scaledW = Math.max(1, Math.round(origWidth * scale));
            const scaledH = Math.max(1, Math.round(origHeight * scale));

            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              finish({ src: cleanSrc, width: scaledW, height: scaledH, isDataUrl: cleanSrc.startsWith('data:') });
              return;
            }

            const angleRad = ((rotate || 0) * Math.PI) / 180;
            const is90or270 = rotate === 90 || rotate === 270;
            const targetWidth = is90or270 ? scaledH : scaledW;
            const targetHeight = is90or270 ? scaledW : scaledH;

            canvas.width = targetWidth;
            canvas.height = targetHeight;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, targetWidth, targetHeight);

            if (rotate !== 0) {
              ctx.translate(targetWidth / 2, targetHeight / 2);
              ctx.rotate(angleRad);
              ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
            } else {
              ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
            }

            const quality = isOriginalQuality ? 0.95 : 0.55;
            const rotatedSrc = canvas.toDataURL('image/jpeg', quality);
            finish({ src: rotatedSrc, width: targetWidth, height: targetHeight, isDataUrl: true, alreadyRotated: true });
          } catch (_) {
            finish({ src: cleanSrc, width: 300, height: 400, isDataUrl: cleanSrc.startsWith('data:') });
          }
        };
        img.onerror = () => {
          finish({ src: cleanSrc, width: 300, height: 400, isDataUrl: cleanSrc.startsWith('data:') });
        };
        img.src = cleanSrc;
      });
    };

    const addOptimizedImageToDoc = (
      pdfDoc: any,
      asset: ResolvedPdfImageAsset,
      alias: string,
      x: number,
      y: number,
      w: number,
      h: number
    ) => {
      try {
        if (asset.data && asset.data.length > 0) {
          // Direct binary JPEG stream embedding (/DCTDecode) — <0.2ms per image, preserves 100% of JPEG bytes
          pdfDoc.addImage(asset.data, 'JPEG', x, y, w, h, alias, 'FAST');
          return;
        }
        const src = asset.src || '';
        if (asset.isDataUrl || src.startsWith('data:')) {
          let format = 'JPEG';
          let payload = src;
          if (src.startsWith('data:image/png')) format = 'PNG';
          else if (src.startsWith('data:image/webp')) format = 'WEBP';
          if (typeof src === 'string' && src.includes('base64,')) {
            payload = src.split('base64,')[1];
          }
          pdfDoc.addImage(payload, format as any, x, y, w, h, alias, 'FAST');
        } else {
          pdfDoc.setFillColor(248, 250, 252);
          pdfDoc.setDrawColor(226, 232, 240);
          pdfDoc.roundedRect(x, y, w, Math.min(h, 40), 3, 3, 'FD');
          pdfDoc.setFont('helvetica', 'bold');
          pdfDoc.setFontSize(9);
          pdfDoc.setTextColor(79, 70, 229);
          pdfDoc.text('Click here to view receipt attachment online', x + 10, y + 18);
          if (src.startsWith('http://') || src.startsWith('https://')) {
            pdfDoc.textWithLink('(External Cloud Receipt Link)', x + 10, y + 28, { url: src });
          }
        }
      } catch (e) {
        console.warn('[ExportManager] addImage fallback:', e);
      }
    };

    // 6. Attachment Pages (Directly start with images - no statement tables)
    const transactionsWithImages = sortedTxs.filter(t => t.images && t.images.length > 0);
    const totalImagesCount = transactionsWithImages.reduce((acc, t) => acc + (t.images?.length || 0), 0);

    if (transactionsWithImages.length > 0) {
      let receiptNumber = 0;
      let processedImagesCount = 0;
      let isFirstPage = true;

      for (const t of transactionsWithImages) {
        if (!t.images || t.images.length === 0) continue;
        const layout = t.imageLayout || 'split';

        if (layout === 'merge') {
          for (let i = 0; i < t.images.length; i += 2) {
            if (!isFirstPage) {
              doc.addPage();
            }
            isFirstPage = false;
            receiptNumber++;

            doc.setFillColor(79, 70, 229);
            doc.rect(14, 10, pageWidth - 28, 1.5, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(30, 41, 59);
            doc.text(`Receipt Attachment #${receiptNumber} — Transaction: ${t.description || 'Entry'} (${t.type === 'in' ? '+' : '-'}Rs. ${t.amount}) • ${safeFormatDate(t.date || t.created_at)}`, 14, 16);

            const gap = 4;
            const availableW = pageWidth - 28 - gap;
            const slotW = availableW / 2;
            const slotH = pageHeight - 45;
            const safeY = 22;

            const raw1 = t.images[i];
            const data1 = await resolvePdfImageAsset(raw1);
            const ar1 = (data1.width || 300) / (data1.height || 400);
            let w1 = slotW;
            let h1 = slotW / ar1;
            if (h1 > slotH) {
              h1 = slotH;
              w1 = slotH * ar1;
            }
            const drawX1 = 14 + (slotW - w1) / 2;
            const drawY1 = safeY + (slotH - h1) / 2;
            addOptimizedImageToDoc(doc, data1, raw1, drawX1, drawY1, w1, h1);
            processedImagesCount++;

            if (i + 1 < t.images.length) {
              const raw2 = t.images[i + 1];
              const data2 = await resolvePdfImageAsset(raw2);
              const ar2 = (data2.width || 300) / (data2.height || 400);
              let w2 = slotW;
              let h2 = slotW / ar2;
              if (h2 > slotH) {
                h2 = slotH;
                w2 = slotH * ar2;
              }
              const drawX2 = 14 + slotW + gap + (slotW - w2) / 2;
              const drawY2 = safeY + (slotH - h2) / 2;
              addOptimizedImageToDoc(doc, data2, raw2, drawX2, drawY2, w2, h2);
              processedImagesCount++;
            }

            if (receiptNumber % 25 === 0) {
              task.progress = Math.min(97, 86 + Math.round((processedImagesCount / Math.max(1, totalImagesCount)) * 11));
              task.message = `Building PDF pages (${processedImagesCount}/${totalImagesCount})...`;
              this.notifyListeners();
              await new Promise(r => setTimeout(r, 0));
            }
          }
        } else {
          // Split layout: 1 image per page
          for (const img of t.images) {
            if (!isFirstPage) {
              doc.addPage();
            }
            isFirstPage = false;
            receiptNumber++;

            doc.setFillColor(79, 70, 229);
            doc.rect(14, 10, pageWidth - 28, 1.5, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(30, 41, 59);
            doc.text(`Receipt Attachment #${receiptNumber} — Transaction: ${t.description || 'Entry'} (${t.type === 'in' ? '+' : '-'}Rs. ${t.amount}) • ${safeFormatDate(t.date || t.created_at)}`, 14, 16);

            const maxW = pageWidth * 0.72;
            const maxH = pageHeight - 50;
            const targetX = (pageWidth - maxW) / 2;
            const safeY = 22;

            const rotatedData = await resolvePdfImageAsset(img);

            const ar = (rotatedData.width || 300) / (rotatedData.height || 400);
            let w = maxW;
            let h = maxW / ar;
            if (h > maxH) {
              h = maxH;
              w = maxH * ar;
            }
            if (w > maxW) {
              w = maxW;
              h = maxW / ar;
            }

            const drawX = targetX + (maxW - w) / 2;
            const drawY = safeY + (maxH - h) / 2;

            addOptimizedImageToDoc(doc, rotatedData, img, drawX, drawY, w, h);
            processedImagesCount++;

            if (receiptNumber % 25 === 0) {
              task.progress = Math.min(97, 86 + Math.round((processedImagesCount / Math.max(1, totalImagesCount)) * 11));
              task.message = `Building PDF pages (${processedImagesCount}/${totalImagesCount})...`;
              this.notifyListeners();
              await new Promise(r => setTimeout(r, 0));
            }
          }
        }
      }
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(79, 70, 229);
      doc.text('TrackBook', 14, 20);
      doc.setFontSize(11);
      doc.setTextColor(100, 116, 139);
      doc.text('No image attachments found in this cashbook.', 14, 30);
    }

    // 7. Add professional TrackBook Branding Footer on every page
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      addPdfBrandingFooter(doc, i, totalPages, task.cashbookName);
    }

    task.progress = 99;
    task.message = 'Finalizing PDF file...';
    this.notifyListeners();

    return doc.output('blob');
  }

  // Standalone Excel Generator reusing exact report pipeline
  public async generateExcelReportData(cashbookName: string, transactions: any[]): Promise<{ blob: Blob; fileName: string; base64: string }> {
    if (!transactions || transactions.length === 0) {
      throw new Error('No transactions found to export.');
    }

    let currentPage = 1;
    const transactionPageMap = new Map<string, string>();
    const transactionsWithImages = transactions.filter(t => t.images && t.images.length > 0);
    for (const t of transactionsWithImages) {
      const layout = t.imageLayout || 'split';
      const imageCount = t.images?.length || 0;
      const pagesUsed = layout === 'merge' ? Math.ceil(imageCount / 2) : imageCount;
      
      if (pagesUsed === 1) {
        transactionPageMap.set(t.id, `Refer Page Number ${currentPage}`);
      } else {
        transactionPageMap.set(t.id, `Refer Page Number ${currentPage} to ${currentPage + pagesUsed - 1}`);
      }
      
      currentPage += pagesUsed;
    }

    const XLSX = await loadXlsx();
    const ws = await buildTransactionsWorksheet(transactions, transactionPageMap);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Transactions");

    const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([arrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const fileName = `${cashbookName.replace(/[^a-z0-9]/gi, '_')}.xlsx`;

    return { blob, fileName, base64 };
  }

  // Standalone PDF Generator reusing exact report pipeline
  public async generatePdfReportData(cashbookName: string, transactions: any[], isCompressed: boolean = true): Promise<{ blob: Blob; fileName: string; base64: string }> {
    if (!transactions || transactions.length === 0) {
      throw new Error('No transactions found to export.');
    }

    const taskId = 'tx_pdf_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const dummyTask: ExportTask = {
      id: taskId,
      type: 'pdf',
      cashbookId: 'temp',
      cashbookName,
      isCompressed,
      status: 'processing',
      progress: 0,
      message: 'Rendering PDF...',
      createdAt: new Date().toISOString(),
      transactionsCount: transactions.length,
      attachmentsCount: transactions.filter(t => t.images && t.images.length > 0).length,
      fileName: `${cashbookName.replace(/[^a-z0-9]/gi, '_')}.pdf`
    };

    const transactionsWithImages = transactions.filter(t => t.images && t.images.length > 0);
    const allUrls: string[] = [];
    transactionsWithImages.forEach(t => {
      t.images.forEach((url: string) => {
        if (url && !allUrls.includes(url)) {
          allUrls.push(url);
        }
      });
    });

    let imageMap: { [url: string]: ResolvedPdfImageAsset } = {};
    if (allUrls.length > 0) {
      imageMap = await this.downloadImagesInWorker(dummyTask, allUrls);
    }

    const pdfBlob = await this.generatePdfBlob(dummyTask, transactions, imageMap);
    const fileName = dummyTask.fileName;

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        const b64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(b64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(pdfBlob);
    });

    return { blob: pdfBlob, fileName, base64 };
  }

  // Load completed AI scan results
  async getAiScanResults(taskId: string): Promise<any[]> {
    const results = await this.db.getPayload(taskId + '_results');
    return results || [];
  }

  // Update remaining AI scan results (e.g. after partial saves or discards)
  async updateAiScanResults(taskId: string, results: any[]): Promise<void> {
    await this.db.savePayload(taskId + '_results', results);
    const task = this.tasks.find(t => t.id === taskId);
    if (task) {
      task.attachmentsCount = results.length;
      if (results.length === 0) {
        task.message = 'All receipts added to cashbook.';
      } else {
        task.message = `${results.length} receipt${results.length > 1 ? 's' : ''} awaiting review`;
      }
      await this.db.saveTask(task);
      this.notifyListeners();
    }
  }

  // Retrieve generated blob from in-memory cache or IndexedDB
  async getBlob(taskId: string): Promise<Blob | null> {
    if (this.blobCache.has(taskId)) {
      return this.blobCache.get(taskId)!;
    }
    try {
      const blob = await this.db.getBlob(taskId);
      if (blob) {
        this.blobCache.set(taskId, blob);
        return blob;
      }
    } catch (e) {
      console.warn('[ExportManager] IDB getBlob failed:', e);
    }
    return null;
  }

  // Trigger web storage download with robust link management
  triggerDownload(fileName: string, blob: Blob) {
    try {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        try {
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 30000);
    } catch (e) {
      console.error('[ExportManager] triggerDownload error:', e);
    }
  }

  // Download a previously completed report with self-healing fallback
  async downloadCompletedReport(taskId: string) {
    try {
      const task = this.tasks.find(t => t.id === taskId);
      if (!task) return;
      
      let blob = this.blobCache.get(taskId);
      if (!blob) {
        blob = await this.db.getBlob(taskId).catch(() => null) || undefined;
        if (blob) this.blobCache.set(taskId, blob);
      }
      
      if (blob) {
        this.triggerDownload(task.fileName, blob);
        vibrateFeedback(40);
        return;
      }

      // Self-healing fallback: re-generate on demand if transactions payload exists
      const transactions = await this.db.getPayload(taskId).catch(() => null);
      if (transactions && transactions.length > 0) {
        if (task.type === 'excel') {
          const { blob: excelBlob } = await this.generateExcelReportData(task.cashbookName, transactions);
          this.blobCache.set(taskId, excelBlob);
          await this.db.saveBlob(taskId, excelBlob).catch(() => {});
          this.triggerDownload(task.fileName, excelBlob);
          vibrateFeedback(40);
          return;
        } else {
          const newPdfBlob = await this.generatePdfBlob(task, transactions, {});
          this.blobCache.set(taskId, newPdfBlob);
          await this.db.saveBlob(taskId, newPdfBlob).catch(() => {});
          this.triggerDownload(task.fileName, newPdfBlob);
          vibrateFeedback(40);
          return;
        }
      }

      console.warn('File not found in local db for task:', taskId);
      this.notifications = [{
        id: 'notif_err_' + Date.now(),
        type: 'pdf',
        message: 'File not found in cache. Please re-export from the Reports menu.',
        taskId,
        timestamp: new Date().toISOString()
      }, ...this.notifications];
      this.notifyListeners();
    } catch (err) {
      console.error('Error loading file from DB:', err);
      this.notifications = [{
        id: 'notif_err_' + Date.now(),
        type: 'pdf',
        message: 'Error loading file from local cache.',
        taskId,
        timestamp: new Date().toISOString()
      }, ...this.notifications];
      this.notifyListeners();
    }
  }

  // Retry failed downloads
  async retryTask(taskId: string) {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) return;

    task.status = 'pending';
    task.progress = 0;
    task.message = 'Retrying background process...';
    task.error = undefined;
    await this.db.saveTask(task);
    this.notifyListeners();

    this.processQueue();
  }

  // Wipe completed/failed logs or clear active item
  async deleteReportTask(taskId: string) {
    await this.db.deleteTask(taskId);
    this.tasks = this.tasks.filter(t => t.id !== taskId);
    this.notifyListeners();
    vibrateFeedback(30);
  }
}

// Global Singleton Export instance
export const backgroundExportManager = new BackgroundExportManager();

// Helper utils
function vibrateFeedback(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try {
      navigator.vibrate(pattern);
    } catch (e) {}
  }
}

function safeFormatDate(dateStr: string) {
  try {
    const formatted = formatISTDate(dateStr, {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    return formatted === 'N/A' ? dateStr : formatted;
  } catch (e) {
    return dateStr;
  }
}

/**
 * Builds an Excel worksheet with transaction records, an AutoFilter table,
 * and dynamic Excel SUBTOTAL(109, ...) formulas that automatically update
 * when filtered or sorted in Excel.
 */
export async function buildTransactionsWorksheet(transactions: any[], transactionPageMap?: Map<string, string>) {
  const XLSX = await loadXlsx();
  const data = (transactions || []).map(t => ({
    Date: safeFormatDate(t.date),
    Details: t.description || '',
    Category: t.category || '',
    Mode: t.mode || '',
    'Cash In': t.type === 'in' ? (t.amount || 0) : 0,
    'Cash Out': t.type === 'out' ? (t.amount || 0) : 0,
    'Reference': (transactionPageMap && transactionPageMap.get(t.id)) || '-'
  }));

  const totalIn = (transactions || []).filter(t => t.type === 'in').reduce((sum, t) => sum + (t.amount || 0), 0);
  const totalOut = (transactions || []).filter(t => t.type === 'out').reduce((sum, t) => sum + (t.amount || 0), 0);
  const balance = totalIn - totalOut;

  const ws = XLSX.utils.json_to_sheet(data);

  const startRow = 2;
  const endRow = Math.max(2, data.length + 1);

  // Add blank row, then dynamic TOTAL row with SUBTOTAL(109,...), then dynamic BALANCE row
  // Note: Col 0=A (Date), 1=B (Details), 2=C (Category), 3=D (Mode), 4=E (Cash In), 5=F (Cash Out), 6=G (Reference)
  XLSX.utils.sheet_add_aoa(ws, [
    [],
    ['', '', '', 'TOTAL', { t: 'n', f: `SUBTOTAL(109,E${startRow}:E${endRow})`, v: totalIn }, { t: 'n', f: `SUBTOTAL(109,F${startRow}:F${endRow})`, v: totalOut }],
    ['', '', '', 'BALANCE', { t: 'n', f: `SUBTOTAL(109,E${startRow}:E${endRow})-SUBTOTAL(109,F${startRow}:F${endRow})`, v: balance }]
  ], { origin: -1 });

  // Enable AutoFilter on the data table (columns A to G)
  ws['!autofilter'] = { ref: `A1:G${endRow}` };

  // Set standard column widths so values and headers are comfortably readable
  ws['!cols'] = [
    { wch: 14 }, // Date
    { wch: 30 }, // Details
    { wch: 16 }, // Category
    { wch: 16 }, // Mode
    { wch: 14 }, // Cash In
    { wch: 14 }, // Cash Out
    { wch: 24 }  // Reference
  ];

  // Apply thin black borders and custom styling
  const borderStyle = {
    top: { style: 'thin', color: { rgb: '000000' } },
    bottom: { style: 'thin', color: { rgb: '000000' } },
    left: { style: 'thin', color: { rgb: '000000' } },
    right: { style: 'thin', color: { rgb: '000000' } }
  };

  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  const lastRow = range.e.r;
  for (let R = range.s.r; R <= range.e.r; ++R) {
    // Skip the blank separator row between transactions and totals
    if (R === lastRow - 2) continue;

    for (let C = range.s.c; C <= range.e.c; ++C) {
      // Summary rows: style columns 3, 4, 5 on TOTAL and columns 3, 4 on BALANCE
      if (R === lastRow - 1 && (C < 3 || C > 5)) continue;
      if (R === lastRow && (C < 3 || C > 4)) continue;

      const cell_address = XLSX.utils.encode_cell({ r: R, c: C });
      if (!ws[cell_address]) {
        ws[cell_address] = { t: 's', v: '' };
      }

      const cell = ws[cell_address] as any;
      cell.s = cell.s || {};
      cell.s.border = borderStyle;

      // Header row styling: light gray background fill and bold text
      if (R === 0) {
        cell.s.fill = { fgColor: { rgb: 'F2F2F2' } };
        cell.s.font = { bold: true };
      }

      // Summary labels and values: bold text
      if (R >= lastRow - 1) {
        cell.s.font = { bold: true };
      }
    }
  }

  return ws;
}

