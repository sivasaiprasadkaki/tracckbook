/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect, useCallback, lazy, Suspense } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  IST_OFFSET_MS,
  createISTDate,
  formatISTDate,
  formatISTDateTime,
  formatISTDateTime12h,
  formatISTTime,
  getISTDateKey,
  getISTDateParts,
  parseISTDateTimeLocal,
  toISTDateTimeLocal
} from '../utils/dateTime';
import { 
  Plus, 
  Minus, 
  Upload, 
  Wallet, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  History, 
  BookOpen, 
  Loader2,
  X,
  Image as ImageIcon,
  Search,
  User,
  Settings,
  LogOut,
  LayoutGrid,
  Key,
  List,
  Download,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Check,
  CheckSquare,
  Sparkles,
  Square,
  Trash,
  Share,
  Copy,
  ChevronDown,
  ArrowLeft,
  Pencil,
  Trash2,
  ArrowRight,
  FileText,
  Paperclip,
  ChevronLeft,
  ChevronRight,
  DownloadCloud,
  FileSpreadsheet,
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  MessageSquare,
  Sun,
  Moon,
  Palette,
  ArrowUp,
  ArrowUpDown,
  MoreVertical,
  Menu,
  Code2,
  Users,
  Camera,
  Phone,
  CheckCircle2,
  Mail,
  Lock,
  Compass
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatCurrency, vibrate } from '../lib/utils';
import { parseReceipt, parseMultipleReceipts } from '../services/gemini';
import { supabase } from '../lib/supabase';
import { uploadToCloudinary, getOptimizedCloudinaryUrl, getExportOptimizedCloudinaryUrl, getUserCloudinaryFolder } from '../services/cloudinary';
import { backgroundExportManager, buildTransactionsWorksheet } from '../services/exportManager';
import DownloadCenter, { DownloadCenterTrigger } from '../components/DownloadCenter';
import MediaPickerSheet from '../components/MediaPickerSheet';
import { CountryCodePicker, COUNTRIES, Country } from '../components/CountryCodePicker';
import { PhoneComingSoonModal } from '../components/PhoneComingSoonModal';
import { PdfExportQualityModal } from '../components/PdfExportQualityModal';
import TransactionProcessingModal, { ProcessingStep } from '../components/TransactionProcessingModal';

const ReactMarkdown = lazy(() => import('react-markdown'));
const PdfPageSelectorModal = lazy(() => import('../components/PdfPageSelectorModal'));
import {
  SpotlightTour,
  TourUpdateBanner,
  TourStep,
  TourScope,
  TourModalCoach,
  getTourStatus,
  setTourStatus,
  getMandatoryTourState,
  setMandatoryTourState,
} from '../components/SpotlightTour';

interface TimelineStep {
  id: string;
  label: string;
}

const TIMELINE_STEPS: TimelineStep[] = [
  { id: 'receipt_uploaded', label: 'Uploading receipt' },
  { id: 'uploaded_cloud', label: 'Uploading to TrackBook Cloud' },
  { id: 'ocr_completed', label: 'Reading receipt' },
  { id: 'merchant_detected', label: 'Extracting merchant' },
  { id: 'amount_extracted', label: 'Extracting amount' },
  { id: 'date_parsed', label: 'Detecting bill category' },
  { id: 'ai_verification', label: 'Verifying with TrackBook AI' },
  { id: 'creating_transaction', label: 'Creating transaction' },
  { id: 'transaction_saved', label: 'Saving to ledger' },
];

function ProcessingTimeline({ 
  currentStepId, 
  completedSteps = [], 
  theme = 'light' 
}: { 
  currentStepId: string; 
  completedSteps: string[]; 
  theme: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  
  return (
    <div 
      ref={containerRef}
      className={cn(
        "max-h-[170px] overflow-y-auto py-2.5 pr-1.5 space-y-3.5 scroll-smooth",
        "scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-zinc-800 scrollbar-track-transparent"
      )}
    >
      {TIMELINE_STEPS.map((step, idx) => {
        const isCompleted = completedSteps.includes(step.id) || (step.id === 'transaction_saved' && currentStepId === 'transaction_saved');
        const isActive = step.id === currentStepId;
        const isPending = !isCompleted && !isActive;

        // Determine icon & colors
        let iconContent;
        let textColorClass;
        let iconBgClass;

        if (isCompleted) {
          iconContent = (
            <motion.div
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", duration: 0.35 }}
              className="text-emerald-500"
            >
              <Check size={11} strokeWidth={4} />
            </motion.div>
          );
          textColorClass = "text-emerald-600 dark:text-emerald-400 font-semibold";
          iconBgClass = "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/30";
        } else if (isActive) {
          iconContent = (
            <div className="relative flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              <span className="absolute w-4 h-4 rounded-full bg-indigo-500/20 dark:bg-indigo-400/20 animate-ping" />
            </div>
          );
          textColorClass = "text-indigo-600 dark:text-indigo-400 font-bold";
          iconBgClass = "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500";
        } else {
          iconContent = <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-zinc-700" />;
          textColorClass = "text-slate-400 dark:text-zinc-600 font-medium";
          iconBgClass = "bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800";
        }

        const isLast = idx === TIMELINE_STEPS.length - 1;

        return (
          <motion.div
            key={step.id}
            ref={isActive ? (el => {
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
            }) : undefined}
            initial={isActive ? { opacity: 0, y: 10 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="flex items-start gap-3 relative"
          >
            {/* Left Connecting Line */}
            {!isLast && (
              <div 
                className={cn(
                  "absolute left-[9px] top-[20px] w-[2px] h-[calc(100%+6px)] -z-10",
                  isCompleted 
                    ? "bg-emerald-200 dark:bg-emerald-900/40" 
                    : "bg-slate-100 dark:bg-zinc-900"
                )}
              />
            )}

            {/* Icon circle */}
            <div 
              className={cn(
                "w-5 h-5 rounded-full border flex items-center justify-center shrink-0 z-10 transition-all duration-300",
                iconBgClass
              )}
            >
              {iconContent}
            </div>

            {/* Label */}
            <span className={cn("text-xs transition-colors duration-300 leading-none self-center", textColorClass)}>
              {step.label}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}

interface Transaction {
  id: string;
  amount: number;
  type: 'in' | 'out';
  description: string;
  category: string;
  mode: string;
  date: Date;
  images?: string[];
  imageLayout?: 'split' | 'merge';
  isAi?: boolean;
  imported_from_share_code?: string;
  is_imported?: boolean;
  import_batch_id?: string;
  source?: 'AI' | 'Imported' | 'Manual' | string;
}

function getTransactionSource(t: any): 'AI' | 'Imported' | 'Manual' {
  if (t?.source === 'AI') return 'AI';
  if (t?.source === 'Imported') return 'Imported';
  if (t?.source === 'Manual') return 'Manual';
  
  // Backward compatibility
  if (t?.isAi) return 'AI';
  if (t?.is_imported || t?.imported_from_share_code) return 'Imported';
  return 'Manual';
}

interface Cashbook {
  id: string;
  name: string;
  transactions: Transaction[];
  createdAt: Date;
}

function safeFormatDate(dateVal: any, options?: Intl.DateTimeFormatOptions, locales: string = 'en-IN'): string {
  return formatISTDate(dateVal, options, locales);
}

function safeFormatTime(dateVal: any, options?: Intl.DateTimeFormatOptions, locales: string = 'en-IN'): string {
  return formatISTTime(dateVal, options, locales);
}

function formatDateTime12h(dateVal: any): string {
  return formatISTDateTime12h(dateVal);
}

function formatDisplayDateTime(val: string): string {
  if (!val) {
    const p = getISTDateParts(new Date());
    const day = String(p.day).padStart(2, '0');
    const month = String(p.month).padStart(2, '0');
    const year = p.year;
    let hours = p.hours;
    const minutes = String(p.minutes).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const formattedHours = String(hours).padStart(2, '0');
    return `${day}/${month}/${year}, ${formattedHours}:${minutes} ${ampm}`;
  }
  try {
    const [datePart, timePart] = val.split('T');
    if (!datePart) return val;
    const parts = datePart.split('-');
    if (parts.length < 3) return val;
    const [year, month, day] = parts;

    let timeStr = '';
    if (timePart) {
      const [hStr, mStr] = timePart.split(':');
      let h = parseInt(hStr, 10);
      const m = mStr ? mStr.slice(0, 2) : '00';
      if (!isNaN(h)) {
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12;
        h = h ? h : 12;
        const formattedHours = String(h).padStart(2, '0');
        timeStr = `, ${formattedHours}:${m} ${ampm}`;
      }
    }
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}${timeStr}`;
  } catch (e) {
    return val;
  }
}

export interface BookNetBalanceInfo {
  text: string;
  isNegative: boolean;
  colorClass: string;
  net: number;
}

const bookDisplayInfoCache = new Map<string, { sig: string; result: BookNetBalanceInfo }>();
function getBookDisplayInfo(book: any): BookNetBalanceInfo {
  if (!book) return { text: '₹0', isNegative: false, colorClass: 'text-slate-600 dark:text-zinc-400', net: 0 };
  const txs: any[] = (Array.isArray(book.transactions) && book.transactions.length > 0)
    ? book.transactions
    : (entriesCache.get(book.id) || []);
  const sig = `${txs.length}_${txs[0]?.id || ''}_${txs[0]?.amount || ''}_${txs[txs.length - 1]?.id || ''}`;
  const cached = bookDisplayInfoCache.get(book.id);
  if (cached && cached.sig === sig) {
    return cached.result;
  }
  let cashIn = 0;
  let cashOut = 0;
  for (let i = 0; i < txs.length; i++) {
    const t = txs[i];
    const amt = parseFloat(t?.amount) || 0;
    if (t?.type === 'in') {
      cashIn += amt;
    } else if (t?.type === 'out') {
      cashOut += amt;
    }
  }
  const net = cashIn - cashOut;
  const formatInr = (val: number): string => {
    const absVal = Math.abs(val);
    if (isNaN(absVal)) return '0';
    if (absVal % 1 !== 0) {
      return absVal.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    return absVal.toLocaleString('en-IN');
  };

  let res: BookNetBalanceInfo;
  if (net > 0) {
    res = {
      text: `+₹${formatInr(net)}`,
      isNegative: false,
      colorClass: 'text-emerald-600 dark:text-emerald-400',
      net
    };
  } else if (net < 0) {
    res = {
      text: `-₹${formatInr(net)}`,
      isNegative: true,
      colorClass: 'text-rose-600 dark:text-rose-400',
      net
    };
  } else {
    res = {
      text: '₹0',
      isNegative: false,
      colorClass: 'text-slate-600 dark:text-zinc-400',
      net: 0
    };
  }
  bookDisplayInfoCache.set(book.id, { sig, result: res });
  return res;
}

const CashbookListCard = React.memo(({
  book,
  displayInfo,
  selected,
  justEdited,
  theme,
  canDelete = true,
  dataTour,
  onTouchStart,
  onTouchEnd,
  onPress,
  onEdit,
  onDelete,
  onOpen
}: {
  book: Cashbook;
  displayInfo: BookNetBalanceInfo;
  selected: boolean;
  justEdited: boolean;
  theme: string;
  canDelete?: boolean;
  dataTour?: string;
  onTouchStart: (id: string) => void;
  onTouchEnd: () => void;
  onPress: (id: string) => void;
  onEdit: (book: Cashbook, e: React.MouseEvent) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  onOpen: (id: string) => void;
}) => {
  return (
    <div
      key={book.id}
      data-tour={dataTour}
      onMouseDown={() => onTouchStart(book.id)}
      onMouseUp={onTouchEnd}
      onTouchStart={() => onTouchStart(book.id)}
      onTouchEnd={onTouchEnd}
      onClick={() => onPress(book.id)}
      className={cn(
        "group w-full select-none flex items-center justify-between cursor-pointer px-4 sm:px-6 py-3 sm:py-3.5 transition-colors duration-150 relative min-h-[58px] sm:min-h-[64px] min-w-0 rounded-none",
        selected
          ? (theme === 'dark' ? "bg-indigo-950/30" : "bg-indigo-50/70")
          : (theme === 'dark' 
              ? "bg-transparent hover:bg-zinc-900/60" 
              : "bg-transparent hover:bg-slate-50/90"),
        justEdited && (theme === 'dark' ? "bg-indigo-950/40 ring-1 ring-inset ring-indigo-500/40" : "bg-indigo-50/80 ring-1 ring-inset ring-indigo-500/40")
      )}
    >
      {/* Left + Center: Selection checkbox + Cashbook Icon + Cashbook Info (Name & Created on) */}
      <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0 pr-3 sm:pr-6">
        {selected && (
          <div className="w-4 h-4 bg-indigo-600 text-white rounded-none flex items-center justify-center shrink-0">
            <Check size={11} strokeWidth={3} />
          </div>
        )}
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-none bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-100 dark:border-indigo-900/40">
          <BookOpen size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 
            title={book.name}
            className={cn(
              "font-semibold text-sm sm:text-base leading-snug truncate transition-colors duration-150 tracking-tight",
              theme === 'dark' ? "text-slate-100" : "text-slate-900"
            )}
          >
            {book.name}
          </h3>
          <p className={cn(
            "text-[11px] sm:text-xs mt-0.5 transition-colors duration-150 whitespace-nowrap truncate font-normal",
            theme === 'dark' ? "text-zinc-500" : "text-slate-400"
          )}>
            Created on {formatDateTime12h(book.createdAt)}
          </p>
        </div>
      </div>

      {/* Right: Net Balance + Edit + Delete + Open/View */}
      <div className="flex items-center shrink-0">
        <div className="text-right min-w-[70px] sm:min-w-[110px] md:min-w-[130px] pr-3 sm:pr-6 shrink-0">
          <span className={cn(
            "tabular-nums text-sm sm:text-base font-semibold tracking-tight whitespace-nowrap font-sans",
            displayInfo.colorClass
          )}>
            {displayInfo.text}
          </span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 pl-2 sm:pl-3 border-l border-slate-200 dark:border-zinc-800 shrink-0">
          <button 
            type="button"
            data-tour={dataTour ? 'book-edit-btn' : undefined}
            onClick={(e) => onEdit(book, e)}
            className="p-1.5 sm:p-2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-zinc-800/80 rounded-none transition-colors cursor-pointer"
            title="Edit Book"
            aria-label="Edit Book"
          >
            <Pencil size={15} />
          </button>
          {canDelete && (
            <button 
              type="button"
              data-tour={dataTour ? 'book-delete-btn' : undefined}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(book.id, e);
              }}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-none transition-colors cursor-pointer"
              title="Delete Book"
              aria-label="Delete Book"
            >
              <Trash2 size={15} />
            </button>
          )}
          <button 
            type="button"
            onClick={() => onOpen(book.id)}
            className="p-1.5 sm:p-2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-none transition-colors ml-0.5 cursor-pointer"
            title="Open Cashbook"
            aria-label="Open Cashbook"
          >
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
});
CashbookListCard.displayName = 'CashbookListCard';

// Preserve exact original image quality — never compress or downscale user photos/bills!
// Only gently fit ultra-massive (>9.5MB) raw files so Cloudinary's 10MB unsigned limit never rejects the upload.
async function compressImage(file: File): Promise<Blob | File> {
  if (!file.type || !file.type.startsWith('image/')) {
    return file;
  }
  const CLOUDINARY_SAFE_MAX_BYTES = 9.5 * 1024 * 1024; // 9.5 MB
  if (file.size <= CLOUDINARY_SAFE_MAX_BYTES) {
    return file;
  }

  try {
    const fitted = await new Promise<Blob | File>((resolve) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxDim = 3200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (blob && blob.size < file.size) {
            resolve(blob);
          } else {
            resolve(file);
          }
        }, 'image/jpeg', 0.95);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      };
      img.src = objUrl;
    });
    return fitted;
  } catch (err) {
    console.warn('[OriginalQuality] Oversize safeguard fallback to original:', err);
  }

  return file;
}

// Generate crisp lightweight thumbnail URL for Cloudinary images
function getCloudinaryThumbnail(url: string): string {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('blob:') || url.startsWith('data:')) return url;
  return getOptimizedCloudinaryUrl(url, 'preview');
}

// Browser-cache preloader for instant 0ms attachment previews
const preloadedAttachmentUrls = new Set<string>();
function preloadAttachmentImages(urls: string[] | undefined | null) {
  if (!urls || urls.length === 0 || typeof window === 'undefined') return;
  for (const rawUrl of urls) {
    if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) continue;
    const fullUrl = getOptimizedCloudinaryUrl(rawUrl, 'fullscreen');
    if (fullUrl && !preloadedAttachmentUrls.has(fullUrl)) {
      preloadedAttachmentUrls.add(fullUrl);
      const img = new Image();
      img.decoding = 'async';
      img.src = fullUrl;
    }
  }
}

// Ensure base64 string never lands in custom Supabase columns/attachments tables
async function validateAndResolveCloudinaryUrl(url: string, user: any = null): Promise<string> {
  if (!url) return '';
  if (url.startsWith('data:')) {
    console.warn('[Validation] Base64 string detected! Uploading to Cloudinary first...');
    const folder = await getUserCloudinaryFolder(user);
    const uploadedUrl = await uploadToCloudinary(url, folder);
    return uploadedUrl;
  }
  return url;
}

// Persistent caching for cashbooks list
let cachedCashbooks: any[] | null = null;
// Persistent caching for transaction entries: cashbook_id -> Transaction[]
const entriesCache = new Map<string, any[]>();
// Persistent caching for entry fetch timers: cashbook_id -> timestamp
const lastFetchTimeCache = new Map<string, number>();
// Persistent caching for attachments (images): entry_id -> { images: string[], isAi: boolean }
const attachmentCache = new Map<string, { images: string[], isAi: boolean }>();
const revalidatedEntries = new Set<string>();
const inFlightAttachmentQueries = new Map<string, Promise<{ attachments: any[], aiAttachments: any[] }>>();
const inFlightEntriesQueries = new Map<string, Promise<{ data: any[] | null; error: any }>>();
const pendingDeletedBookIds = new Set<string>();
const inFlightOptimisticEntryIds = new Set<string>();

// Cross-device and cross-view instant synchronization helper
function notifyCrossViewSync(bookId?: string | null) {
  try {
    if (typeof window !== 'undefined') {
      const payload = JSON.stringify({ time: Date.now(), bookId });
      localStorage.setItem('trackbook_sync_ping', payload);
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('trackbook_device_sync');
        bc.postMessage(payload);
        bc.close();
      }
    }
  } catch (_) {}
}

// Fast, stable verified column selection for entries to eliminate sequential failed queries
const ENTRY_COLUMNS = 'id, amount, type, description, category, mode, date, image_layout, cashbook_id, user_id, user_name';

async function fetchEntriesFromSupabase(
  userId: string,
  cashbookId?: string | null,
  candidateUserIds: string[] = [userId],
  cashbookIds?: string[]
): Promise<{ data: any[] | null; error: any }> {
  const queryKey = cashbookId 
    ? `book_${cashbookId}` 
    : (cashbookIds && cashbookIds.length > 0 ? `books_${[...cashbookIds].sort().join(',')}` : `user_${userId}`);
  
  if (inFlightEntriesQueries.has(queryKey)) {
    return inFlightEntriesQueries.get(queryKey)!;
  }

  const queryPromise = (async () => {
    try {
      let query = supabase
        .from('entries')
        .select(ENTRY_COLUMNS)
        .order('date', { ascending: false });
        
      if (cashbookId) {
        query = query.eq('cashbook_id', cashbookId);
      } else if (cashbookIds && cashbookIds.length > 0) {
        query = query.in('cashbook_id', cashbookIds).limit(300);
      } else if (candidateUserIds.length > 1) {
        query = query.in('user_id', candidateUserIds).limit(300);
      } else {
        query = query.eq('user_id', userId).limit(300);
      }

      let { data, error } = await query;
      
      // Graceful fallback if user_name is missing from old database schema
      if (error && (error.code === '42703' || error.message?.includes('column "user_name" does not exist'))) {
        const fallbackCols = 'id, amount, type, description, category, mode, date, image_layout, cashbook_id, user_id';
        let fallbackQuery = supabase
          .from('entries')
          .select(fallbackCols)
          .order('date', { ascending: false });
          
        if (cashbookId) {
          fallbackQuery = fallbackQuery.eq('cashbook_id', cashbookId);
        } else if (cashbookIds && cashbookIds.length > 0) {
          fallbackQuery = fallbackQuery.in('cashbook_id', cashbookIds);
        } else if (candidateUserIds.length > 1) {
          fallbackQuery = fallbackQuery.in('user_id', candidateUserIds);
        } else {
          fallbackQuery = fallbackQuery.eq('user_id', userId);
        }
        
        const fallbackRes = await fallbackQuery;
        data = fallbackRes.data as any;
        error = fallbackRes.error;
      }
      
      return { data: data as any[] | null, error };
    } finally {
      inFlightEntriesQueries.delete(queryKey);
    }
  })();

  inFlightEntriesQueries.set(queryKey, queryPromise);
  return queryPromise;
}

// Load from localStorage on startup under a namespace like 'trackbook_attachments_metadata_v2'
try {
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  const savedTimestamp = localStorage.getItem('trackbook_attachments_metadata_v2_timestamp');
  let loadedMeta = true;
  if (savedTimestamp) {
    const timestamp = parseInt(savedTimestamp, 10);
    if (!isNaN(timestamp) && (Date.now() - timestamp > SEVEN_DAYS_MS)) {
      console.log('[Cache] Clearing legacy attachments cache older than 7 days...');
      localStorage.removeItem('trackbook_attachments_metadata_v2');
      localStorage.removeItem('trackbook_attachments_metadata_v2_timestamp');
      loadedMeta = false;
    }
  }

  if (loadedMeta) {
    const savedMeta = localStorage.getItem('trackbook_attachments_metadata_v2');
    if (savedMeta) {
      const parsed = JSON.parse(savedMeta);
      Object.entries(parsed).forEach(([id, val]: [string, any]) => {
        if (val && Array.isArray(val.images)) {
          attachmentCache.set(id, { images: val.images, isAi: !!val.isAi });
        }
      });
      console.log(`[Cache] Preloaded ${attachmentCache.size} item attachment metadata keys from localStorage.`);
    }
  }
  
  if (!localStorage.getItem('trackbook_attachments_metadata_v2_timestamp')) {
    localStorage.setItem('trackbook_attachments_metadata_v2_timestamp', Date.now().toString());
  }
} catch (e) {
  console.error('[Cache] Error loading attachment cache from localStorage:', e);
}

// Helper to save attachmentCache to localStorage
function persistAttachmentCacheToStorage() {
  try {
    const obj: { [key: string]: { images: string[], isAi: boolean } } = {};
    let count = 0;
    attachmentCache.forEach((val, key) => {
      // Limit to 1000 keys to avoid hitting localStorage limit of ~5MB
      if (count < 1000) {
        obj[key] = val;
        count++;
      }
    });
    localStorage.setItem('trackbook_attachments_metadata_v2', JSON.stringify(obj));
  } catch (e) {
    console.error('[Cache] Error saving attachment cache to localStorage:', e);
  }
}

// Persistent custom attachment order registry so reordered images never revert on reload/sync/PDF export
const ATTACHMENT_ORDER_STORAGE_KEY = 'trackbook_attachment_order_v1';
const savedAttachmentOrderMap = new Map<string, string[]>();
const activeOrderSyncEntryIds = new Set<string>();

try {
  const rawOrder = localStorage.getItem(ATTACHMENT_ORDER_STORAGE_KEY);
  if (rawOrder) {
    const parsedOrder = JSON.parse(rawOrder);
    if (parsedOrder && typeof parsedOrder === 'object') {
      Object.entries(parsedOrder).forEach(([entryId, urls]) => {
        if (Array.isArray(urls) && urls.length > 0) {
          savedAttachmentOrderMap.set(entryId, urls.filter((u): u is string => typeof u === 'string'));
        }
      });
    }
  }
} catch (_) {}

function saveLocalAttachmentOrder(entryId: string, orderedUrls: string[]) {
  if (!entryId) return;
  const cleanUrls = orderedUrls.filter(Boolean);
  if (cleanUrls.length === 0) {
    savedAttachmentOrderMap.delete(entryId);
  } else {
    savedAttachmentOrderMap.set(entryId, cleanUrls);
  }
  try {
    const obj: Record<string, string[]> = {};
    let count = 0;
    savedAttachmentOrderMap.forEach((val, key) => {
      if (count < 1000) {
        obj[key] = val;
        count++;
      }
    });
    localStorage.setItem(ATTACHMENT_ORDER_STORAGE_KEY, JSON.stringify(obj));
  } catch (_) {}
}

function getRowTimestampMs(row: any): number {
  const raw = row?.created_at;
  if (!raw) return Number.NaN;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : Number.NaN;
}

function combineAndSortAttachmentRows(entryId: string, manualRows: any[], aiRows: any[]): { images: string[]; isAi: boolean } {
  const tagged = [
    ...manualRows.slice(0, 20).map((r, idx) => ({ row: r, source: 'manual' as const, idx })),
    ...aiRows.slice(0, 20).map((r, idx) => ({ row: r, source: 'ai' as const, idx }))
  ].filter(item => item.row && item.row.file_url);

  // Check if timestamps meaningfully distinguish order across rows
  const parsedTimestamps = tagged.map(t => getRowTimestampMs(t.row));
  const allHaveTimestamps = parsedTimestamps.length > 1 && parsedTimestamps.every(ms => Number.isFinite(ms));
  const hasDistinctTimestamps = allHaveTimestamps && new Set(parsedTimestamps).size > 1;

  if (hasDistinctTimestamps) {
    tagged.sort((a, b) => {
      const ta = getRowTimestampMs(a.row);
      const tb = getRowTimestampMs(b.row);
      if (ta !== tb) return ta - tb;
      const ida = String(a.row.id || '');
      const idb = String(b.row.id || '');
      if (ida && idb && ida !== idb) return ida.localeCompare(idb);
      return a.idx - b.idx;
    });
  } else {
    // Fallback deterministic ordering when timestamps match or are absent
    const savedOrder = savedAttachmentOrderMap.get(entryId);
    if (savedOrder && savedOrder.length > 0) {
      const posMap = new Map<string, number>();
      savedOrder.forEach((url, i) => {
        if (!posMap.has(url)) posMap.set(url, i);
      });
      tagged.sort((a, b) => {
        const pa = posMap.has(a.row.file_url) ? posMap.get(a.row.file_url)! : Number.MAX_SAFE_INTEGER;
        const pb = posMap.has(b.row.file_url) ? posMap.get(b.row.file_url)! : Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        return a.idx - b.idx;
      });
    }
  }

  return {
    images: tagged.map(t => t.row.file_url),
    isAi: aiRows.length > 0
  };
}

// Safely sync edited attachment additions, deletions, AND exact custom order to Supabase
// without ever deleting kept rows before they are safely updated (zero data loss).
async function syncEntryAttachmentOrderToSupabase(
  entryId: string,
  userId: string,
  finalImages: string[],
  uploadedFileMeta: Map<string, string>
): Promise<{ isAi: boolean }> {
  if (!supabase || !entryId || !userId) return { isAi: false };
  const keptImages = finalImages.filter(img => img && !img.startsWith('blob:') && !img.startsWith('data:'));

  activeOrderSyncEntryIds.add(entryId);
  try {
    const [manualRes, aiRes] = await Promise.all([
      supabase.from('attachments').select('*').eq('entry_id', entryId),
      supabase.from('ai_attachments').select('*').eq('entry_id', entryId)
    ]);

    const existingManualRows: any[] = manualRes.data || [];
    const existingAiRows: any[] = aiRes.data || [];
    const keptSet = new Set(keptImages);

    // 1. Delete ONLY rows whose URL was removed by the user (using exact row id, never brittle URL string quoting)
    const removedManualIds = existingManualRows
      .filter(r => r.id && !keptSet.has(r.file_url))
      .map(r => r.id);
    const removedAiIds = existingAiRows
      .filter(r => r.id && !keptSet.has(r.file_url))
      .map(r => r.id);

    const deleteTasks: Promise<any>[] = [];
    if (removedManualIds.length > 0) {
      deleteTasks.push(Promise.resolve(supabase.from('attachments').delete().in('id', removedManualIds)));
    }
    if (removedAiIds.length > 0) {
      deleteTasks.push(Promise.resolve(supabase.from('ai_attachments').delete().in('id', removedAiIds)));
    }
    if (deleteTasks.length > 0) {
      await Promise.allSettled(deleteTasks);
    }

    // 2. Build pools of surviving rows by file_url so duplicates are handled accurately
    const manualPool = new Map<string, any[]>();
    existingManualRows
      .filter(r => keptSet.has(r.file_url))
      .forEach(r => {
        const list = manualPool.get(r.file_url) || [];
        list.push(r);
        manualPool.set(r.file_url, list);
      });

    const aiPool = new Map<string, any[]>();
    existingAiRows
      .filter(r => keptSet.has(r.file_url))
      .forEach(r => {
        const list = aiPool.get(r.file_url) || [];
        list.push(r);
        aiPool.set(r.file_url, list);
      });

    // 3. Assign distinct sequential created_at timestamps matching the exact user-chosen order
    const baseMs = Date.now() - keptImages.length * 1000;
    const newManualInserts: any[] = [];
    const updateTasks: Promise<any>[] = [];
    let hasSurvivingAi = false;

    for (let i = 0; i < keptImages.length; i++) {
      const url = keptImages[i];
      const orderedTimestamp = new Date(baseMs + i * 1000).toISOString();

      const mList = manualPool.get(url);
      if (mList && mList.length > 0) {
        const row = mList.shift()!;
        if (row.id && 'created_at' in row) {
          updateTasks.push(
            Promise.resolve(
              supabase
                .from('attachments')
                .update({ created_at: orderedTimestamp })
                .eq('id', row.id)
            ).then((res: any) => {
              if (res?.error) {
                console.warn('[AttachmentOrder] Could not update attachments.created_at:', res.error.message);
              }
            })
          );
        }
        continue;
      }

      const aList = aiPool.get(url);
      if (aList && aList.length > 0) {
        hasSurvivingAi = true;
        const row = aList.shift()!;
        if (row.id && 'created_at' in row) {
          updateTasks.push(
            Promise.resolve(
              supabase
                .from('ai_attachments')
                .update({ created_at: orderedTimestamp })
                .eq('id', row.id)
            ).then((res: any) => {
              if (res?.error) {
                console.warn('[AttachmentOrder] Could not update ai_attachments.created_at:', res.error.message);
              }
            })
          );
        }
        continue;
      }

      // Brand-new uploaded URL not yet in Supabase
      newManualInserts.push({
        entry_id: entryId,
        user_id: userId,
        file_url: url,
        file_name: uploadedFileMeta.get(url) || 'attachment',
        file_type: 'image',
        created_at: orderedTimestamp
      });
    }

    if (newManualInserts.length > 0) {
      const { error: insertErr } = await supabase.from('attachments').insert(newManualInserts);
      if (insertErr && (insertErr.code === '42703' || insertErr.message?.includes('created_at'))) {
        const fallbackInserts = newManualInserts.map(({ created_at: _omit, ...rest }) => rest);
        await supabase.from('attachments').insert(fallbackInserts);
      }
    }

    if (updateTasks.length > 0) {
      await Promise.allSettled(updateTasks);
    }

    return { isAi: hasSurvivingAi };
  } catch (err) {
    console.warn('[AttachmentOrder] Failed to sync order to Supabase, local order preserved:', err);
    return { isAi: false };
  } finally {
    activeOrderSyncEntryIds.delete(entryId);
  }
}

/**
 * Instant, eager-loading Image component — zero loading spinner, full original quality in fullscreen preview
 */
const OptimizedImage = React.memo(({
  src,
  alt,
  className,
  type = 'preview',
  onClick,
  ...props
}: {
  src: string;
  alt: string;
  className?: string;
  type?: 'preview' | 'fullscreen';
  onClick?: () => void;
  [key: string]: any;
}) => {
  const isLocal = !!(src && (src.startsWith('blob:') || src.startsWith('data:')));
  const [retryCount, setRetryCount] = React.useState(0);
  const [hasError, setHasError] = React.useState(false);
  const [fullLoaded, setFullLoaded] = React.useState(isLocal);
  const imgRef = React.useRef<HTMLImageElement | null>(null);

  React.useEffect(() => {
    setHasError(false);
    setRetryCount(0);
    if (isLocal) {
      setFullLoaded(true);
    } else if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setFullLoaded(true);
    } else {
      setFullLoaded(false);
    }
  }, [src, isLocal]);

  const optimizedUrl = React.useMemo(() => {
    if (!src || hasError) return '';
    if (isLocal) return src;
    const baseUrl = getOptimizedCloudinaryUrl(src, type);
    if (!baseUrl) return '';
    if (retryCount > 0) {
      const sep = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${sep}retry=${retryCount}`;
    }
    return baseUrl;
  }, [src, type, retryCount, hasError, isLocal]);

  const handleError = () => {
    console.warn(`[ImageLoad] Failed to load ${src}. Attempt ${retryCount}/3`);
    if (!navigator.onLine) {
      setHasError(true);
      return;
    }

    if (retryCount < 3) {
      setTimeout(() => {
        setRetryCount(prev => prev + 1);
      }, (retryCount + 1) * 1000);
    } else {
      setHasError(true);
    }
  };

  // Safe offline / failed visual fallback
  if (hasError || !src) {
    return (
      <div 
        className={cn(
          "flex flex-col items-center justify-center bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-400 dark:text-slate-600 p-2 text-center rounded-lg min-h-[100px] select-none",
          className
        )}
        onClick={() => {
          setHasError(false);
          setRetryCount(0);
          if (onClick) onClick();
        }}
      >
        <ImageIcon size={20} className="mb-1 text-slate-400 dark:text-zinc-500 opacity-60" />
        <span className="font-bold text-[9px] uppercase tracking-wider">Failed / Offline</span>
        <span className="text-[7px] text-slate-400/80 dark:text-slate-600 mt-0.5">Click to retry</span>
      </div>
    );
  }

  if (type === 'fullscreen') {
    const thumbUrl = !isLocal ? getCloudinaryThumbnail(src) : '';
    return (
      <div className="relative flex items-center justify-center m-auto max-w-full max-h-full">
        {/* Instant cached thumbnail underneath only while full original finishes first network paint — no blur, no spinner */}
        {thumbUrl && thumbUrl !== optimizedUrl && !fullLoaded && (
          <img
            src={thumbUrl}
            alt={alt}
            loading="eager"
            decoding="sync"
            className={cn(className, "pointer-events-none select-none")}
          />
        )}

        {/* Full-resolution untouched original image */}
        <img
          ref={imgRef}
          src={optimizedUrl}
          alt={alt}
          className={cn(
            className,
            !fullLoaded && thumbUrl && thumbUrl !== optimizedUrl ? "absolute inset-0 m-auto opacity-0" : "opacity-100"
          )}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onLoad={() => setFullLoaded(true)}
          onError={handleError}
          onClick={onClick}
          {...props}
        />
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={optimizedUrl}
      alt={alt}
      className={className}
      loading="eager"
      decoding="async"
      onError={handleError}
      onClick={onClick}
      {...props}
    />
  );
});
OptimizedImage.displayName = 'OptimizedImage';

// Per-cashbook cached computed balances map: cashbook_id -> Map<transaction_id, number>
const computedBalancesCache = new Map<string, Map<string, number>>();
// Track the transaction keys/IDs list to see if the structure matches: cashbook_id -> string signature
const computedBalancesSignatureCache = new Map<string, string>();

interface CustomVirtualResult {
  startIndex: number;
  endIndex: number;
  paddingTop: number;
  paddingBottom: number;
}

function useVirtualWindow({
  itemsCount,
  itemHeight,
  containerRef,
}: {
  itemsCount: number;
  itemHeight: number;
  containerRef: React.RefObject<HTMLElement | null>;
}): CustomVirtualResult {
  const [scrollY, setScrollY] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(800);

  useEffect(() => {
    let scrollTicked = false;
    let resizeTicked = false;

    const handleScroll = () => {
      if (!scrollTicked) {
        window.requestAnimationFrame(() => {
          setScrollY(window.scrollY);
          scrollTicked = false;
        });
        scrollTicked = true;
      }
    };

    const handleResize = () => {
      if (!resizeTicked) {
        window.requestAnimationFrame(() => {
          setViewportHeight(window.innerHeight);
          resizeTicked = false;
        });
        resizeTicked = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    // Initial values
    setScrollY(window.scrollY);
    setViewportHeight(window.innerHeight);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const { startIndex, endIndex, paddingTop, paddingBottom } = useMemo(() => {
    const el = containerRef.current;
    if (!el || itemsCount === 0) {
      return { startIndex: 0, endIndex: Math.min(itemsCount - 1, 10), paddingTop: 0, paddingBottom: 0 };
    }

    const rect = el.getBoundingClientRect();
    const containerTop = rect.top + window.scrollY;
    const offset = Math.max(0, scrollY - containerTop);

    // Buffer of 6 elements before and after
    const startIndex = Math.max(0, Math.floor(offset / itemHeight) - 6);
    const endIndex = Math.min(itemsCount - 1, Math.floor((offset + viewportHeight) / itemHeight) + 6);

    const paddingTop = startIndex * itemHeight;
    const paddingBottom = Math.max(0, (itemsCount - 1 - endIndex) * itemHeight);

    return { startIndex, endIndex, paddingTop, paddingBottom };
  }, [scrollY, viewportHeight, itemsCount, itemHeight, containerRef]);

  return {
    startIndex,
    endIndex,
    paddingTop,
    paddingBottom,
  };
}

// Core micro-elements and memoized sub-components
const AttachmentCell = React.memo(({
  images,
  transactionId,
  uploadStatuses,
  handleRetryUpload,
  setPreviewImages,
  setPreviewIndex,
  setPreviewRotation,
  setPreviewZoom,
  theme
}: {
  images: string[] | undefined;
  transactionId: string;
  uploadStatuses: any;
  handleRetryUpload: (blobUrl: string, transactionId: string) => void;
  setPreviewImages: (imgs: string[]) => void;
  setPreviewIndex: (idx: number) => void;
  setPreviewRotation: (deg: number) => void;
  setPreviewZoom: (zoom: number) => void;
  theme: string;
}) => {
  if (!images || images.length === 0) return null;
  
  const isUploading = images.some(img => {
    const status = uploadStatuses[img]?.status;
    return status === 'uploading' || (img.startsWith('blob:') && status !== 'failed' && status !== 'success');
  });
  
  const isFailed = images.some(img => uploadStatuses[img]?.status === 'failed');
  
  return (
    <div className="relative inline-block group/desktop-attach py-1">
      {isFailed ? (
        <button 
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            images.forEach(img => {
              if (uploadStatuses[img]?.status === 'failed') {
                handleRetryUpload(img, transactionId);
              }
            });
          }}
          className="flex items-center gap-1.5 text-[10px] font-black tracking-wider text-rose-500 hover:text-rose-600 transition-colors cursor-pointer"
        >
          <RotateCw size={11} className="animate-pulse" />
          <div className="text-left">
            <p className="text-[10px] font-black leading-none">RETRY UPLOAD</p>
            <p className="text-[8px] font-bold text-rose-400 mt-0.5">Some uploads failed</p>
          </div>
        </button>
      ) : (
        <button 
          type="button"
          onMouseEnter={() => preloadAttachmentImages(images)}
          onTouchStart={() => preloadAttachmentImages(images)}
          onClick={(e) => {
            e.stopPropagation();
            preloadAttachmentImages(images);
            setPreviewImages(images);
            setPreviewIndex(0);
            setPreviewRotation(0);
            setPreviewZoom(1);
          }}
          className={cn(
            "flex items-center gap-2 text-left transition-all cursor-pointer group/bill",
            isUploading 
              ? "text-indigo-600 dark:text-indigo-400" 
              : "text-slate-500 hover:text-indigo-600"
          )}
          title="Click to preview bills"
        >
          {/* Clean Paperclip Icon Badge (in place of photo preview) */}
          <div className={cn(
            "w-7 h-7 rounded-lg shrink-0 flex items-center justify-center border transition-colors shadow-xs",
            isUploading 
              ? "bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950/40 dark:border-indigo-900/40 dark:text-indigo-400"
              : "bg-slate-100 border-slate-200 text-slate-500 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-400 group-hover/bill:text-indigo-600 group-hover/bill:border-indigo-200"
          )}>
            {isUploading ? (
              <Loader2 size={13} className="animate-spin text-indigo-500" />
            ) : (
              <Paperclip size={14} className="shrink-0" />
            )}
          </div>

          <div className="text-left">
            <p className="text-[11px] font-bold leading-none flex items-center gap-1">
              <span>{images.length}</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                {images.length === 1 ? 'Attachment' : 'Attachments'}
              </span>
            </p>
            {isUploading && (
              <p className="text-[9px] font-semibold text-indigo-500 dark:text-indigo-400 mt-0.5">
                Syncing...
              </p>
            )}
          </div>
        </button>
      )}
      
      {isUploading && (
        <div className="absolute left-0 right-0 bottom-0 h-[2px] bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
          <div className="absolute top-0 bottom-0 w-[40%] bg-emerald-500 rounded-full animate-progress-smooth" />
        </div>
      )}
    </div>
  );
});
AttachmentCell.displayName = 'AttachmentCell';

const MobileTransactionRow = React.memo(({
  t,
  runningBalance,
  selected,
  isCurrentlyDeleting,
  onTouchStart,
  onTouchEnd,
  onClick,
  uploadStatuses,
  handleRetryUpload,
  setPreviewImages,
  setPreviewIndex,
  setPreviewRotation,
  setPreviewZoom,
  handleEditTransaction,
  handleDeleteTransaction,
  theme,
  index,
  isJustEdited,
  isTourFirstRow
}: {
  t: Transaction;
  runningBalance: number;
  selected: boolean;
  isCurrentlyDeleting: boolean;
  onTouchStart: (id: string) => void;
  onTouchEnd: () => void;
  onClick: (id: string) => void;
  uploadStatuses: any;
  handleRetryUpload: (blobUrl: string, transactionId: string) => void;
  setPreviewImages: (imgs: string[]) => void;
  setPreviewIndex: (idx: number) => void;
  setPreviewRotation: (deg: number) => void;
  setPreviewZoom: (zoom: number) => void;
  handleEditTransaction: (t: Transaction) => void;
  handleDeleteTransaction: (id: string) => void;
  theme: string;
  index: number;
  isJustEdited?: boolean;
  isTourFirstRow?: boolean;
}) => {
  return (
    <motion.div
      id={`entry-${t.id}`}
      initial={false}
      animate={
        isCurrentlyDeleting 
          ? { opacity: 0, x: -100, scale: 0.9, height: 0, margin: 0, padding: 0 } 
          : { opacity: 1, y: 0, scale: 1 }
      }
      transition={{ duration: 0.16, ease: "easeOut" }}
      onMouseDown={() => onTouchStart(t.id)}
      onMouseUp={onTouchEnd}
      onTouchStart={() => onTouchStart(t.id)}
      onTouchEnd={onTouchEnd}
      onClick={() => onClick(t.id)}
      className={cn(
        "rounded-[20px] border shadow-sm relative transition-colors select-none overflow-hidden duration-150 cursor-pointer",
        isCurrentlyDeleting ? "border-transparent bg-transparent" : "p-4.5 sm:p-5",
        isJustEdited
          ? (theme === 'dark' ? "gemini-border-card bg-zinc-950 border-transparent shadow-lg" : "gemini-border-card bg-white border-transparent shadow-lg")
          : selected
            ? (theme === 'dark' ? "border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-950/20" : "border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20 shadow-md") 
            : (theme === 'dark' ? "bg-zinc-950 border-zinc-900 hover:border-zinc-800" : "bg-white border-slate-100 hover:border-slate-200")
      )}
    >
      <div className="flex justify-between items-center gap-3 mb-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={cn(
            "px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-lg transition-colors duration-300",
            theme === 'dark' ? "bg-indigo-950 text-indigo-400 border border-indigo-900/30" : "bg-indigo-50 text-indigo-600 border border-indigo-100/30"
          )}>
            {t.category}
          </span>
          <span className={cn(
            "px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-lg transition-colors duration-300",
            theme === 'dark' ? "bg-zinc-900 text-slate-300 border border-zinc-800" : "bg-slate-50 text-slate-500 border border-slate-100"
          )}>
            {t.mode}
          </span>
          {getTransactionSource(t) === 'AI' && (
            <span className={cn(
              "px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-lg transition-colors shrink-0 flex items-center gap-0.5",
              theme === 'dark' ? "bg-amber-955/30 text-amber-400 border border-amber-900/40" : "bg-amber-50 text-amber-600 border-amber-200"
            )}>
              <Sparkles size={10} />
              AI
            </span>
          )}
          {getTransactionSource(t) === 'Imported' && (
            <span className={cn(
              "px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-lg transition-colors shrink-0",
              theme === 'dark' ? "bg-sky-950 text-sky-400 border border-sky-900/30" : "bg-sky-50 text-sky-700 border border-sky-100"
            )}>
              Imported
            </span>
          )}
        </div>
        <div className="text-right flex flex-col items-end">
          <p className={cn(
            "text-base font-black tracking-tight",
            t.type === 'in' ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-450"
          )}>
            {t.type === 'in' ? '+' : '-'}{formatCurrency(t.amount)}
          </p>
          <p className={cn(
            "text-[10px] font-bold tracking-tight mt-0.5 transition-colors duration-300",
            theme === 'dark' ? "text-zinc-500" : "text-slate-400"
          )}>
            Bal: {formatCurrency(runningBalance)}
          </p>
        </div>
      </div>

      <div className="mb-3.5 flex items-center justify-between gap-2 overflow-hidden">
        <p 
          className={cn(
            "text-[13px] font-semibold transition-colors duration-300 truncate whitespace-nowrap overflow-hidden text-ellipsis flex-1 min-w-0 block",
            theme === 'dark' ? "text-slate-200" : "text-slate-850"
          )}
          title={t.description || 'No details provided'}
        >
          {t.description || 'No details provided'}
        </p>
        
        <div className="flex items-center gap-1.5">
          {getTransactionSource(t) === 'AI' && (
            <div className="bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px] font-extrabold tracking-wide uppercase px-2 py-0.5 rounded-md flex items-center gap-0.5 shadow-sm border border-amber-500/15">
              <Sparkles size={10} />
              AI
            </div>
          )}
          {t.imageLayout && (
            <div className={cn(
              "text-[9px] font-black px-2 py-0.5 rounded-md shadow-sm uppercase border",
              t.imageLayout === 'merge' 
                ? (theme === 'dark' ? "bg-indigo-950/45 text-indigo-400 border-indigo-900/30" : "bg-indigo-50 text-indigo-600 border-indigo-100")
                : (theme === 'dark' ? "bg-zinc-900 text-slate-400 border-zinc-800" : "bg-slate-50 text-slate-500 border-slate-100")
            )}>
              {t.imageLayout}
            </div>
          )}
        </div>
      </div>

      <div className={cn(
        "flex items-center justify-between pt-3 border-t transition-colors duration-300",
        theme === 'dark' ? "border-zinc-900/60" : "border-slate-100/80"
      )}>
        <div className="flex items-center gap-2">
          {t.images && t.images.length > 0 ? (() => {
            const isUploading = t.images.some(img => {
              const status = uploadStatuses[img]?.status;
              return status === 'uploading' || (img.startsWith('blob:') && status !== 'failed' && status !== 'success');
            });
            const isFailed = t.images.some(img => uploadStatuses[img]?.status === 'failed');
            
            return (
              <div className="relative inline-block py-1">
                {isFailed ? (
                  <button 
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      t.images!.forEach(img => {
                        if (uploadStatuses[img]?.status === 'failed') {
                          handleRetryUpload(img, t.id);
                        }
                      });
                    }}
                    className="flex items-center gap-1 text-[10px] font-extrabold tracking-wide text-rose-500 hover:text-rose-650 transition-colors cursor-pointer"
                  >
                    <RotateCw size={10} className="animate-pulse" />
                    <span>RETRY UPLOAD</span>
                  </button>
                ) : (
                  <button 
                    type="button"
                    onMouseEnter={() => preloadAttachmentImages(t.images!)}
                    onTouchStart={() => preloadAttachmentImages(t.images!)}
                    onClick={(e) => {
                      e.stopPropagation();
                      preloadAttachmentImages(t.images!);
                      setPreviewImages(t.images!);
                      setPreviewIndex(0);
                      setPreviewRotation(0);
                      setPreviewZoom(1);
                    }}
                    className={cn(
                      "flex items-center gap-1.5 transition-colors duration-300 text-[10px] font-bold cursor-pointer py-0.5 px-2 rounded-lg border",
                      isUploading 
                        ? "text-indigo-600 border-indigo-200/50 bg-indigo-50/50 dark:text-indigo-400 dark:border-indigo-900/50 dark:bg-indigo-950/30" 
                        : (theme === 'dark' ? "text-indigo-400 border-indigo-950 bg-indigo-950/10 hover:text-indigo-300" : "text-indigo-650 border-indigo-100 bg-indigo-50/10 hover:text-indigo-700")
                    )}
                    title="Click for instant preview"
                  >
                    {isUploading ? (
                      <Loader2 size={11} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <Paperclip size={12} className="shrink-0 text-slate-500 dark:text-slate-400" />
                    )}
                    <span>
                      {isUploading 
                        ? "Syncing to cloud..." 
                        : `${t.images.length} ${t.images.length === 1 ? 'Attachment' : 'Attachments'}`}
                    </span>
                  </button>
                )}
                
                {isUploading && (
                  <div className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-0.5">
                    <div className="absolute top-0 bottom-0 w-[40%] bg-emerald-500 rounded-full animate-progress-smooth" />
                  </div>
                )}
              </div>
            );
          })() : (
            <div className={cn(
              "flex items-center gap-1 transition-colors duration-300",
              theme === 'dark' ? "text-zinc-700" : "text-slate-250"
            )}>
              <Paperclip size={11} />
              <span className="text-[10px] font-black">0</span>
            </div>
          )}
          <span className={cn(
            "transition-colors duration-300",
            theme === 'dark' ? "text-zinc-800" : "text-slate-150"
          )}>•</span>
          <span className={cn(
            "text-[10px] font-bold tracking-tight transition-colors duration-300",
            theme === 'dark' ? "text-zinc-500" : "text-slate-400"
          )}>
            {safeFormatTime(t.date, { hour: '2-digit', minute: '2-digit', hour12: true })}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button 
            data-tour={isTourFirstRow ? 'entry-edit-btn' : undefined}
            onClick={(e) => { e.stopPropagation(); handleEditTransaction(t); }}
            className={cn(
              "w-8 h-8 flex items-center justify-center rounded-lg transition-all cursor-pointer hover:scale-105 active:scale-90 border shadow-sm",
              theme === 'dark' ? "bg-zinc-900 border-zinc-850/60 text-slate-400 hover:text-indigo-400" : "bg-slate-50 border-slate-100 text-slate-500 hover:bg-slate-100 hover:text-indigo-650"
            )}
            aria-label="Edit Transaction"
          >
            <Pencil size={12.5} />
          </button>
          <button 
            data-tour={isTourFirstRow ? 'entry-delete-btn' : undefined}
            onClick={(e) => { e.stopPropagation(); handleDeleteTransaction(t.id); }}
            className={cn(
              "w-8 h-8 flex items-center justify-center rounded-lg transition-all cursor-pointer hover:scale-105 active:scale-90 border shadow-sm",
              theme === 'dark' ? "bg-zinc-900 border-zinc-850/60 text-rose-400 hover:text-rose-500" : "bg-rose-50 border-rose-150 text-rose-500 hover:bg-rose-100 hover:text-rose-650"
            )}
            aria-label="Delete Transaction"
          >
            <Trash2 size={12.5} />
          </button>
        </div>
      </div>
    </motion.div>
  );
});
MobileTransactionRow.displayName = 'MobileTransactionRow';

const DesktopTransactionRow = React.memo(({
  t,
  runningBalance,
  selected,
  isCurrentlyDeleting,
  toggleSelectTransaction,
  handleEditTransaction,
  handleDeleteTransaction,
  handleRetryUpload,
  uploadStatuses,
  setPreviewImages,
  setPreviewIndex,
  setPreviewRotation,
  setPreviewZoom,
  theme,
  index,
  isJustEdited,
  isTourFirstRow
}: {
  t: Transaction;
  runningBalance: number;
  selected: boolean;
  isCurrentlyDeleting: boolean;
  toggleSelectTransaction: (id: string) => void;
  handleEditTransaction: (t: any) => void;
  handleDeleteTransaction: (id: string) => void;
  handleRetryUpload: (blobUrl: string, transactionId: string) => void;
  uploadStatuses: any;
  setPreviewImages: (imgs: string[]) => void;
  setPreviewIndex: (idx: number) => void;
  setPreviewRotation: (deg: number) => void;
  setPreviewZoom: (zoom: number) => void;
  theme: string;
  index: number;
  isJustEdited?: boolean;
  isTourFirstRow?: boolean;
}) => {
  return (
    <motion.tr 
      id={`entry-${t.id}`}
      initial={{ opacity: 0, y: 12 }}
      animate={
        isCurrentlyDeleting 
          ? { opacity: 0, x: -50, scale: 0.95 } 
          : { opacity: 1, x: 0, scale: 1, y: 0 }
      }
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1], delay: Math.min(index * 0.03, 0.35) }}
      className={cn(
        "group transition-all",
        isJustEdited
          ? (theme === 'dark' ? "gemini-border-row bg-indigo-950/15" : "gemini-border-row bg-indigo-50/25")
          : theme === 'dark' ? "hover:bg-slate-800/30" : "hover:bg-slate-50/50",
        selected && (theme === 'dark' ? "bg-indigo-900/10" : "bg-indigo-50/50"),
        isCurrentlyDeleting && "pointer-events-none opacity-50"
      )}
    >
      <td className="px-3 sm:px-6 py-4">
        <button 
          type="button"
          onClick={() => toggleSelectTransaction(t.id)}
          className={cn(
            "w-5 h-5 rounded border-2 flex items-center justify-center transition-colors",
            selected
              ? "bg-indigo-600 border-indigo-600 text-white"
              : "border-slate-300 dark:border-slate-700 group-hover:border-indigo-500"
          )}
        >
          {selected && <CheckSquare size={14} />}
        </button>
      </td>
      <td className="px-3 sm:px-6 py-4 whitespace-nowrap">
        <p className={cn(
          "font-bold text-sm",
          theme === 'dark' ? "text-slate-200" : "text-slate-800"
        )}>
          {safeFormatDate(t.date, { day: '2-digit', month: 'short', year: 'numeric' })}
        </p>
        <p className={cn(
          "text-[10px] font-bold uppercase tracking-tight",
          theme === 'dark' ? "text-slate-400" : "text-slate-500"
        )}>
          {safeFormatTime(t.date, { hour: '2-digit', minute: '2-digit', hour12: true })}
        </p>
      </td>
      <td className="px-3 sm:px-6 py-4 max-w-[240px] sm:max-w-xs md:max-w-sm">
        <div className="flex items-center gap-2 overflow-hidden">
          <p 
            className={cn(
              "text-sm font-bold transition-colors duration-300 truncate whitespace-nowrap overflow-hidden text-ellipsis block",
              theme === 'dark' ? "text-slate-300" : "text-black"
            )}
            title={t.description || '--'}
          >
            {t.description || '--'}
          </p>
          {getTransactionSource(t) === 'Imported' && (
            <span className={cn(
              "px-1.5 py-0.5 text-[9px] font-black rounded-full border uppercase shrink-0 transition-all",
              theme === 'dark' ? "bg-sky-950/40 text-sky-400 border-sky-800/40" : "bg-sky-50 text-sky-600 border-sky-200"
            )}>
              Imported
            </span>
          )}
          {getTransactionSource(t) === 'AI' && (
            <span className={cn(
              "px-1.5 py-0.5 text-[9px] font-black rounded-full flex items-center gap-0.5 border",
              theme === 'dark' ? "bg-amber-900/40 text-amber-400 border-amber-800" : "bg-amber-50 text-amber-600 border-amber-200"
            )}>
              <Sparkles size={10} />
              AI
            </span>
          )}
          {t.imageLayout && (
            <span className={cn(
              "px-1.5 py-0.5 text-[9px] font-black rounded-full border uppercase",
              t.imageLayout === 'merge'
                ? (theme === 'dark' ? "bg-indigo-900/40 text-indigo-400" : "bg-indigo-50 text-indigo-600 border-indigo-200")
                : (theme === 'dark' ? "bg-slate-800 text-slate-400 border-slate-700" : "bg-slate-50 text-slate-500 border-slate-200")
            )}>
              {t.imageLayout}
            </span>
          )}
        </div>
      </td>
      <td className="px-3 sm:px-6 py-4 whitespace-nowrap">
        <p className={cn(
          "text-sm font-bold transition-colors duration-300",
          theme === 'dark' ? "text-slate-300" : "text-black"
        )}>{t.category}</p>
      </td>
      <td className="px-3 sm:px-6 py-4 whitespace-nowrap">
        <p className={cn(
          "text-sm font-bold transition-colors duration-300",
          theme === 'dark' ? "text-slate-300" : "text-black"
        )}>{t.mode}</p>
      </td>
      <td className="px-3 sm:px-6 py-4 whitespace-nowrap">
        <AttachmentCell
          images={t.images}
          transactionId={t.id}
          uploadStatuses={uploadStatuses}
          handleRetryUpload={handleRetryUpload}
          setPreviewImages={setPreviewImages}
          setPreviewIndex={setPreviewIndex}
          setPreviewRotation={setPreviewRotation}
          setPreviewZoom={setPreviewZoom}
          theme={theme}
        />
      </td>
      <td className={cn(
        "px-3 sm:px-6 py-4 text-right font-black whitespace-nowrap tabular-nums",
        t.type === 'in' ? "text-emerald-600" : "text-rose-600",
        "text-xs sm:text-sm"
      )}>
        {formatCurrency(t.amount)}
      </td>
      <td className={cn(
        "px-3 sm:px-6 py-4 text-right font-black transition-colors duration-300 whitespace-nowrap tabular-nums",
        theme === 'dark' ? "text-slate-100" : "text-black",
        "text-xs sm:text-sm"
      )}>
        <span>{formatCurrency(runningBalance)}</span>
      </td>
      <td className="px-3 sm:px-6 py-4">
        <div className={cn(
          "flex items-center justify-center gap-2 transition-opacity",
          isTourFirstRow ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        )}>
          <button 
            type="button"
            data-tour={isTourFirstRow ? 'entry-edit-btn' : undefined}
            onClick={() => handleEditTransaction(t)}
            className={cn(
              "p-1.5 text-slate-400 rounded-lg transition-all cursor-pointer",
              theme === 'dark' ? "hover:text-indigo-400 hover:bg-indigo-900/20" : "hover:text-indigo-600 hover:bg-indigo-50"
            )}
          >
            <Pencil size={16} />
          </button>
          <button 
            type="button"
            data-tour={isTourFirstRow ? 'entry-delete-btn' : undefined}
            onClick={() => handleDeleteTransaction(t.id)}
            className={cn(
              "p-1.5 text-slate-400 rounded-lg transition-all cursor-pointer",
              theme === 'dark' ? "hover:text-rose-400 hover:bg-rose-900/20" : "hover:text-rose-600 hover:bg-rose-50"
            )}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </td>
    </motion.tr>
  );
});
DesktopTransactionRow.displayName = 'DesktopTransactionRow';

const SummaryCards = React.memo(({ totals, theme }: { totals: { in: number; out: number; net: number }; theme: string }) => {
  return (
    <>
      {/* Mobile Summary Card (Reference Image Style) */}
      <div className={cn(
        "lg:hidden rounded-2xl border shadow-sm overflow-hidden transition-colors duration-300",
        theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
      )}>
        <div className="p-3 px-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className={cn(
              "text-sm font-bold transition-colors duration-300",
              theme === 'dark' ? "text-slate-100" : "text-black"
            )}>Net Balance</h3>
            <p className={cn(
              "font-black transition-colors duration-300",
              theme === 'dark' ? "text-slate-100" : "text-black",
              "text-sm"
            )}>
              {formatCurrency(totals.net)}
            </p>
          </div>
          
          <div className={cn(
            "space-y-1.5 pt-1.5 border-t transition-colors duration-300",
            theme === 'dark' ? "border-zinc-800" : "border-slate-50"
          )}>
            <div className="flex items-center justify-between">
              <p className={cn(
                "text-xs font-bold transition-colors duration-300",
                theme === 'dark' ? "text-slate-400" : "text-slate-500"
              )}>Total In (+)</p>
              <p className={cn(
                "font-black text-emerald-600",
                "text-xs"
              )}>{formatCurrency(totals.in)}</p>
            </div>
            <div className="flex items-center justify-between">
              <p className={cn(
                "text-xs font-bold transition-colors duration-300",
                theme === 'dark' ? "text-slate-400" : "text-slate-500"
              )}>Total Out (-)</p>
              <p className={cn(
                "font-black text-rose-600",
                "text-xs"
              )}>{formatCurrency(totals.out)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Balance Cards Row (Desktop Only) */}
      <div className="hidden lg:grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        <div className={cn(
          "p-6 rounded-3xl border flex items-center gap-4 shadow-sm transition-colors duration-300",
          theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
        )}>
          <div className={cn(
            "p-3 rounded-2xl",
            theme === 'dark' ? "bg-emerald-900/20 text-emerald-400" : "bg-emerald-50 text-emerald-600"
          )}>
            <Plus size={24} />
          </div>
          <div>
            <p className={cn(
              "text-sm font-bold uppercase tracking-wider",
              theme === 'dark' ? "text-slate-400" : "text-slate-500"
            )}>Cash In</p>
            <p className={cn(
              "font-black text-emerald-600 dark:text-emerald-400",
              "text-xl"
            )}>
              {formatCurrency(totals.in)}
            </p>
          </div>
        </div>

        <div className={cn(
          "p-6 rounded-3xl border flex items-center gap-4 shadow-sm transition-colors duration-300",
          theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
        )}>
          <div className={cn(
            "p-3 rounded-2xl",
            theme === 'dark' ? "bg-rose-900/20 text-rose-400" : "bg-rose-50 text-rose-600"
          )}>
            <Minus size={24} />
          </div>
          <div>
            <p className={cn(
              "text-sm font-bold uppercase tracking-wider",
              theme === 'dark' ? "text-slate-400" : "text-slate-500"
            )}>Cash Out</p>
            <p className={cn(
              "font-black text-rose-600 dark:text-rose-400",
              "text-xl"
            )}>
              {formatCurrency(totals.out)}
            </p>
          </div>
        </div>

        <div className={cn(
          "p-6 rounded-3xl border flex items-center gap-4 shadow-sm transition-colors duration-300",
          theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
        )}>
          <div className={cn(
            "p-3 rounded-2xl",
            theme === 'dark' ? "bg-indigo-900/20 text-indigo-400" : "bg-indigo-50 text-indigo-600"
          )}>
            <Wallet size={24} />
          </div>
          <div>
            <p className={cn(
              "text-sm font-bold uppercase tracking-wider",
              theme === 'dark' ? "text-slate-400" : "text-slate-500"
            )}>Net Balance</p>
            <p className={cn(
              "font-black text-indigo-600 dark:text-indigo-400",
              "text-xl"
            )}>
              {formatCurrency(totals.net)}
            </p>
          </div>
        </div>
      </div>
    </>
  );
});
SummaryCards.displayName = 'SummaryCards';

async function fetchAttachmentsDeduplicated(entryIds: string[]): Promise<{ attachments: any[], aiAttachments: any[] }> {
  const sortedIds = [...entryIds].sort();
  const batchKey = sortedIds.join(',');
  
  if (inFlightAttachmentQueries.has(batchKey)) {
    console.log(`[Deduplication] Reusing in-flight attachments query promise for ${entryIds.length} entries.`);
    return inFlightAttachmentQueries.get(batchKey)!;
  }
  
  const queryPromise = (async () => {
    try {
      const startTime = performance.now();
      let [attachmentsRes, aiAttachmentsRes]: [any, any] = await Promise.all([
        supabase.from('attachments').select('id, entry_id, file_url, created_at').in('entry_id', entryIds).order('created_at', { ascending: true }),
        supabase.from('ai_attachments').select('id, entry_id, file_url, created_at').in('entry_id', entryIds).order('created_at', { ascending: true })
      ]);

      // Safe fallback if any table lacks created_at column
      if (attachmentsRes.error && attachmentsRes.error.code === '42703') {
        attachmentsRes = await supabase.from('attachments').select('id, entry_id, file_url').in('entry_id', entryIds);
      }
      if (aiAttachmentsRes.error && aiAttachmentsRes.error.code === '42703') {
        aiAttachmentsRes = await supabase.from('ai_attachments').select('id, entry_id, file_url').in('entry_id', entryIds);
      }

      const duration = performance.now() - startTime;
      console.log(`[Performance] Attachments load timing: fetched from db in ${duration.toFixed(2)}ms for ${entryIds.length} entries`);
      
      return {
        attachments: attachmentsRes.data || [],
        aiAttachments: aiAttachmentsRes.data || []
      };
    } finally {
      inFlightAttachmentQueries.delete(batchKey);
    }
  })();
  
  inFlightAttachmentQueries.set(batchKey, queryPromise);
  return queryPromise;
}

// Global flag to avoid repeated full prefetch runs per app session
let hasPrefetchedUserAttachments = false;
async function prefetchAllUserAttachments(userId: string) {
  if (hasPrefetchedUserAttachments || !userId || !supabase) return;
  hasPrefetchedUserAttachments = true;
  try {
    const startTime = performance.now();
    let [manualRes, aiRes]: [any, any] = await Promise.all([
      supabase.from('attachments').select('id, entry_id, file_url, created_at').eq('user_id', userId).order('created_at', { ascending: true }),
      supabase.from('ai_attachments').select('id, entry_id, file_url, created_at').eq('user_id', userId).order('created_at', { ascending: true })
    ]);

    if (manualRes.error && manualRes.error.code === '42703') {
      manualRes = await supabase.from('attachments').select('id, entry_id, file_url').eq('user_id', userId);
    }
    if (aiRes.error && aiRes.error.code === '42703') {
      aiRes = await supabase.from('ai_attachments').select('id, entry_id, file_url').eq('user_id', userId);
    }

    const duration = performance.now() - startTime;
    console.log(`[Performance] Global user attachments prefetch completed in ${duration.toFixed(2)}ms`);

    const manualRowsMap = new Map<string, any[]>();
    (manualRes.data || []).forEach((a: any) => {
      const list = manualRowsMap.get(a.entry_id) || [];
      list.push(a);
      manualRowsMap.set(a.entry_id, list);
    });

    const aiRowsMap = new Map<string, any[]>();
    (aiRes.data || []).forEach((a: any) => {
      const list = aiRowsMap.get(a.entry_id) || [];
      list.push(a);
      aiRowsMap.set(a.entry_id, list);
    });

    let cacheChanged = false;
    const allEntryIds = new Set([...manualRowsMap.keys(), ...aiRowsMap.keys()]);
    allEntryIds.forEach(id => {
      if (activeOrderSyncEntryIds.has(id)) return;
      const { images: combined, isAi } = combineAndSortAttachmentRows(
        id,
        manualRowsMap.get(id) || [],
        aiRowsMap.get(id) || []
      );
      const cached = attachmentCache.get(id);
      if (!cached || JSON.stringify(cached.images) !== JSON.stringify(combined) || cached.isAi !== isAi) {
        attachmentCache.set(id, { images: combined, isAi });
        cacheChanged = true;
      }
    });

    if (cacheChanged) {
      persistAttachmentCacheToStorage();
    }
  } catch (err) {
    console.warn('[Performance] Background prefetchAllUserAttachments error:', err);
  }
}

// Helper to normalize strings for comparison (lower-case, trim, remove double-spaces)
const normalizeString = (str: any): string => {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
};

// Helper to normalize date to YYYY-MM-DD (canonical IST calendar day)
const normalizeDate = (dateVal: any): string => {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    return getISTDateKey(d);
  } catch (err) {
    return '';
  }
};

// Generator for deterministic entry signature
const getEntrySignature = (t: any): string => {
  const amt = (parseFloat(t.amount) || 0).toFixed(2);
  const type = normalizeString(t.type || 'out');
  const rawDesc = String(t.description || '').replace(/\s*\([^)]+\)$/, '');
  const desc = normalizeString(rawDesc);
  const cat = normalizeString(t.category || 'Food');
  const mode = normalizeString(t.mode || 'Cash');
  const dateStr = normalizeDate(t.date);
  const membersCount = t.members_count !== undefined 
    ? t.members_count 
    : (t.member_count !== undefined 
        ? t.member_count 
        : (t.membersCount !== undefined ? t.membersCount : 0));
  return `${amt}_${type}_${desc}_${cat}_${mode}_${dateStr}_${membersCount}`;
};

// Helper to generate deterministic entry signatures
const generateEntriesSignature = (entryIds: string[]): string => {
  const sortedIds = [...entryIds].sort();
  return sortedIds.join('-');
};

// Caching of optimized variants using unified Promises to prevent redundant fetches
const optimizedImageCache = new Map<string, Promise<HTMLImageElement | string>>();

const getOptimizedImage = async (
  imgUrl: string, 
  isCompressedMode: boolean, 
  isStrongCompression: boolean = false
): Promise<HTMLImageElement | string> => {
  // 1. Skip canvas compression if already a lightweight Cloudinary optimized URL
  // "3. ZERO CANVAS RECOMPRESSION FOR ALREADY-OPTIMIZED IMAGES: Skip expensive loop"
  if (imgUrl.includes('cloudinary.com')) {
    return new Promise<HTMLImageElement | string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(imgUrl);
      img.src = imgUrl;
    });
  }

  // Small local / base64 images under 150KB - skip compression
  if (imgUrl.startsWith('data:image/') && imgUrl.length < 150 * 1024 * 1.33) {
    return new Promise<HTMLImageElement | string>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(imgUrl);
      img.src = imgUrl;
    });
  }

  if (!isCompressedMode) {
    return new Promise<HTMLImageElement | string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(imgUrl);
      img.src = imgUrl;
    });
  }

  return new Promise<HTMLImageElement | string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        
        if (width <= 0 || height <= 0) {
          resolve(imgUrl);
          return;
        }

        // Resolution Downscaling
        const maxDim = isStrongCompression ? 800 : 900;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(imgUrl);
          return;
        }

        // Convert PNG to JPEG & strip EXIF/orientation metadata
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Quality optimization
        const quality = isStrongCompression ? 0.35 : 0.40;

        // 8. REMOVE ALL BASE64 EXPORT PATHS - strictly construct Object URLs
        canvas.toBlob((blob) => {
          if (blob) {
            const blobUrl = URL.createObjectURL(blob);
            const optImg = new Image();
            optImg.onload = () => resolve(optImg);
            optImg.onerror = () => resolve(blobUrl);
            optImg.src = blobUrl;
          } else {
            resolve(imgUrl);
          }
        }, 'image/jpeg', quality);

      } catch (err) {
        console.warn('[PDFCompress] Canvas processing failed, falling back:', err);
        resolve(imgUrl);
      }
    };
    img.onerror = () => {
      resolve(imgUrl);
    };
    img.src = imgUrl;
  });
};

const getCachedOptimizedImage = (
  imgUrl: string, 
  isCompressedMode: boolean, 
  isStrongCompression: boolean,
  onProgress: () => void
): Promise<HTMLImageElement | string> => {
  if (optimizedImageCache.has(imgUrl)) {
    onProgress();
    return optimizedImageCache.get(imgUrl)!;
  }
  
  const promise = (async () => {
    try {
      // 1. Pre-generate lightweight Cloudinary URL representing our aggressive transform choice
      const isHuge = isStrongCompression;
      const preOptimizedUrl = getExportOptimizedCloudinaryUrl(imgUrl, isCompressedMode, isHuge);
      
      const optimized = await getOptimizedImage(preOptimizedUrl, isCompressedMode, isStrongCompression);
      return optimized;
    } catch (err) {
      console.warn('[PDF] Cache loading error fallback:', err);
      return imgUrl;
    }
  })();
  
  optimizedImageCache.set(imgUrl, promise);
  onProgress();
  return promise;
};

const CATEGORIES = ['Food', 'Travel', 'Advance', 'Shopping', 'Custom'];
const MODES = ['Card', 'UPI', 'Cash', 'Custom'];
const DURATIONS = ['All', 'Today', 'Yesterday', 'Last Week', 'Custom'];

export function getBookSlug(name: string, id: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || id;
}

export default function Dashboard({ session, theme, setTheme }: { session: any, theme: 'light' | 'dark', setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>> }) {
  // Routing Hooks
  const { bookSlug, tabName } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const currentTabName = tabName || 'entries';

  // Global State
  const [userName, setUserName] = useState<string>(() => {
    if (session?.user) {
      const meta = session.user.user_metadata || {};
      const metaName = meta.full_name || meta.name || meta.user_name || meta.username || meta.preferred_username || meta.display_name;
      if (metaName && String(metaName).trim()) return String(metaName).trim();
      if (session.user.email) return session.user.email.split('@')[0];
    }
    return '';
  });
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [helpQuery, setHelpQuery] = useState('');
  const [helpResponse, setHelpResponse] = useState('');
  const [isHelpLoading, setIsHelpLoading] = useState(false);
  const [books, setBooks] = useState<Cashbook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasInitialDataSynced, setHasInitialDataSynced] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isTourMandatory, setIsTourMandatory] = useState(false);
  const [activeTourScope, setActiveTourScope] = useState<TourScope>('home');
  const [tourBannerScope, setTourBannerScope] = useState<TourScope | null>(null);
  const [tourStepId, setTourStepId] = useState<string | null>(null);
  const [tourFeedback, setTourFeedback] = useState<string | null>(null);
  const [tourCreatedBookId, setTourCreatedBookId] = useState<string | null>(null);
  const tourUserId = session?.user?.id;
  const homeTourEvaluatedRef = useRef(false);
  const cashbookTourEvaluatedRef = useRef(false);
  const pendingCashbookTourRef = useRef(false);
  const tourAutoLaunchTimerRef = useRef<number | null>(null);
  const prevTourInteractiveRef = useRef<{
    showForm: 'in' | 'out' | null;
    showAiWarning: boolean;
    showImportDropdown: boolean;
    showImportModal: boolean;
    showExcelImportModal: boolean;
    showBookMenu: boolean;
  }>({
    showForm: null,
    showAiWarning: false,
    showImportDropdown: false,
    showImportModal: false,
    showExcelImportModal: false,
    showBookMenu: false,
  });
  const [activeBookId, setActiveBookIdState] = useState<string | null>(null);
  const [isEntriesLoading, setIsEntriesLoading] = useState(false);
  const [bookCreateError, setBookCreateError] = useState<string | null>(null);
  const [bookEditError, setBookEditError] = useState<string | null>(null);
  const isCreatingBookSubmitRef = useRef(false);

  const setActiveBookId = (id: string | null) => {
    setActiveBookIdState(id);
    if (id) {
      const cached = entriesCache.get(id);
      if (!cached || cached.length === 0) {
        setIsEntriesLoading(true);
      } else {
        setIsEntriesLoading(false);
      }
    } else {
      setIsEntriesLoading(false);
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [searchQueryInput, setSearchQueryInput] = useState('');

  // Routing synchronization wrapper
  const handleSelectBook = (id: string | null) => {
    setActiveBookId(id);
    if (id === null) {
      navigate('/cashbooks');
    } else {
      const book = books.find(b => b.id === id);
      if (book) {
        const slug = getBookSlug(book.name, book.id);
        navigate(`/cashbooks/${slug}/entries`);
      } else {
        navigate('/cashbooks');
      }
    }
  };

  // Synchronize route with activeBookId & tabName
  useEffect(() => {
    if (isLoading) return;

    if (bookSlug && books.length > 0) {
      const foundBook = books.find(b => getBookSlug(b.name, b.id) === bookSlug);
      if (foundBook) {
        if (activeBookId !== foundBook.id) {
          setActiveBookId(foundBook.id);
        }
      } else {
        // Redirect if slug is invalid
        navigate('/cashbooks', { replace: true });
      }
    } else if (!bookSlug) {
      if (activeBookId !== null) {
        setActiveBookId(null);
      }
      // Redirect home root / to /cashbooks if authenticated
      if (location.pathname === '/') {
        navigate('/cashbooks', { replace: true });
      }
    }
  }, [bookSlug, books, activeBookId, isLoading, location.pathname]);

  // Performance timers
  const lastBookOpenStart = useRef<number | null>(null);
  const initialRenderStart = useRef<number>(performance.now());

  // Debounce logic for general book search
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(searchQueryInput);
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQueryInput]);

  useEffect(() => {
    if (searchQuery === '') {
      setSearchQueryInput('');
    }
  }, [searchQuery]);

  // Initial Render Performance Log
  useEffect(() => {
    const duration = performance.now() - initialRenderStart.current;
    console.log(`[Performance] Initial render completed in ${duration.toFixed(2)}ms`);
  }, []);

  // Set book opening start on selection change
  useEffect(() => {
    if (activeBookId) {
      lastBookOpenStart.current = performance.now();
      console.log(`[Performance] Opening cashbook ID: ${activeBookId}...`);
    } else {
      lastBookOpenStart.current = null;
    }
  }, [activeBookId]);

  // Register backgroundExportManager onReviewAiScan handler
  useEffect(() => {
    backgroundExportManager.onReviewAiScan = (results: any[]) => {
      if (results && results.length > 0) {
        // Map the results to handwrittenQueue structure
        const mappedQueue = results.map(item => ({
          file: item.file,
          result: item.result,
          previewUrl: item.result.cloudinaryUrl || (item.file && item.file.type.startsWith('image/') ? URL.createObjectURL(item.file) : '')
        }));
        
        setHandwrittenQueue(mappedQueue);
        setCurrentQueueIndex(0);
        
        const firstItem = mappedQueue[0];
        setAiAmount(String(firstItem.result.amount));
        setAiMerchant(firstItem.result.merchant || 'Unknown Vendor');
        setAiBillType(firstItem.result.billType || 'Food');
        setAiCategory(firstItem.result.category || 'Food');
        setAiDate(firstItem.result.date || '27-05-2026');
        setAiTime(firstItem.result.time || '12:00 PM');
        setAiMealType(firstItem.result.mealType || '');
        setAiDescription(firstItem.result.description || 'Food Expense');
        setAiOcrConfidence(firstItem.result.ocr_confidence ?? 100);
        setAiOcrDuration(firstItem.result.ocr_duration_ms ?? 0);
        setAiAnalytics(firstItem.result.analytics || null);
        setAiCloudinaryUrl(firstItem.result.cloudinaryUrl || '');
        setAiFile(firstItem.file);
        setAiFilePreviewUrl(firstItem.previewUrl);
        
        setAiWorkflowStep('confirmation');
        setAiConstructionModal('upload');
      }
    };
    
    return () => {
      backgroundExportManager.onReviewAiScan = undefined;
    };
  }, []);


  // Transaction Form State and Refs
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const descriptionInputRef = useRef<HTMLInputElement>(null);
  const formKeySeq = useRef<{ key: string; time: number } | null>(null);
  const [formErrors, setFormErrors] = useState<{ amount?: string; description?: string }>({});

  // Import Dropdown & Excel Import State
  const [showImportDropdown, setShowImportDropdown] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const excelFileInputRef = useRef<HTMLInputElement>(null);
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [excelPreviewRows, setExcelPreviewRows] = useState<any[]>([]);
  const [excelDetectedColumns, setExcelDetectedColumns] = useState<string[]>([]);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [excelSuccessCount, setExcelSuccessCount] = useState<number | null>(null);
  const [syncingTxIds, setSyncingTxIds] = useState<string[]>([]);
  
  // UI State
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showDownloadCenter, setShowDownloadCenter] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isCreatingBook, setIsCreatingBook] = useState(false);

  // Phone linking states
  const [phoneNumberToLink, setPhoneNumberToLink] = useState('');
  const [linkingOtp, setLinkingOtp] = useState('');
  const [linkingOtpSent, setLinkingOtpSent] = useState(false);
  const [linkingMode, setLinkingMode] = useState<'view' | 'link' | 'change'>('view');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [userPhone, setUserPhone] = useState<string | null>(null);
  const [userPhoneVerified, setUserPhoneVerified] = useState(false);
  const [userPhoneLinkedAt, setUserPhoneLinkedAt] = useState<string | null>(null);
  const [showPhoneSecurityModal, setShowPhoneSecurityModal] = useState(false);
  const [showPhoneLinkingComingSoon, setShowPhoneLinkingComingSoon] = useState(false);
  const [linkingSelectedCountry, setLinkingSelectedCountry] = useState<Country>(COUNTRIES[0]);
  const [profileSandboxMode, setProfileSandboxMode] = useState(false);
  const [isEditingBook, setIsEditingBook] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingMessage, setSubmittingMessage] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [showBulkTransactionDeleteConfirm, setShowBulkTransactionDeleteConfirm] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState<string | null>(null);
  const [newBookName, setNewBookName] = useState('');
  const [editBookName, setEditBookName] = useState('');
  const [showForm, setShowForm] = useState<'in' | 'out' | null>(null);
  
  // Premium Transaction Processing State
  const [txProgressModal, setTxProgressModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    progress: number;
    currentStepMessage: string;
    steps: ProcessingStep[];
    status: 'processing' | 'success' | 'error';
    errorMessage?: string | null;
    retryAction?: () => void;
  }>({
    isOpen: false,
    mode: 'create',
    progress: 0,
    currentStepMessage: '',
    steps: [],
    status: 'processing',
    errorMessage: null
  });
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingMessage, setUploadingMessage] = useState('Detecting bill...');
  const [showAiWarning, setShowAiWarning] = useState(false);
  const [aiWarningChecked, setAiWarningChecked] = useState(false);
  const [aiConstructionModal, setAiConstructionModal] = useState<'upload' | 'ask' | null>(null);
  const [showDropZone, setShowDropZone] = useState(false);
  const [aiMode, setAiMode] = useState<'split' | 'merge'>('split');
  const [error, setError] = useState<string | null>(null);
  const cancelScanRef = useRef<boolean>(false);
  const [backgroundScanResult, setBackgroundScanResult] = useState<string | null>(null);

  // Intelligent TrackBook AI Upload states
  const [aiWorkflowStep, setAiWorkflowStep] = useState<'group' | 'upload' | 'scanning' | 'confirmation' | 'completion'>('group');
  const [activeAiTaskId, setActiveAiTaskId] = useState<string | null>(null);
  const lastProcessedRef = useRef<number>(0);
  const [aiGroupSize, setAiGroupSize] = useState<number>(1);
  const [showGroupSizeModal, setShowGroupSizeModal] = useState(false);
  const [aiScanStatus, setAiScanStatus] = useState<string>('Analyzing bill...');
  const [aiCurrentStepId, setAiCurrentStepId] = useState<string>('receipt_uploaded');
  const [aiCompletedSteps, setAiCompletedSteps] = useState<string[]>([]);
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [aiTimeRemaining, setAiTimeRemaining] = useState<string>('Updating...');
  const [aiNetworkState, setAiNetworkState] = useState<'good' | 'slow' | 'offline'>('good');
  const [aiFile, setAiFile] = useState<File | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [aiFilePreviewUrl, setAiFilePreviewUrl] = useState<string>('');
  const [isHandwritten, setIsHandwritten] = useState<boolean>(false);
  const [handwrittenTime, setHandwrittenTime] = useState<string>('12:00 PM');
  const [handwrittenIsFood, setHandwrittenIsFood] = useState<boolean>(true);

  // Handwritten verification queue
  const [handwrittenQueue, setHandwrittenQueue] = useState<Array<{ file: File; result: any; previewUrl: string }>>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState<number>(0);
  const [showFullScreenPreview, setShowFullScreenPreview] = useState<boolean>(false);

  // AI Extracted variables for Preview Screen
  const [aiAmount, setAiAmount] = useState<string>('');
  const [aiMerchant, setAiMerchant] = useState<string>('');
  const [aiBillType, setAiBillType] = useState<string>('Food');
  const [aiCategory, setAiCategory] = useState<string>('Food');
  const [aiDate, setAiDate] = useState<string>('');
  const [aiTime, setAiTime] = useState<string>('');
  const [aiMealType, setAiMealType] = useState<string>('');
  const [aiDescription, setAiDescription] = useState<string>('');
  const [aiOcrConfidence, setAiOcrConfidence] = useState<number>(100);
  const [aiOcrDuration, setAiOcrDuration] = useState<number>(0);
  const [aiCloudinaryUrl, setAiCloudinaryUrl] = useState<string>('');

  const [aiAnalytics, setAiAnalytics] = useState<{
    upload_duration_ms?: number;
    ocr_duration_ms?: number;
    ai_duration_ms?: number;
    total_duration_ms?: number;
  } | null>(null);

  const [uploadedCount, setUploadedCount] = useState<number>(() => {
    try {
      const todayKey = `uploaded_count_${new Date().toISOString().split('T')[0]}`;
      return parseInt(localStorage.getItem(todayKey) || '0', 10);
    } catch {
      return 0;
    }
  });

  const [processedCount, setProcessedCount] = useState<number>(() => {
    try {
      const todayKey = `processed_count_${new Date().toISOString().split('T')[0]}`;
      return parseInt(localStorage.getItem(todayKey) || '0', 10);
    } catch {
      return 0;
    }
  });

  const incrementUploadedCount = () => {
    setUploadedCount(prev => {
      const newVal = prev + 1;
      try {
        const todayKey = `uploaded_count_${new Date().toISOString().split('T')[0]}`;
        localStorage.setItem(todayKey, String(newVal));
      } catch (e) {}
      return newVal;
    });
  };

  const incrementProcessedCount = (by: number = 1) => {
    setProcessedCount(prev => {
      const newVal = prev + by;
      try {
        const todayKey = `processed_count_${new Date().toISOString().split('T')[0]}`;
        localStorage.setItem(todayKey, String(newVal));
      } catch (e) {}
      return newVal;
    });
  };

  // Listen to background progress of active AI task
  useEffect(() => {
    if (!activeAiTaskId) return;
    
    lastProcessedRef.current = 0;
    
    const unsubscribe = backgroundExportManager.subscribe(() => {
      const task = backgroundExportManager.getTaskList().find(t => t.id === activeAiTaskId);
      if (task) {
        setAiProgress(task.progress);
        setAiScanStatus(task.message || 'Scanning bill...');
        setAiTimeRemaining(task.aiTimeRemaining || 'Updating...');
        setAiNetworkState(task.networkState || 'good');
        setAiCurrentStepId(task.aiCurrentStepId || 'receipt_uploaded');
        setAiCompletedSteps(task.aiCompletedSteps || []);
        
        if (task.aiProcessedCount !== undefined) {
          const diff = task.aiProcessedCount - lastProcessedRef.current;
          if (diff > 0) {
            incrementProcessedCount(diff);
            lastProcessedRef.current = task.aiProcessedCount;
          }
        }
        
        if (task.status === 'completed') {
          backgroundExportManager.getAiScanResults(activeAiTaskId).then(results => {
            if (results && results.length > 0) {
              if (backgroundExportManager.onReviewAiScan) {
                backgroundExportManager.onReviewAiScan(results);
              }
            } else {
              setAiConstructionModal(null);
            }
            setActiveAiTaskId(null);
          });
        } else if (task.status === 'failed') {
          setAiScanStatus('Scanning failed: ' + (task.error || 'Please try again.'));
          setActiveAiTaskId(null);
          setTimeout(() => {
            setAiConstructionModal(null);
          }, 3500);
        }
      }
    });
    
    return () => {
      unsubscribe();
    };
  }, [activeAiTaskId]);

  // Share Entries states
  const [showShareModal, setShowShareModal] = useState(false);
  const [generatedCode, setGeneratedCode] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [shareError, setShareError] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareExpiryTime, setShareExpiryTime] = useState<number | null>(null);
  const [countdownText, setCountdownText] = useState('');

  // Import Shared Entries states
  const [showImportModal, setShowImportModal] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState(false);
  const [importSummary, setImportSummary] = useState('');
  const [transactionSearchQuery, setTransactionSearchQuery] = useState('');
  const [transactionSearchQueryInput, setTransactionSearchQueryInput] = useState('');

  // Highlights and Undo manager states
  const [justEditedTransactionId, setJustEditedTransactionId] = useState<string | null>(null);
  const [entrySuccessToast, setEntrySuccessToast] = useState<{ message: string; type: 'in' | 'out'; amount?: number } | null>(null);
  const [justEditedBookId, setJustEditedBookId] = useState<string | null>(null);
  const [undoAction, setUndoAction] = useState<{
    type: 'book' | 'transaction' | 'bulk_books' | 'bulk_transactions';
    data: any;
    originalIndex?: number;
    originalIndexes?: number[];
    parentBookId?: string;
  } | null>(null);
  const [showUndoToast, setShowUndoToast] = useState(false);
  const [undoTimeLeft, setUndoTimeLeft] = useState(6);

  // Keep track of pending deleted book IDs so background fetches don't resurrect them during undo window
  const pendingDeletedBookIdsRef = useRef<Set<string>>(new Set());

  // Keep a ref of undoAction to commit on unmount or before starting new delete
  const pendingActionRef = useRef<any>(null);
  useEffect(() => {
    pendingActionRef.current = undoAction;
  }, [undoAction]);

  const commitPendingDeletion = async (action: {
    type: 'book' | 'transaction' | 'bulk_books' | 'bulk_transactions';
    data: any;
    originalIndex?: number;
    originalIndexes?: number[];
    parentBookId?: string;
  }) => {
    if (!supabase || !session) return;
    try {
      if (action.type === 'book') {
        const bookId = action.data.book?.id || action.data.id;
        const bookObj = action.data.book || action.data;
        console.log('[DelayedDelete] Committing book deletion to database:', bookId);
        const { error } = await supabase
          .from('cashbooks')
          .delete()
          .eq('id', bookId);

        if (error) {
          console.error('[DelayedDelete] Failure committing cashbook deletion:', error);
          // Backend delete failed: restore immediately and show clear error
          pendingDeletedBookIdsRef.current.delete(bookId);
          setBooks(prevBooks => {
            if (prevBooks.some(b => b.id === bookId)) return prevBooks;
            const next = [...prevBooks];
            const insertIdx = action.originalIndex !== undefined ? Math.min(action.originalIndex, next.length) : next.length;
            next.splice(insertIdx, 0, bookObj);
            return next;
          });
          if (cachedCashbooks && !cachedCashbooks.some((b: any) => b.id === bookId)) {
            const insertIdx = action.originalIndex !== undefined ? Math.min(action.originalIndex, cachedCashbooks.length) : cachedCashbooks.length;
            cachedCashbooks.splice(insertIdx, 0, bookObj);
          }
          if (action.data.cachedEntries) {
            entriesCache.set(bookId, action.data.cachedEntries);
          }
          setError(`Failed to delete cashbook "${bookObj.name || ''}": ${error.message || 'Database error'}. The cashbook has been restored.`);
        } else {
          // Backend delete succeeded: finalize deletion and cleanup
          console.log('[DelayedDelete] Successfully finalized deletion for book:', bookId);
          pendingDeletedBookIdsRef.current.delete(bookId);
          entriesCache.delete(bookId);
          lastFetchTimeCache.delete(bookId);
        }
      } else if (action.type === 'bulk_books') {
        const ids = action.data.map((item: any) => item.book.id);
        console.log('[DelayedDelete] Committing bulk book deletion to database:', ids);
        const { error } = await supabase
          .from('cashbooks')
          .delete()
          .in('id', ids);

        if (error) {
          console.error('[DelayedDelete] Failure committing bulk deletion:', error);
          ids.forEach((id: string) => pendingDeletedBookIdsRef.current.delete(id));
          setBooks(prevBooks => {
            const next = [...prevBooks];
            const sortedPairs = action.data.map((item: any, i: number) => ({
              item,
              index: action.originalIndexes?.[i] ?? next.length
            })).sort((a: any, b: any) => a.index - b.index);

            sortedPairs.forEach((pair: any) => {
              if (!next.some(b => b.id === pair.item.book.id)) {
                next.splice(pair.index, 0, pair.item.book);
              }
              if (pair.item.cachedEntries) {
                entriesCache.set(pair.item.book.id, pair.item.cachedEntries);
              }
            });
            return next;
          });
          setError(`Failed to delete cashbooks: ${error.message || 'Database error'}. The cashbooks have been restored.`);
        } else {
          ids.forEach((id: string) => {
            pendingDeletedBookIdsRef.current.delete(id);
            entriesCache.delete(id);
            lastFetchTimeCache.delete(id);
          });
        }
      } else if (action.type === 'transaction') {
        console.log('[DelayedDelete] Committing transaction deletion to database:', action.data.id);
        const [entryRes] = await Promise.all([
          supabase.from('entries').delete().eq('id', action.data.id),
          supabase.from('attachments').delete().eq('entry_id', action.data.id),
          supabase.from('ai_attachments').delete().eq('entry_id', action.data.id)
        ]);
        attachmentCache.delete(action.data.id);
        persistAttachmentCacheToStorage();
        notifyCrossViewSync(action.parentBookId);
        if (entryRes.error) {
          console.error('[DelayedDelete] Failure committing transaction deletion:', entryRes.error);
          setBooks(prevBooks => prevBooks.map(b => {
            if (b.id === action.parentBookId) {
              const nextTx = [...b.transactions];
              const insertIdx = action.originalIndex !== undefined ? action.originalIndex : 0;
              nextTx.splice(insertIdx, 0, action.data);
              return { ...b, transactions: nextTx };
            }
            return b;
          }));
          setError(`Failed to delete transaction: ${entryRes.error.message || 'Database error'}. Transaction restored.`);
        }
      } else if (action.type === 'bulk_transactions') {
        const ids = action.data.map((t: any) => t.id);
        console.log('[DelayedDelete] Committing bulk transaction deletion to database:', ids);
        const [bulkRes] = await Promise.all([
          supabase.from('entries').delete().in('id', ids),
          supabase.from('attachments').delete().in('entry_id', ids),
          supabase.from('ai_attachments').delete().in('entry_id', ids)
        ]);
        ids.forEach((id: string) => attachmentCache.delete(id));
        persistAttachmentCacheToStorage();
        notifyCrossViewSync();
        if (bulkRes.error) {
          console.error('[DelayedDelete] Failure committing bulk transaction deletion:', bulkRes.error);
          setError(`Failed to delete transactions: ${bulkRes.error.message || 'Database error'}. Transactions restored.`);
        }
      }
    } catch (err: any) {
      console.error('[DelayedDelete] Unexpected failure committing database deletion:', err);
    }
  };

  const handleStartUndoableDelete = (newAction: {
    type: 'book' | 'transaction' | 'bulk_books' | 'bulk_transactions';
    data: any;
    originalIndex?: number;
    originalIndexes?: number[];
    parentBookId?: string;
  }) => {
    // If there is an existing pending deletion, commit it now in background
    if (pendingActionRef.current) {
      const prev = pendingActionRef.current;
      pendingActionRef.current = null;
      commitPendingDeletion(prev);
    }
    setUndoAction(newAction);
    setUndoTimeLeft(6);
    setShowUndoToast(true);
  };

  // Commit on unmount
  useEffect(() => {
    return () => {
      if (pendingActionRef.current) {
        commitPendingDeletion(pendingActionRef.current);
      }
    };
  }, []);

  // Lock body scroll when transaction form is visible (prevents underlying scroll)
  useEffect(() => {
    if (showForm) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showForm]);

  // Undo Timer Countdown logic
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (showUndoToast && undoTimeLeft > 0) {
      timer = setTimeout(() => {
        setUndoTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (showUndoToast && undoTimeLeft === 0) {
      if (undoAction) {
        commitPendingDeletion(undoAction);
      }
      setShowUndoToast(false);
      setUndoAction(null);
      pendingActionRef.current = null;
    }
    return () => clearTimeout(timer);
  }, [showUndoToast, undoTimeLeft, undoAction]);

  // Debounce logic for active book transaction search
  useEffect(() => {
    const handler = setTimeout(() => {
      setTransactionSearchQuery(transactionSearchQueryInput);
    }, 250);
    return () => clearTimeout(handler);
  }, [transactionSearchQueryInput]);

  useEffect(() => {
    if (transactionSearchQuery === '') {
      setTransactionSearchQueryInput('');
    }
  }, [transactionSearchQuery]);

  // Periodic db cleanup of expired share entries and countdown state timer
  useEffect(() => {
    if (!supabase || !session) return;
    
    const runCleanup = async () => {
      try {
        const { error } = await supabase
          .from('shared_entries')
          .delete()
          .lt('expires_at', new Date().toISOString());
        if (error) {
          console.warn('[Cleanup] Failed to clean up expired share codes:', error);
        } else {
          console.log('[Cleanup] Expired share codes cleaned up successfully.');
        }
      } catch (err) {
        console.error('[Cleanup] Error in cleanupExpiredShareCodes:', err);
      }
    };

    runCleanup();
    const intervalId = setInterval(runCleanup, 60000); // Check and delete expired codes every minute
    return () => clearInterval(intervalId);
  }, [session]);

  const [restoredMessage, setRestoredMessage] = useState('');

  // Active share session restoration and sync
  useEffect(() => {
    if (!activeBookId) {
      setGeneratedCode('');
      setShareExpiryTime(null);
      setCountdownText('');
      return;
    }
    
    const savedSessionStr = localStorage.getItem(`trackbook_share_session_${activeBookId}`);
    if (savedSessionStr) {
      try {
        const savedSession = JSON.parse(savedSessionStr);
        if (savedSession && savedSession.code && savedSession.expiry) {
          const expiryNum = parseInt(savedSession.expiry, 10);
          if (expiryNum > Date.now()) {
            setGeneratedCode(savedSession.code);
            setShareExpiryTime(expiryNum);
            setRestoredMessage("Active share session restored");
            const timer = setTimeout(() => setRestoredMessage(''), 4000);
            return () => clearTimeout(timer);
          } else {
            localStorage.removeItem(`trackbook_share_session_${activeBookId}`);
          }
        }
      } catch (e) {
        console.error('Error parsing saved share session', e);
      }
    }
    
    setGeneratedCode('');
    setShareExpiryTime(null);
    setCountdownText('');
  }, [activeBookId]);

  // Clean up import states when showImportModal toggles
  useEffect(() => {
    if (!showImportModal) {
      setImportCode('');
      setImportError('');
      setImportSummary('');
      setImportSuccess(false);
    }
  }, [showImportModal]);

  useEffect(() => {
    if (!shareExpiryTime) {
      setCountdownText('');
      return;
    }
    
    const updateCountdown = () => {
      const remaining = shareExpiryTime - Date.now();
      if (remaining <= 0) {
        setCountdownText('Share code expired');
        if (activeBookId) {
          localStorage.removeItem(`trackbook_share_session_${activeBookId}`);
        }
      } else {
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        setCountdownText(`Code expires in ${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`);
      }
    };
    
    updateCountdown();
    const intervalId = setInterval(updateCountdown, 1000);
    return () => clearInterval(intervalId);
  }, [shareExpiryTime, activeBookId]);

  const [showImageWarningModal, setShowImageWarningModal] = useState(false);
  const [imageLayoutConfirmed, setImageLayoutConfirmed] = useState(false);
  const [showSharePreferenceModal, setShowSharePreferenceModal] = useState(false);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const [isExcelDragging, setIsExcelDragging] = useState(false);
  const [showFlyingAttachmentAnim, setShowFlyingAttachmentAnim] = useState(false);
  const dragCounterRef = useRef(0);
  const parseExcelFileRef = useRef<((file: File) => void) | null>(null);

  const isSpreadsheetFile = (file: File): boolean => {
    const name = (file?.name || '').toLowerCase();
    const type = (file?.type || '').toLowerCase();
    return (
      /\.(xlsx|xls|csv)$/i.test(name) ||
      type === 'text/csv' ||
      type === 'application/vnd.ms-excel' ||
      type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  };

  // Global Drag & Drop listener (ChatGPT style — respects Import by Excel modal!)
  useEffect(() => {
    const handleDragEnter = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current += 1;
      if (e.dataTransfer && e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        if (showExcelImportModal) {
          setIsExcelDragging(true);
          setIsGlobalDragging(false);
        } else {
          setIsGlobalDragging(true);
        }
      }
    };
    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current -= 1;
      if (dragCounterRef.current <= 0) {
        setIsGlobalDragging(false);
        setIsExcelDragging(false);
        dragCounterRef.current = 0;
      }
    };
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsGlobalDragging(false);
      setIsExcelDragging(false);

      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;
      const filesArray = Array.from(files);
      const spreadsheetFile = filesArray.find(isSpreadsheetFile);

      // If Import by Excel modal is open, ALWAYS route drop to Excel importer (never open Add Cash In!)
      if (showExcelImportModal) {
        if (spreadsheetFile) {
          parseExcelFileRef.current?.(spreadsheetFile);
        } else {
          setExcelError('Please drop a valid Excel or CSV file (.xlsx, .xls, or .csv).');
        }
        return;
      }

      // If user drops ONLY spreadsheet file(s) inside an active cashbook, open Import by Excel automatically
      const hasBillMedia = filesArray.some(
        f => (f.type && (f.type.startsWith('image/') || f.type === 'application/pdf')) || /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|pdf)$/i.test(f.name || '')
      );
      if (spreadsheetFile && !hasBillMedia && activeBookId && !showForm) {
        setShowExcelImportModal(true);
        setExcelError(null);
        setExcelSuccessCount(null);
        parseExcelFileRef.current?.(spreadsheetFile);
        return;
      }

      handleBillFiles(files);
      setShowFlyingAttachmentAnim(true);
      setTimeout(() => setShowFlyingAttachmentAnim(false), 1200);
      if (!showForm) {
        setShowForm('in');
        setTransactionDate(safeToDateTimeLocal(new Date()));
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, [showForm, showExcelImportModal, activeBookId]);

  const [transactionTypeFilter, setTransactionTypeFilter] = useState<'all' | 'in' | 'out'>('all');
  const [transactionDurationFilter, setTransactionDurationFilter] = useState('All');
  const getTodayDateString = () => {
    return getISTDateKey(new Date());
  };
  const [customFilterDate, setCustomFilterDate] = useState<string>(getTodayDateString());
  const [transactionCategoryFilter, setTransactionCategoryFilter] = useState('All');
  const [sortColumn, setSortColumn] = useState<'date' | 'category' | 'amount'>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [showReportsMenu, setShowReportsMenu] = useState(false);
  const [pdfQualityModalState, setPdfQualityModalState] = useState<{
    isOpen: boolean;
    cashbookId: string;
    cashbookName: string;
    transactions: any[];
  } | null>(null);
  const [showBookMenu, setShowBookMenu] = useState(false);
  const bookMenuRef = useRef<HTMLDivElement>(null);
  const [selectedTransactions, setSelectedTransactions] = useState<Set<string>>(new Set());
  const [selectedBooks, setSelectedBooks] = useState<Set<string>>(new Set());
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [animatingDeleteId, setAnimatingDeleteId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(50);
  const [duplicateWarning, setDuplicateWarning] = useState<{
    isOpen: boolean;
    existingTransaction: Transaction;
    newTransactionData: {
      amount: number;
      type: 'in' | 'out';
      description: string;
      category: string;
      mode: string;
      date: Date;
    };
  } | null>(null);
  const [uploadStatuses, setUploadStatuses] = useState<Record<string, {
    status: 'uploading' | 'success' | 'failed';
    error?: string;
    progress?: number;
  }>>({});
  const imageFilesRef = useRef<Record<string, File>>({});
  const preUploadedCloudUrlsRef = useRef<Record<string, string>>({});
  const preUploadPromisesRef = useRef<Record<string, Promise<string | null>>>({});
  const preUploadProgressRef = useRef<Record<string, number>>({});
  const preUploadListenersRef = useRef<Record<string, (pct: number) => void>>({});
  const pdfExtractedFilesRef = useRef<WeakSet<File>>(new WeakSet());

  // Immediately pre-upload selected/dropped original images in the background (2-slot queue)
  // so clicking Save completes almost instantaneously even with multiple large photos.
  const startEagerPreUpload = (blobUrl: string, file: File, isPdfPage: boolean = false) => {
    if (!session || preUploadedCloudUrlsRef.current[blobUrl] || preUploadPromisesRef.current[blobUrl]) {
      return;
    }
    preUploadProgressRef.current[blobUrl] = 0;
    const promise = (async (): Promise<string | null> => {
      try {
        const folder = await getUserCloudinaryFolder(session.user);
        const isImage = Boolean(file.type && file.type.startsWith('image/'));
        let processedFile: File = file;
        if (isImage && !isPdfPage) {
          const prepared = await compressImage(file);
          processedFile = prepared === file
            ? file
            : new File([prepared], file.name || 'attachment.jpg', { type: prepared.type || file.type || 'image/jpeg' });
        }
        const cloudUrl = await uploadToCloudinary(processedFile, folder, (pct) => {
          preUploadProgressRef.current[blobUrl] = pct;
          const listener = preUploadListenersRef.current[blobUrl];
          if (listener) listener(pct);
        });
        preUploadedCloudUrlsRef.current[blobUrl] = cloudUrl;
        preUploadProgressRef.current[blobUrl] = 100;
        const listener = preUploadListenersRef.current[blobUrl];
        if (listener) listener(100);
        return cloudUrl;
      } catch (err) {
        console.warn('[PreUpload] Background pre-upload deferred to save time:', err);
        return null;
      } finally {
        delete preUploadPromisesRef.current[blobUrl];
      }
    })();
    preUploadPromisesRef.current[blobUrl] = promise;
  };
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const bookLongPressTimer = useRef<NodeJS.Timeout | null>(null);
  
  const toggleSort = (column: 'date' | 'category' | 'amount') => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    vibrate(30);
  };

  // Set isEntriesLoading to true immediately on activeBookId changes if cache is empty, to prevent false empty flashes
  useEffect(() => {
    if (activeBookId) {
      const cached = entriesCache.get(activeBookId);
      if (!cached || cached.length === 0) {
        setIsEntriesLoading(true);
      } else {
        setIsEntriesLoading(false);
      }
    }
  }, [activeBookId]);

  const handleTransactionPress = (id: string) => {
    if (selectedTransactions.size > 0) {
      toggleSelectTransaction(id);
    }
  };

  const handleTransactionLongPress = (id: string) => {
    if (selectedTransactions.size === 0) {
      toggleSelectTransaction(id);
      vibrate(50);
    }
  };

  const onTouchStart = (id: string) => {
    longPressTimer.current = setTimeout(() => {
      handleTransactionLongPress(id);
    }, 1200); // 1.2 seconds (or 1200ms) for long press on mobile/touch devices
  };

  const onTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
    }
  };

  const toggleSelectBook = (id: string) => {
    const newSelected = new Set(selectedBooks);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedBooks(newSelected);
  };

  const handleBookPress = (id: string) => {
    if (selectedBooks.size > 0) {
      toggleSelectBook(id);
    } else {
      handleSelectBook(id);
    }
  };

  const handleBookLongPress = (id: string) => {
    if (selectedBooks.size === 0) {
      toggleSelectBook(id);
      vibrate(50);
    }
  };

  const onTouchStartBook = (id: string) => {
    bookLongPressTimer.current = setTimeout(() => {
      handleBookLongPress(id);
    }, 500);
  };

  const onTouchEndBook = () => {
    if (bookLongPressTimer.current) {
      clearTimeout(bookLongPressTimer.current);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    let lastKey = '';
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const tagName = activeElement?.tagName;
      const isAmountField = activeElement === amountInputRef.current;
      const isEditableField =
        (tagName === 'INPUT' && !isAmountField) ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        Boolean((activeElement as HTMLElement)?.isContentEditable);

      // Never interrupt normal typing in Details, search, date, select, or other text inputs
      if (isEditableField && e.key !== 'Escape') {
        lastKey = '';
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      const key = e.key.toUpperCase();
      const now = Date.now();

      // If transaction form is currently open (and user is not typing in a text input), allow CO and CI shortcuts to switch form type dynamically
      if (showForm && activeBookId) {
        if (key === 'C') {
          lastKey = 'C';
          lastKeyTime = now;
          return;
        }
        if (lastKey === 'C' && (now - lastKeyTime) < 1500) {
          if (key === 'O') {
            e.preventDefault();
            setShowForm('out');
            lastKey = '';
            vibrate(20);
            setTimeout(() => {
              amountInputRef.current?.focus();
              amountInputRef.current?.select();
            }, 60);
            return;
          } else if (key === 'I') {
            e.preventDefault();
            setShowForm('in');
            lastKey = '';
            vibrate(20);
            setTimeout(() => {
              amountInputRef.current?.focus();
              amountInputRef.current?.select();
            }, 60);
            return;
          }
        }
      }

      // Handle Escape key to close forms/modals
      if (e.key === 'Escape') {
        setShowForm(null);
        setIsCreatingBook(false);
        setIsEditingName(false);
        setIsHelpOpen(false);
        setShowAiWarning(false);
        setAiConstructionModal(null);
        setShowReportsMenu(false);
        setShowBulkDeleteConfirm(false);
        setShowExitConfirm(false);
        setEditingTransaction(null);
        setPreviewImages(null);
        setShowImportModal(false);
        setShowExcelImportModal(false);
        setShowImportDropdown(false);
        lastKey = '';
        return;
      }

      // Clear last key if too much time passed (1.2 seconds)
      if (now - lastKeyTime > 1200) {
        lastKey = '';
      }

      if (lastKey === 'C') {
        if (key === 'B' && !showForm) {
          e.preventDefault();
          setIsCreatingBook(true);
          lastKey = '';
        } else if (key === 'I' && activeBookId) {
          e.preventDefault();
          setShowForm('in');
          if (!editingTransaction && !showForm) {
            setTransactionDate(safeToDateTimeLocal(new Date()));
          }
          lastKey = '';
          vibrate(20);
          setTimeout(() => {
            amountInputRef.current?.focus();
            amountInputRef.current?.select();
          }, 60);
        } else if (key === 'O' && activeBookId) {
          e.preventDefault();
          setShowForm('out');
          if (!editingTransaction && !showForm) {
            setTransactionDate(safeToDateTimeLocal(new Date()));
          }
          lastKey = '';
          vibrate(20);
          setTimeout(() => {
            amountInputRef.current?.focus();
            amountInputRef.current?.select();
          }, 60);
        }
      } else if (lastKey === 'A') {
        if (key === 'U' && activeBookId && !showForm) {
          e.preventDefault();
          setShowAiWarning(true);
          lastKey = '';
        }
      } else if (lastKey === 'I') {
        if (key === 'M' && !showForm) {
          e.preventDefault();
          setShowImportModal(true);
          setImportCode('');
          setImportError('');
          setImportSuccess(false);
          lastKey = '';
        }
      }

      lastKey = key;
      lastKeyTime = now;
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBookId, showForm, editingTransaction]);

  const toggleTheme = (e: React.MouseEvent) => {
    e.stopPropagation();
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };



  const moveImage = (index: number, direction: 'up' | 'down') => {
    const newImages = [...selectedImages];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= newImages.length) return;
    
    const temp = newImages[index];
    newImages[index] = newImages[newIndex];
    newImages[newIndex] = temp;
    setSelectedImages(newImages);
  };

  const removeImage = (index: number) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
  };
  const [previewImages, setPreviewImages] = useState<string[] | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewRotation, setPreviewRotation] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(1);

  // Preload all gallery images at full original quality immediately on open + keyboard navigation
  useEffect(() => {
    if (!previewImages || previewImages.length === 0) return;
    preloadAttachmentImages(previewImages);

    const handlePreviewKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPreviewIndex(prev => (prev - 1 + previewImages.length) % previewImages.length);
        setPreviewRotation(0);
        setPreviewZoom(1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPreviewIndex(prev => (prev + 1) % previewImages.length);
        setPreviewRotation(0);
        setPreviewZoom(1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setPreviewImages(null);
      }
    };

    window.addEventListener('keydown', handlePreviewKeyDown);
    return () => window.removeEventListener('keydown', handlePreviewKeyDown);
  }, [previewImages]);

  const [reportLoading, setReportLoading] = useState<{ type: 'excel' | 'pdf', progress: number, message?: string } | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const aiOcrFileInputRef = useRef<HTMLInputElement>(null);
  const multiFileInputRef = useRef<HTMLInputElement>(null);
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [activeUploadTarget, setActiveUploadTarget] = useState<'ai' | 'transaction' | null>(null);

  const handleAiOcrFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files).slice(0, 6);
      setSelectedFiles(files);
      startAiUploadReceiptParsing(files);
    }
    if (e.target) e.target.value = '';
  };

  const triggerUploadSelector = (target: 'ai' | 'transaction') => {
    if (window.innerWidth < 768) {
      setActiveUploadTarget(target);
      setIsMediaPickerOpen(true);
    } else {
      if (target === 'ai') {
        fileInputRef.current?.click();
      } else {
        multiFileInputRef.current?.click();
      }
    }
  };
  const dropdownRef = useRef<HTMLDivElement>(null);
  const reportsRef = useRef<HTMLDivElement>(null);

  const desktopTableRef = useRef<HTMLTableSectionElement | null>(null);
  const mobileContainerRef = useRef<HTMLDivElement | null>(null);



  // Form states for transaction
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Food');
  const [customCategory, setCustomCategory] = useState('');
  const [mode, setMode] = useState('Cash');
  const [customMode, setCustomMode] = useState('');
  const safeToISOString = (date: Date | string | number) => {
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return new Date().toISOString();
      return d.toISOString();
    } catch (e) {
      return new Date().toISOString();
    }
  };

  const parseAIDate = (dateStr: string | undefined): Date => {
    if (!dateStr) return new Date();
    
    // Handle DD-MM-YYYY explicitly in IST
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const p0 = parseInt(parts[0], 10);
      const p1 = parseInt(parts[1], 10);
      const p2 = parseInt(parts[2], 10);
      if (!isNaN(p0) && !isNaN(p1) && !isNaN(p2)) {
        const d = p0 > 1900
          ? createISTDate(p0, p1, p2)
          : createISTDate(p2, p1, p0);
        if (!isNaN(d.getTime())) return d;
      }
    }
    
    // Fallback to IST-safe parsing
    const d = parseISTDateTimeLocal(dateStr);
    return isNaN(d.getTime()) ? new Date() : d;
  };

  const safeToDateTimeLocal = (date: Date | string | number) => {
    return toISTDateTimeLocal(date);
  };

  const safeUUID = () => {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
    } catch (e) {}
    // RFC4122 v4 compliant UUID generator fallback
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  const [transactionDate, setTransactionDate] = useState(safeToDateTimeLocal(new Date()));
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [pdfForPageSelector, setPdfForPageSelector] = useState<File | null>(null);
  const [isPdfSelectorOpen, setIsPdfSelectorOpen] = useState<boolean>(false);
  const [isDraggingBill, setIsDraggingBill] = useState<boolean>(false);
  const [imageLayout, setImageLayout] = useState<'split' | 'merge'>('split');

  // Restrict merge layout - automatically fallback to split if there are less than 2 images
  useEffect(() => {
    if (selectedImages.length < 2 && imageLayout === 'merge') {
      setImageLayout('split');
    }
  }, [selectedImages, imageLayout]);

  // Clear selected transactions when exiting a book to avoid leaking selection bar onto book homepage
  useEffect(() => {
    if (!activeBookId) {
      setSelectedTransactions(new Set());
    }
  }, [activeBookId]);

  // Set user name and phone from session & profiles database
  useEffect(() => {
    const fetchProfileData = async () => {
      if (!supabase || !session?.user) return;
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('phone, full_name, phone_verified, phone_linked_at')
          .eq('id', session.user.id)
          .maybeSingle();
        
        let resolvedName: string | null = null;
        if (data?.full_name && data.full_name.trim()) {
          resolvedName = data.full_name.trim();
        } else {
          // Check all possible Supabase Auth user metadata fields
          const meta = session.user.user_metadata || {};
          const metaName = meta.full_name || meta.name || meta.user_name || meta.username || meta.preferred_username || meta.display_name;
          if (metaName && String(metaName).trim()) {
            resolvedName = String(metaName).trim();
          }
        }
        
        // If still not resolved, query user's cashbooks in Supabase for existing user_name
        if (!resolvedName) {
          try {
            const { data: cb } = await supabase
              .from('cashbooks')
              .select('user_name')
              .eq('user_id', session.user.id)
              .not('user_name', 'is', null)
              .limit(1);
            if (cb && cb.length > 0 && cb[0].user_name && cb[0].user_name.trim()) {
              resolvedName = cb[0].user_name.trim();
            }
          } catch (_) {}
        }

        // If still not resolved and email exists, safely fallback to email prefix for display
        if (!resolvedName && session.user.email) {
          const emailPrefix = session.user.email.split('@')[0];
          if (emailPrefix && emailPrefix.trim()) {
            resolvedName = emailPrefix.trim();
          }
        }

        if (resolvedName) {
          setUserName(resolvedName);
          // Safely backfill profiles if it had missing or null full_name
          if (!data?.full_name && resolvedName) {
            try {
              await supabase.from('profiles').upsert({
                id: session.user.id,
                email: session.user.email || null,
                full_name: resolvedName
              }, { onConflict: 'id' });
            } catch (_) {}
          }
        }

        if (data) {
          if (data.phone) {
            setUserPhone(data.phone);
          } else {
            setUserPhone(session.user.phone || null);
          }
          setUserPhoneVerified(!!data.phone_verified);
          setUserPhoneLinkedAt(data.phone_linked_at || null);
        } else {
          setUserPhone(session.user.phone || null);
          setUserPhoneVerified(!!session.user.phone_confirmed_at);
          setUserPhoneLinkedAt(session.user.phone_confirmed_at || null);
        }
      } catch (err) {
        console.error('Error fetching profile in useEffect:', err);
        setUserPhone(session.user.phone || null);
        setUserPhoneVerified(!!session.user.phone_confirmed_at);
        setUserPhoneLinkedAt(session.user.phone_confirmed_at || null);
        const meta = session.user.user_metadata || {};
        const metaName = meta.full_name || meta.name || meta.user_name || meta.username || (session.user.email ? session.user.email.split('@')[0] : '');
        if (metaName) {
          setUserName(metaName);
        }
      }
    };
    
    if (session) {
      fetchProfileData();
    }
  }, [session]);

  // Pre-load from localStorage cache on mount/session ready to render UI instantly!
  useEffect(() => {
    if (session) {
      // Eagerly prefetch all user attachments across books in background
      prefetchAllUserAttachments(session.user.id);

      const savedBooks = localStorage.getItem(`cashbooks_${session.user.id}`);
      if (savedBooks) {
        try {
          const parsed = JSON.parse(savedBooks);
          // Set cachedCashbooks immediately to synchronize cache checks
          cachedCashbooks = parsed;
          // Pre-populate entriesCache with resolved attachments so we don't flash empty states on hard-refresh
          parsed.forEach((b: any) => {
            if (b.id && Array.isArray(b.transactions)) {
              const mappedTxs = b.transactions.map((t: any) => {
                const cachedImg = attachmentCache.get(t.id);
                const resolvedImgs = (t.images && t.images.length > 0) ? t.images : (cachedImg ? cachedImg.images : []);
                return {
                  ...t,
                  date: new Date(t.date),
                  images: resolvedImgs,
                  isAi: cachedImg ? cachedImg.isAi : (t.isAi || false),
                  source: t.source || (cachedImg?.isAi ? 'AI' : (t.isAi ? 'AI' : ((t.is_imported || t.imported_from_share_code) ? 'Imported' : 'Manual')))
                };
              });
              entriesCache.set(b.id, mappedTxs);
            }
          });
          const mappedBooks = parsed.map((b: any) => ({
            ...b,
            transactions: (b.transactions || []).map((t: any) => {
              const cachedImg = attachmentCache.get(t.id);
              const resolvedImgs = (t.images && t.images.length > 0) ? t.images : (cachedImg ? cachedImg.images : []);
              return {
                ...t,
                date: new Date(t.date),
                images: resolvedImgs,
                isAi: cachedImg ? cachedImg.isAi : (t.isAi || false),
                source: t.source || (cachedImg?.isAi ? 'AI' : (t.isAi ? 'AI' : ((t.is_imported || t.imported_from_share_code) ? 'Imported' : 'Manual')))
              };
            }),
            createdAt: new Date(b.created_at || b.createdAt)
          }));
          setBooks(mappedBooks);

          // EAGER ROOT SYNC: Solve loading delay entirely by resolving activeBookId immediately!
          if (bookSlug) {
            const foundBook = mappedBooks.find(b => getBookSlug(b.name, b.id) === bookSlug);
            if (foundBook) {
              setActiveBookIdState(foundBook.id);
              const cached = entriesCache.get(foundBook.id);
              if (!cached || cached.length === 0) {
                setIsEntriesLoading(true);
              } else {
                setIsEntriesLoading(false);
              }
            }
          }
        } catch (e) {
          console.error('Error pre-loading from cache:', e);
        }
      }
      setIsLoading(false); // Enable immediate frame rendering!
    }
  }, [session, bookSlug]);

  // Stable component-level data fetch and sync function
  const fetchData = useCallback(async (force: boolean = false) => {
    if (!session) {
      setBooks([]);
      setIsLoading(false);
      return;
    }

    if (!supabase) {
      return;
    }

    const now = Date.now();

    // 1. STALE-WHILE-REVALIDATE: Instantly render from cache if available
    if (cachedCashbooks && !force) {
      setBooks(prevBooks => {
        return cachedCashbooks!
          .filter((cb: any) => !pendingDeletedBookIdsRef.current.has(cb.id))
          .map((cb: any) => {
          const isCurrentActive = cb.id === activeBookId;
          const entriesToUse = isCurrentActive ? (entriesCache.get(activeBookId) || []) : [];
          return {
            ...cb,
            transactions: entriesToUse.map((t: any) => {
              const cachedImg = attachmentCache.get(t.id);
              return {
                ...t,
                date: t.date ? new Date(t.date) : new Date(),
                images: cachedImg ? cachedImg.images : (t.images || []),
                imageLayout: t.image_layout || t.imageLayout || 'split',
                isAi: cachedImg ? cachedImg.isAi : (t.isAi || false),
                source: t.source || (cachedImg?.isAi ? 'AI' : (t.isAi ? 'AI' : ((t.is_imported || t.imported_from_share_code) ? 'Imported' : 'Manual')))
              };
            }),
            createdAt: cb.created_at ? new Date(cb.created_at) : (cb.createdAt ? new Date(cb.createdAt) : new Date())
          };
        });
      });
      if (activeBookId && entriesCache.has(activeBookId) && lastFetchTimeCache.has(activeBookId)) {
        setIsEntriesLoading(false);
        setIsLoading(false);
      }
    }

    // 2. CACHE FRESHNESS CHECK: Skip remote call completely if book was loaded < 3 seconds ago
    if (activeBookId && !force) {
      const lastFetch = lastFetchTimeCache.get(activeBookId) || 0;
      const isCacheFresh = (now - lastFetch) < 3000; // 3 seconds threshold
      if (isCacheFresh && entriesCache.has(activeBookId)) {
        console.log('[fetchData] Skipping remote fetch because cache is fresh for active book:', activeBookId);
        setIsEntriesLoading(false);
        setIsLoading(false);
        return;
      }
    }

    try {
      if (activeBookId && (!entriesCache.has(activeBookId) || entriesCache.get(activeBookId)?.length === 0)) {
        setIsEntriesLoading(true);
      }
      // Optimize: Only fetch cashbooks if not yet loaded or if force refresh is requested.
      // Avoids refetching cashbooks when only entries are required.
      const shouldOnlyFetchEntries = Boolean(
        activeBookId && 
        cachedCashbooks && 
        cachedCashbooks.length > 0 && 
        books.length > 0 &&
        !force
      );

      console.log(`[fetchData] ${shouldOnlyFetchEntries ? 'Fetching entries only for active book...' : 'Refreshing cashbooks and entries from Supabase in parallel...'}`);

      // Fast authenticated user IDs - zero sequential blocking network delays
      const candidateUserIdsArray = [session.user.id];

      // Query cashbooks strictly by authenticated user IDs - never broad display-name matching
      const cashbooksPromise = shouldOnlyFetchEntries
        ? Promise.resolve({ data: cachedCashbooks || books, error: null })
        : supabase
            .from('cashbooks')
            .select('id, name, created_at, user_id, user_name')
            .eq('user_id', session.user.id)
            .order('created_at', { ascending: false });

      const knownCashbookIds = (cachedCashbooks || books).map((b: any) => b.id).filter(Boolean);
      // Fast, verified query directly using ENTRY_COLUMNS with in-flight deduplication
      const entriesPromise = fetchEntriesFromSupabase(
        session.user.id, 
        activeBookId, 
        candidateUserIdsArray, 
        activeBookId ? undefined : knownCashbookIds
      );

      const [cashbooksResult, entriesResult] = await Promise.all([cashbooksPromise, entriesPromise]);

      if (cashbooksResult.error) throw cashbooksResult.error;
      if (entriesResult.error) throw entriesResult.error;

      const rawCashbooks = cashbooksResult.data || cachedCashbooks || books;
      const cashbooks = (rawCashbooks || []).filter((cb: any) => !pendingDeletedBookIdsRef.current.has(cb.id));

      if (cashbooks) {
        cachedCashbooks = cashbooks;
        
        let activeBookEntries: any[] = [];
        
        if (activeBookId) {
          const isOwnedActiveBook = cashbooks.some((cb: any) => cb.id === activeBookId);
          if (isOwnedActiveBook && entriesResult.data) {
            activeBookEntries = entriesResult.data;
            entriesCache.set(activeBookId, entriesResult.data);
            lastFetchTimeCache.set(activeBookId, Date.now());
          } else if (!isOwnedActiveBook) {
            console.warn('[Security] Access denied: cashbook does not belong to authenticated user:', activeBookId);
            setActiveBookId(null);
            navigate('/cashbooks', { replace: true });
          }
        } else if (entriesResult.data) {
          // On cashbooks list, group fetched entries strictly by verified cashbook_id to calculate Net Balance
          const allowedBookIds = new Set(cashbooks.map((cb: any) => cb.id));
          const groupedEntries = new Map<string, any[]>();
          entriesResult.data.forEach((e: any) => {
            if (allowedBookIds.has(e.cashbook_id)) {
              const list = groupedEntries.get(e.cashbook_id) || [];
              list.push(e);
              groupedEntries.set(e.cashbook_id, list);
            }
          });
          groupedEntries.forEach((entries, bookId) => {
            entriesCache.set(bookId, entries);
            lastFetchTimeCache.set(bookId, Date.now());
          });
        }

        setBooks(prevBooks => {
          // Keep loaded images/attachments mapping to prevent flashing and re-loading
          const existingBook = prevBooks.find(b => b.id === activeBookId);
          const existingImagesMap = new Map<string, { images: string[], isAi: boolean }>();
          if (existingBook?.transactions) {
            existingBook.transactions.forEach((t: any) => {
              if (t.images && t.images.length > 0) {
                existingImagesMap.set(t.id, { images: t.images, isAi: !!t.isAi });
              }
            });
          }

          return cashbooks.map((cb: any) => {
            const isCurrentActive = cb.id === activeBookId;
            let entriesToUse: any[] = [];
            if (isCurrentActive) {
              const prevActiveBook = prevBooks.find(pb => pb.id === cb.id);
              const prevTxs = prevActiveBook ? (prevActiveBook.transactions || []) : [];
              const fetchedIds = new Set(activeBookEntries.map((e: any) => e.id));
              // CRITICAL: Preserve only genuinely in-flight optimistic transactions so deleted entries aren't resurrected
              const pendingOptimistic = prevTxs.filter((t: any) => !fetchedIds.has(t.id) && inFlightOptimisticEntryIds.has(t.id));
              entriesToUse = [...pendingOptimistic, ...(activeBookEntries.length > 0 ? activeBookEntries : (entriesCache.get(cb.id) || []))];
            } else if (entriesCache.has(cb.id)) {
              entriesToUse = entriesCache.get(cb.id) || [];
            } else {
              const prev = prevBooks.find(pb => pb.id === cb.id);
              entriesToUse = prev ? (prev.transactions || []) : [];
            }
            
            return {
              ...cb,
              transactions: entriesToUse.map((t: any) => {
                const cached = attachmentCache.get(t.id);
                const existing = existingImagesMap.get(t.id) || cached;
                if (existing) {
                  attachmentCache.set(t.id, existing);
                }
                const importedCode = t.imported_from_share_code || t.importedFromShareCode;
                const resolvedImages = (t.images && t.images.length > 0) ? t.images : (existing ? existing.images : (cached ? cached.images : []));
                return {
                  ...t,
                  date: t.date ? new Date(t.date) : new Date(),
                  images: resolvedImages,
                  imageLayout: t.image_layout || 'split',
                  isAi: existing ? existing.isAi : (cached ? cached.isAi : false),
                  imported_from_share_code: importedCode,
                  is_imported: t.is_imported || !!importedCode,
                  import_batch_id: t.import_batch_id || importedCode,
                  source: t.source || (existing?.isAi ? 'AI' : (t.isAi ? 'AI' : ((t.is_imported || !!importedCode) ? 'Imported' : 'Manual')))
                };
              }),
              createdAt: cb.created_at ? new Date(cb.created_at) : (cb.createdAt ? new Date(cb.createdAt) : new Date())
            };
          });
        });

        // Fast persistence to localStorage so reload/reopen is instant (<15ms)
        try {
          const booksToPersist = cashbooks.map((cb: any) => ({
            ...cb,
            transactions: (cb.id === activeBookId ? activeBookEntries : (entriesCache.get(cb.id) || [])).map((t: any) => {
              const cached = attachmentCache.get(t.id);
              const resolvedImgs = (t.images && t.images.length > 0) ? t.images : (cached ? cached.images : []);
              return {
                ...t,
                images: resolvedImgs,
                isAi: cached ? cached.isAi : (t.isAi || false)
              };
            })
          }));
          localStorage.setItem(`cashbooks_${session.user.id}`, JSON.stringify(booksToPersist));
        } catch (_) {}

        if (activeBookId) {
          setIsEntriesLoading(false);

          // Pre-warm browser image cache for top attachments (preview + full original) so previews open in 0ms
          try {
            const topUrls = (activeBookEntries || [])
              .slice(0, 20)
              .flatMap((e: any) => {
                const att = attachmentCache.get(e.id);
                return att ? att.images : (e.images || []);
              })
              .filter(Boolean);

            topUrls.slice(0, 15).forEach((url: string) => {
              if (url && typeof window !== 'undefined' && !url.startsWith('data:') && !url.startsWith('blob:')) {
                const thumbImg = new Image();
                thumbImg.decoding = 'async';
                thumbImg.src = getOptimizedCloudinaryUrl(url, 'preview');
              }
            });
            preloadAttachmentImages(topUrls.slice(0, 10));
          } catch (_) {}
        }

        // Progressive, asynchronous lazy-loading of attachments to keep page responsive
        if (activeBookId && activeBookEntries && activeBookEntries.length > 0) {
          const entryIds = activeBookEntries.map(e => e.id);
          const dbQueryEntryIds = force
            ? entryIds
            : entryIds.filter(id => !attachmentCache.has(id) && !revalidatedEntries.has(id));

          if (dbQueryEntryIds.length === 0) {
            console.log('[fetchData] Skipping progressive DB attachment queries: all rows already cached or revalidated.');
          } else {
            // Mark as revalidated to prevent repeating request during active app session
            dbQueryEntryIds.forEach(id => revalidatedEntries.add(id));

            (async () => {
              try {
                console.log(`[fetchData] Retrieving attachments metadata from DB for ${dbQueryEntryIds.length} entries via SWR...`);
                const loadStart = performance.now();
                const { attachments, aiAttachments } = await fetchAttachmentsDeduplicated(dbQueryEntryIds);
                const loadDuration = performance.now() - loadStart;
                console.log(`[Performance] Attachments loaded in ${loadDuration.toFixed(2)}ms for ${dbQueryEntryIds.length} entries`);

                const manualRowsMap = new Map<string, any[]>();
                attachments.forEach((a: any) => {
                  const list = manualRowsMap.get(a.entry_id) || [];
                  list.push(a);
                  manualRowsMap.set(a.entry_id, list);
                });

                const aiRowsMap = new Map<string, any[]>();
                aiAttachments.forEach((a: any) => {
                  const list = aiRowsMap.get(a.entry_id) || [];
                  list.push(a);
                  aiRowsMap.set(a.entry_id, list);
                });

                let cacheChanged = false;
                dbQueryEntryIds.forEach(id => {
                  if (activeOrderSyncEntryIds.has(id)) return;
                  const { images: combinedImgs, isAi } = combineAndSortAttachmentRows(
                    id,
                    manualRowsMap.get(id) || [],
                    aiRowsMap.get(id) || []
                  );
                  
                  const cached = attachmentCache.get(id);
                  if (!cached || JSON.stringify(cached.images) !== JSON.stringify(combinedImgs) || cached.isAi !== isAi) {
                    attachmentCache.set(id, { images: combinedImgs, isAi });
                    cacheChanged = true;
                  }
                });

                if (cacheChanged) {
                  persistAttachmentCacheToStorage();
                  setBooks(prevBooks => prevBooks.map(b => b.id === activeBookId ? {
                    ...b,
                    transactions: b.transactions.map((t: any) => {
                      const cached = attachmentCache.get(t.id);
                      if (cached) {
                        return {
                          ...t,
                          images: cached.images,
                          isAi: cached.isAi
                        };
                      }
                      return t;
                    })
                  } : b));
                }
              } catch (err) {
                console.error('[fetchData] Background SWR images lazy-fetch error:', err);
              }
            })();
          }
        }

        if (lastBookOpenStart.current !== null) {
          const openDuration = performance.now() - lastBookOpenStart.current;
          console.log(`[Performance] Cashbook ID: ${activeBookId} opened and rendered in ${openDuration.toFixed(2)}ms`);
          lastBookOpenStart.current = null;
        }

        console.log('[fetchData] Refresh completed loaded. Books count:', cashbooks.length);
      }
    } catch (error: any) {
      const errorMsg = error?.message || '';
      const isFailedToFetch = errorMsg.includes('Failed to fetch') || 
                              errorMsg.includes('NetworkError') || 
                              errorMsg.includes('network error') ||
                              errorMsg === 'Failed to fetch';
      
      if (isFailedToFetch) {
        console.warn('[fetchData] Transient Supabase network failure, using local cache fallback:', errorMsg);
        const savedBooks = localStorage.getItem(`cashbooks_${session.user.id}`);
        if (savedBooks) {
          try {
            const parsed = JSON.parse(savedBooks);
            cachedCashbooks = parsed;
            parsed.forEach((b: any) => {
              if (b.id && Array.isArray(b.transactions)) {
                entriesCache.set(b.id, b.transactions);
              }
            });
            setBooks(parsed.map((b: any) => ({
              ...b,
              transactions: (b.transactions || []).map((t: any) => ({
                ...t,
                date: t.date ? new Date(t.date) : new Date(),
                images: t.images || [],
                source: t.source || (t.isAi ? 'AI' : ((t.is_imported || t.imported_from_share_code) ? 'Imported' : 'Manual'))
              })),
              createdAt: b.created_at ? new Date(b.created_at) : (b.createdAt ? new Date(b.createdAt) : new Date())
            })));
          } catch (e) {
            console.error('[fetchData] Failed to parse cache in catch fallback:', e);
          }
        } else {
          // No cached local data yet to show
          setError('Unable to connect to the database. TrackBook is operating in offline mode.');
        }
      } else {
        setError(error.message || 'Failed to fetch data');
      }
    } finally {
      setIsLoading(false);
      setIsEntriesLoading(false);
      setHasInitialDataSynced(true);
    }
  }, [session, activeBookId]);

  // Fetch data from Supabase init
  useEffect(() => {
    fetchData();
  }, [session, fetchData]);

  // Auto-clear celebratory inline tour feedback after 4 seconds
  useEffect(() => {
    if (!tourFeedback) return;
    const t = window.setTimeout(() => setTourFeedback(null), 4000);
    return () => window.clearTimeout(t);
  }, [tourFeedback]);

  // Cancel pending auto-launch timer and reset Cashbook evaluation whenever navigating between Home and a Cashbook
  useEffect(() => {
    const expectedScope: TourScope = activeBookId ? 'cashbook' : 'home';
    setTourBannerScope((prev) => (prev && prev !== expectedScope ? null : prev));
    if (tourAutoLaunchTimerRef.current !== null) {
      window.clearTimeout(tourAutoLaunchTimerRef.current);
      tourAutoLaunchTimerRef.current = null;
    }
    if (!activeBookId) {
      cashbookTourEvaluatedRef.current = false;
    }
  }, [activeBookId]);

  // Seamlessly carry an active Home Spotlight Tour straight into Cashbook when user opens their book
  useEffect(() => {
    if (!isTourOpen) return;
    if (activeBookId && activeTourScope === 'home') {
      setTourStatus('completed', 'home', tourUserId);
      cashbookTourEvaluatedRef.current = true;
      pendingCashbookTourRef.current = false;
      setTourCreatedBookId(null);
      setActiveTourScope('cashbook');
      setTourStepId('summary-cards');
      setTourFeedback('Cashbook opened! First, let’s review this screen—then we’ll tap every button together.');
    } else if (!activeBookId && activeTourScope === 'cashbook') {
      setActiveTourScope('home');
      setTourStepId(null);
    }
  }, [activeBookId, isTourOpen, activeTourScope, tourUserId]);

  // Interactive Spotlight Tour — First-Time User Mandatory Onboarding vs. Existing-User Reminder Popup (Home)
  useEffect(() => {
    if (activeBookId) return;
    if (isLoading || !hasInitialDataSynced || homeTourEvaluatedRef.current || isTourOpen) return;

    homeTourEvaluatedRef.current = true;
    const mandatoryState = getMandatoryTourState(tourUserId);
    const homeStatus = getTourStatus('home', tourUserId);
    const cashbookStatus = getTourStatus('cashbook', tourUserId);

    const totalEntries = books.reduce(
      (sum, b) => sum + (Array.isArray(b.transactions) ? b.transactions.length : 0),
      0
    );
    const hasExistingRecords = books.length > 0 || totalEntries > 0;

    // Case 1: Brand-new first-time user (or reloaded midway through mandatory setup) -> MANDATORY tour (no Skip)
    if (mandatoryState === 'active' || (!hasExistingRecords && homeStatus === null && cashbookStatus === null)) {
      setMandatoryTourState('active', tourUserId);
      setIsTourMandatory(true);
      if (tourAutoLaunchTimerRef.current !== null) {
        window.clearTimeout(tourAutoLaunchTimerRef.current);
      }
      tourAutoLaunchTimerRef.current = window.setTimeout(() => {
        tourAutoLaunchTimerRef.current = null;
        setActiveTourScope('home');
        if (books.length > 0) {
          setTourCreatedBookId(books[0].id);
          setTourStepId('open-created-book');
          setTourFeedback('Welcome back! Tap your book to continue and finish your guided setup.');
        } else {
          setTourCreatedBookId(null);
          setTourStepId(null);
        }
        setIsTourOpen(true);
      }, 650);
      return;
    }

    // Case 2: Already logged-in / existing user -> Show Reminder Popup on app open (starts tour ONLY if they tap Yes)
    if (homeStatus === null && cashbookStatus === null) {
      setIsTourMandatory(false);
      setTourBannerScope('home');
    }
  }, [isLoading, hasInitialDataSynced, books, activeBookId, isTourOpen, tourUserId]);

  // Interactive Spotlight Tour — Smart User Detection for Cashbook Screen
  useEffect(() => {
    if (!activeBookId || currentTabName !== 'entries') return;
    if (isLoading || !hasInitialDataSynced || isEntriesLoading || isTourOpen) return;

    const openedBook = books.find((b) => b.id === activeBookId);
    if (!openedBook) return;

    const mandatoryState = getMandatoryTourState(tourUserId);
    const cashbookStatus = getTourStatus('cashbook', tourUserId);
    const homeStatus = getTourStatus('home', tourUserId);
    const shouldAutoLaunchPending = pendingCashbookTourRef.current;

    if (cashbookTourEvaluatedRef.current && !shouldAutoLaunchPending && mandatoryState !== 'active') return;

    cashbookTourEvaluatedRef.current = true;

    // Resume mandatory tour if brand-new user hasn't finished yet
    if (mandatoryState === 'active' && cashbookStatus !== 'completed') {
      pendingCashbookTourRef.current = false;
      setIsTourMandatory(true);
      if (tourAutoLaunchTimerRef.current !== null) {
        window.clearTimeout(tourAutoLaunchTimerRef.current);
      }
      tourAutoLaunchTimerRef.current = window.setTimeout(() => {
        tourAutoLaunchTimerRef.current = null;
        setTourBannerScope(null);
        setActiveTourScope('cashbook');
        setTourStepId('summary-cards');
        setIsTourOpen(true);
      }, 600);
      return;
    }

    if (shouldAutoLaunchPending) {
      pendingCashbookTourRef.current = false;
      if (tourAutoLaunchTimerRef.current !== null) {
        window.clearTimeout(tourAutoLaunchTimerRef.current);
      }
      tourAutoLaunchTimerRef.current = window.setTimeout(() => {
        tourAutoLaunchTimerRef.current = null;
        setTourBannerScope(null);
        setActiveTourScope('cashbook');
        setTourStepId('summary-cards');
        setIsTourOpen(true);
      }, 650);
      return;
    }

    // Existing user who opened directly into a Cashbook before answering the reminder
    if (cashbookStatus === null && homeStatus === null) {
      setIsTourMandatory(false);
      setTourBannerScope('cashbook');
    }
  }, [isLoading, hasInitialDataSynced, isEntriesLoading, activeBookId, currentTabName, books, isTourOpen, tourUserId]);

  useEffect(() => {
    return () => {
      if (tourAutoLaunchTimerRef.current !== null) {
        window.clearTimeout(tourAutoLaunchTimerRef.current);
        tourAutoLaunchTimerRef.current = null;
      }
    };
  }, []);

  // Guided Hands-On Progression: Automatically advance to the next button when the user opens/closes
  // Cash In (full inside-form + image upload tour), Cash Out, Edit/Delete, AI Upload, Import Entries (Code & Excel), or Book Menu -> Reports
  useEffect(() => {
    const prev = prevTourInteractiveRef.current;

    if (isTourOpen && activeBookId) {
      if (prev.showForm === null && showForm === 'in' && tourStepId === 'cash-in-btn') {
        setTourStepId('form-type-tabs');
        setTourFeedback('Cash In form opened! Fill the mandatory (*) fields & see how bill uploads work.');
      } else if (prev.showForm === 'in' && showForm === null) {
        setTourStepId('cash-out-btn');
        setTourFeedback('Cash In recorded! Now tap "- Cash Out" to log an expense & see your Net Balance update.');
      } else if (prev.showForm === null && showForm === 'out' && tourStepId === 'cash-out-btn') {
        setTourStepId('form-type-tabs');
        setTourFeedback('Cash Out form opened! Fill the mandatory (*) fields & save your expense live.');
      } else if (prev.showForm === 'out' && showForm === null) {
        setTourStepId('net-balance-updated');
        setTourFeedback('Both Cash In & Cash Out recorded! Look at your live updated Net Balance.');
      } else if (
        prev.showAiWarning &&
        !showAiWarning &&
        currentTabName === 'entries' &&
        tourStepId === 'ai-upload-btn'
      ) {
        setTourStepId('import-entries');
        setTourFeedback('Great! Now tap the Import icon to learn about Import by Code & Excel.');
      } else if (!prev.showImportDropdown && showImportDropdown && tourStepId === 'import-entries') {
        setTourStepId('import-by-code-btn');
        setTourFeedback('Import options opened! Let’s check both TrackBook Share Code & Excel Import.');
      } else if (prev.showImportModal && !showImportModal && !showImportDropdown && !showExcelImportModal) {
        // User previewed Import by Code and closed it -> open dropdown right on Import by Excel next!
        setShowImportDropdown(true);
        setTourStepId('import-by-excel-btn');
        setTourFeedback('Now let’s see how Import by Excel (.xlsx, .xls, .csv) works!');
      } else if (prev.showExcelImportModal && !showExcelImportModal && !showImportDropdown && !showImportModal) {
        setTourStepId('book-menu');
        setTourFeedback('Nice! Now tap the 3-lines Book Menu icon to open Reports.');
      } else if (
        prev.showImportDropdown &&
        !showImportDropdown &&
        !showImportModal &&
        !showExcelImportModal &&
        (tourStepId === 'import-by-code-btn' || tourStepId === 'import-by-excel-btn')
      ) {
        setTourStepId('book-menu');
        setTourFeedback('Nice! Now tap the 3-lines Book Menu icon to open Reports.');
      } else if (!prev.showBookMenu && showBookMenu && tourStepId === 'book-menu') {
        setTourStepId('book-menu-reports');
      } else if (
        prev.showBookMenu &&
        !showBookMenu &&
        currentTabName === 'entries' &&
        tourStepId === 'book-menu-reports'
      ) {
        setTourStepId('book-menu');
      }
    }

    prevTourInteractiveRef.current = {
      showForm,
      showAiWarning,
      showImportDropdown,
      showImportModal,
      showExcelImportModal,
      showBookMenu,
    };
  }, [
    isTourOpen,
    activeBookId,
    currentTabName,
    tourStepId,
    showForm,
    showAiWarning,
    showImportDropdown,
    showImportModal,
    showExcelImportModal,
    showBookMenu,
  ]);

  // When user taps "Reports" during the Cashbook tour, seamlessly launch the Reports walkthrough steps!
  useEffect(() => {
    if (isTourOpen && activeTourScope === 'cashbook' && activeBookId && currentTabName === 'reports') {
      if (
        tourStepId !== 'reports-summary' &&
        tourStepId !== 'reports-export-excel' &&
        tourStepId !== 'reports-export-pdf' &&
        tourStepId !== 'book-back-btn'
      ) {
        setTourStepId('reports-summary');
        setTourFeedback('Reports opened! Here you can view charts & export Excel/PDF statements.');
      }
    }
  }, [isTourOpen, activeTourScope, activeBookId, currentTabName, tourStepId]);

  const handleFinishTour = useCallback(() => {
    // If user finished the inside-form Cash In walkthrough via "Next: Cash Out", close the form and continue to Cash Out!
    if (activeBookId && showForm === 'in') {
      setShowForm(null);
      setTourStepId('cash-out-btn');
      setTourFeedback('Awesome! Now tap "- Cash Out" to record an expense and see Net Balance update.');
      return;
    }

    // If user finished the inside-form Cash Out walkthrough via "Next: Net Balance", close the form and show Net Balance update!
    if (activeBookId && showForm === 'out') {
      setShowForm(null);
      setTourStepId('net-balance-updated');
      setTourFeedback('Both Cash In & Cash Out covered! Look at how your live Net Balance updates here.');
      return;
    }

    // If user finished the Import dropdown walkthrough ("Import by Code" & "Import by Excel"), close dropdown and go to Book Menu!
    if (activeBookId && showImportDropdown && !showImportModal && !showExcelImportModal) {
      setShowImportDropdown(false);
      setTourStepId('book-menu');
      setTourFeedback('Great! Now tap the 3-lines Book Menu icon to open Reports.');
      return;
    }

    if (tourAutoLaunchTimerRef.current !== null) {
      window.clearTimeout(tourAutoLaunchTimerRef.current);
      tourAutoLaunchTimerRef.current = null;
    }
    setTourStatus('completed', activeTourScope, tourUserId);
    if (activeTourScope === 'cashbook') {
      setTourStatus('completed', 'home', tourUserId);
      setMandatoryTourState('done', tourUserId);
      setIsTourMandatory(false);
      pendingCashbookTourRef.current = false;
    } else if (activeTourScope === 'home' && getTourStatus('cashbook', tourUserId) === null) {
      pendingCashbookTourRef.current = true;
    }
    setShowBookMenu(false);
    setShowImportDropdown(false);
    setTourCreatedBookId(null);
    setIsTourOpen(false);
    setTourBannerScope(null);
    setTourStepId(null);
    setTourFeedback(null);
  }, [activeTourScope, activeBookId, showForm, showImportDropdown, showImportModal, showExcelImportModal, tourUserId]);

  const handleSkipTour = useCallback(() => {
    // First-time sign-in users must complete the guided tour before leaving
    if (isTourMandatory) return;

    if (tourAutoLaunchTimerRef.current !== null) {
      window.clearTimeout(tourAutoLaunchTimerRef.current);
      tourAutoLaunchTimerRef.current = null;
    }
    setTourStatus('completed', 'home', tourUserId);
    setTourStatus('completed', 'cashbook', tourUserId);
    pendingCashbookTourRef.current = false;
    setShowBookMenu(false);
    setShowImportDropdown(false);
    setTourCreatedBookId(null);
    setIsTourOpen(false);
    setTourBannerScope(null);
    setTourStepId(null);
    setTourFeedback(null);
  }, [isTourMandatory, tourUserId]);

  const handleDismissTourBanner = useCallback(() => {
    setTourStatus('dismissed', 'home', tourUserId);
    setTourStatus('dismissed', 'cashbook', tourUserId);
    pendingCashbookTourRef.current = false;
    setTourBannerScope(null);
  }, [tourUserId]);

  const handleStartTourFromBanner = useCallback(() => {
    const scope: TourScope = tourBannerScope || (activeBookId ? 'cashbook' : 'home');
    setTourBannerScope(null);
    setTourCreatedBookId(null);
    setIsTourMandatory(false);
    if (scope === 'home') {
      pendingCashbookTourRef.current = true;
      cashbookTourEvaluatedRef.current = false;
    }
    setActiveTourScope(scope);
    setTourStepId(scope === 'cashbook' ? 'summary-cards' : null);
    setTourFeedback(null);
    setIsTourOpen(true);
  }, [tourBannerScope, activeBookId]);

  const handleReplayTour = useCallback(() => {
    vibrate(15);
    setIsProfileOpen(false);
    setIsEditingName(false);
    setShowBookMenu(false);
    setShowImportDropdown(false);
    setTourBannerScope(null);
    setTourFeedback(null);
    setTourCreatedBookId(null);
    setIsTourMandatory(false);

    const scope: TourScope = activeBookId ? 'cashbook' : 'home';
    if (scope === 'home') {
      pendingCashbookTourRef.current = true;
      cashbookTourEvaluatedRef.current = false;
    } else {
      pendingCashbookTourRef.current = false;
    }
    setActiveTourScope(scope);
    setTourStepId(scope === 'cashbook' ? 'summary-cards' : null);

    if (activeBookId && currentTabName !== 'entries') {
      const targetBook = books.find((b) => b.id === activeBookId);
      if (targetBook) {
        const slug = getBookSlug(targetBook.name, targetBook.id);
        navigate(`/cashbooks/${slug}/entries`);
      }
      window.setTimeout(() => {
        setIsTourOpen(true);
      }, 320);
    } else {
      window.setTimeout(() => {
        setIsTourOpen(true);
      }, 140);
    }
  }, [activeBookId, currentTabName, books, navigate]);

  const tourModalCoach = useMemo<TourModalCoach | null>(() => {
    if (!isTourOpen) return null;
    if (isCreatingBook) {
      return {
        stepLabel: 'Live Practice · Create Book',
        title: 'Create Your Cashbook Now',
        compactText: 'Type book name & tap "Create Book"',
        instruction: 'Type a name (e.g., "Daily Expenses") and tap "Create Book". Next, we’ll show you Book Edit/Delete & open it!',
      };
    }
    if (isMediaPickerOpen || isPdfSelectorOpen) {
      return {
        stepLabel: 'Uploading Bill / Receipt Image',
        title: 'Choose Camera, Gallery, or PDF Pages',
        compactText: 'Pick Camera, Gallery, or PDF pages to attach',
        instruction: 'Select a photo from Gallery, snap a live photo with Camera, or pick pages from any PDF (up to 6 attachments per entry).',
      };
    }
    if (showAiWarning || (activeBookId && currentTabName === 'ai-upload')) {
      return {
        stepLabel: 'AI Upload Opened',
        title: 'Scan Receipts & PDF Bills with AI',
        compactText: 'AI auto-extracts bills & PDFs into entries',
        instruction: 'Upload any receipt photo or PDF here and TrackBook AI automatically extracts amounts, dates, and items into entries.',
        continueLabel: 'Next: Import Entries',
        onContinue: () => {
          setShowAiWarning(false);
          if (currentTabName === 'ai-upload' && activeBookId) {
            const targetBook = books.find((b) => b.id === activeBookId);
            if (targetBook) {
              navigate(`/cashbooks/${getBookSlug(targetBook.name, targetBook.id)}/entries`);
            }
          }
          setTourStepId('import-entries');
          setTourFeedback('Now tap the Import icon to see Import by Code & Excel options.');
        },
      };
    }
    if (showImportModal) {
      return {
        stepLabel: 'Import by TrackBook Code',
        title: 'Restore Shared Entries with a 5-Char Code',
        compactText: 'Enter a 5-char code (e.g. TBK-82KD1) to import',
        instruction: 'Enter any 5-character TrackBook Share Code (like TBK-82KD1) received from another user or backup to instantly import all shared entries & bill links.',
        continueLabel: 'Next: Import by Excel',
        onContinue: () => {
          setShowImportModal(false);
          setShowImportDropdown(true);
          setTourStepId('import-by-excel-btn');
          setTourFeedback('Now let’s see how Import by Excel (.xlsx, .xls, .csv) works!');
        },
      };
    }
    if (showExcelImportModal) {
      return {
        stepLabel: 'Import by Excel / CSV',
        title: 'Upload .xlsx, .xls, or .csv Spreadsheets',
        compactText: 'Upload Excel/CSV with Date, Details, Amount & Type',
        instruction: 'Upload any Excel or CSV file containing Date & Time, Details, Amount, and Type columns. TrackBook previews every row and imports them in one tap!',
        continueLabel: 'Next: Book Menu',
        onContinue: () => {
          setShowExcelImportModal(false);
          setShowImportDropdown(false);
          setTourStepId('book-menu');
          setTourFeedback('Great! Now tap the 3-lines Book Menu icon to open Reports.');
        },
      };
    }
    return null;
  }, [
    isTourOpen,
    isCreatingBook,
    isMediaPickerOpen,
    isPdfSelectorOpen,
    showAiWarning,
    activeBookId,
    currentTabName,
    books,
    navigate,
    showImportModal,
    showExcelImportModal,
  ]);

  const isTourAmountFilled = Boolean(amount && !isNaN(parseFloat(amount)) && parseFloat(amount) > 0);
  const isTourDetailsFilled = Boolean(description && description.trim().length > 0);
  const tourLiveTotals = useMemo(() => {
    const b = activeBookId ? books.find((bk) => bk.id === activeBookId) : undefined;
    if (!b || !Array.isArray(b.transactions)) return { in: 0, out: 0, net: 0 };
    let totalIn = 0;
    let totalOut = 0;
    for (const t of b.transactions) {
      const val = Number(t.amount) || 0;
      if (t.type === 'in') totalIn += val;
      else totalOut += val;
    }
    return { in: totalIn, out: totalOut, net: totalIn - totalOut };
  }, [books, activeBookId]);

  const tourSteps = useMemo<TourStep[]>(() => {
    if (!activeBookId) {
      const homeSteps: TourStep[] = [
        {
          id: 'home-search',
          selector: '[data-tour="home-search"]',
          title: 'Search Your Books',
          description: 'Quickly locate any cashbook by name with instant live filtering as you type.',
          preferredPlacement: 'bottom',
        },
        {
          id: 'download-center',
          selector: '#btn-download-center-trigger',
          title: 'Reports & Download Center',
          description: 'Track active PDF/Excel report exports and AI receipt scans, or reopen previously downloaded files.',
          preferredPlacement: 'bottom',
        },
        {
          id: 'profile-menu',
          selector: '[data-tour="profile-menu"]',
          title: 'Settings, Theme & Tutorial',
          description: 'Switch between Light & Dark mode, edit Profile Settings, access Help, or replay this interactive walkthrough anytime.',
          preferredPlacement: 'bottom',
        },
        {
          id: 'create-book',
          selector: '[data-tour="create-book"]',
          title: 'Now Tap "+ Create a Book"',
          description: 'Let’s create your cashbook right now! Tap the highlighted "+ Create a Book" button to open the creation dialog.',
          preferredPlacement: 'bottom',
          interactive: true,
          requireAction: true,
          showHandPointer: true,
          actionHint: 'Tap "+ Create a Book" where the hand is pointing',
        },
      ];

      if (tourCreatedBookId) {
        homeSteps.push(
          {
            id: 'book-edit-btn',
            selector: '[data-tour="book-edit-btn"]',
            title: 'Edit Book Name (Pencil Icon)',
            description: 'Need to rename a cashbook later? Tap this pencil icon anytime to update your book’s name instantly.',
            preferredPlacement: 'bottom',
          },
          {
            id: 'book-delete-btn',
            selector: '[data-tour="book-delete-btn"]',
            title: 'Delete Book (Trash Icon)',
            description: 'Tap this trash icon to remove a cashbook you no longer need. A safety confirmation always appears before deleting.',
            preferredPlacement: 'bottom',
          },
          {
            id: 'open-created-book',
            selector: '[data-tour="tour-open-book"]',
            title: 'Tap Your Book to Open It',
            description: 'Awesome—your cashbook is ready! Tap directly on it now to go inside and explore every Cashbook button & icon.',
            preferredPlacement: 'top',
            interactive: true,
            requireAction: true,
            showHandPointer: true,
            actionHint: 'Tap your cashbook to open it',
          }
        );
      }

      return homeSteps;
    }

    // Inside-Form Spotlight Walkthrough for BOTH Cash In (+) and Cash Out (-) forms!
    if (showForm === 'in' || showForm === 'out') {
      const isOutForm = showForm === 'out';
      return [
        {
          id: 'form-type-tabs',
          selector: '[data-tour="form-type-tabs"]',
          title: isOutForm ? 'Cash Out (- Expense) Selected' : 'Cash In / Cash Out Switcher',
          description: isOutForm
            ? 'You are now recording a Cash Out (- Expense). You can switch between Cash In and Cash Out anytime right here.'
            : 'Switch between Cash In (+ Income) and Cash Out (- Expense) anytime without leaving this form.',
          preferredPlacement: 'bottom',
        },
        {
          id: 'form-amount',
          selector: '[data-tour="form-amount"]',
          title: isOutForm ? 'Mandatory Field: Expense Amount (₹) *' : 'Mandatory Field: Amount (₹) *',
          description: isOutForm
            ? 'Amount (*) is mandatory—enter the expense amount greater than 0 (e.g., 200) to unlock Next!'
            : 'Amount (*) is mandatory—you must enter a value greater than 0 before saving. Tap this box and type an amount (e.g., 500) now to unlock Next!',
          preferredPlacement: 'bottom',
          interactive: true,
          requireAction: !isTourAmountFilled,
          showHandPointer: !isTourAmountFilled,
          requireActionLabel: 'Enter amount *',
          actionHint: isTourAmountFilled
            ? 'Amount entered! Tap Next to continue'
            : isOutForm
            ? 'Mandatory: Type an expense amount > 0 (e.g., 200)'
            : 'Mandatory: Type an amount > 0 (e.g., 500)',
        },
        {
          id: 'form-details',
          selector: '[data-tour="form-details"]',
          title: isOutForm ? 'Mandatory Field: Expense Details *' : 'Mandatory Field: Details *',
          description: isOutForm
            ? 'Details (*) is also mandatory before saving. Type what this expense was for (e.g., "Groceries" or "Fuel") to unlock Next!'
            : 'Details (*) is also mandatory before saving. Type a short remark (e.g., "Salary" or "Opening Cash") here now to unlock Next!',
          preferredPlacement: 'bottom',
          interactive: true,
          requireAction: !isTourDetailsFilled,
          showHandPointer: !isTourDetailsFilled,
          requireActionLabel: 'Enter details *',
          actionHint: isTourDetailsFilled
            ? 'Details entered! Tap Next to continue'
            : isOutForm
            ? 'Mandatory: Type expense details (e.g., "Groceries")'
            : 'Mandatory: Type a short remark (e.g., "Salary")',
        },
        {
          id: 'form-category-mode',
          selector: '[data-tour="form-category-mode"]',
          title: 'Choose Category & Payment Mode',
          description: isOutForm
            ? 'Select an expense Category (Food, Travel, Bills, or Custom) and Payment Mode (Cash, UPI, Bank, Card) for accurate Reports.'
            : 'Pick a Category (or create a Custom one) and Payment Mode (Cash, UPI, Bank, Card) for clear Reports.',
          preferredPlacement: 'top',
          interactive: true,
          actionHint: 'Pick a category or mode, or tap Next',
        },
        {
          id: 'form-bill-upload',
          selector: '[data-tour="form-bill-upload"]',
          title: 'Attach Bill Photos & PDFs (Max 6)',
          description: 'Keep proof of every transaction safely linked to your entry. Tap this dashed area to attach photos or PDF pages:',
          highlights: [
            {
              label: 'Photos (Camera or Gallery)',
              detail: 'Capture a bill live or pick up to 6 images (JPG, PNG, WEBP). Tap any thumbnail to zoom/rotate, use < > arrows to reorder, or X to remove.',
            },
            {
              label: 'PDF Files (up to 500 MB)',
              detail: 'Upload any multi-page PDF invoice—TrackBook opens a Page Selector so you can pick the exact pages you need and attaches them automatically.',
            },
          ],
          preferredPlacement: 'top',
          interactive: true,
          showHandPointer: true,
          actionHint: 'Tap here to try uploading a photo or PDF, or tap Next',
        },
        {
          id: 'form-image-layout',
          selector: '[data-tour="form-image-layout"]',
          title: 'How SPLIT & MERGE Work (2+ Photos)',
          description: 'When you add 2 or more photos/PDF pages, MERGE unlocks automatically. Here is exactly how your exported PDF changes:',
          visualDemo: 'split-vs-merge',
          highlights: [
            {
              label: 'SPLIT (Without Merge)',
              detail: '2 photos create 2 separate full PDF pages (Page 1 = Img 1, Page 2 = Img 2). Best for detailed full-page invoices.',
            },
            {
              label: 'MERGE (Unlocks at 2+ Photos)',
              detail: 'Combines 2 photos side-by-side onto 1 single PDF page with a live preview—ideal for small receipts or front & back bills.',
            },
          ],
          confirmCheckboxLabel: 'I understand: With 2 photos, SPLIT makes 2 separate PDF pages and MERGE puts both side-by-side on 1 PDF page.',
          requireActionLabel: 'Tick checkbox to unlock Next',
          preferredPlacement: 'top',
          interactive: true,
          actionHint: selectedImages.length >= 2
            ? '2+ photos detected! Try tapping MERGE or SPLIT above, then tick the checkbox'
            : 'MERGE unlocks automatically once you attach 2+ photos/PDFs',
        },
        {
          id: 'form-save-btn',
          selector: '[data-tour="form-save-btn"]',
          title: isOutForm ? 'Save Your Cash Out Entry' : 'Save Your Cash In Entry',
          description: isOutForm
            ? 'Both mandatory fields (Amount * & Details *) are ready! Tap "Save" to log this expense live and immediately see your updated Net Balance.'
            : 'Both mandatory fields (Amount * & Details *) are ready! Tap "Save" to record this Cash In entry live and watch your Net Balance update—or tap "Next: Cash Out".',
          preferredPlacement: 'top',
          interactive: true,
          showHandPointer: true,
          actionHint: isOutForm
            ? 'Tap "Save" to log expense & view Net Balance'
            : 'Tap "Save" to add this entry live, or tap "Next: Cash Out"',
        },
      ];
    }

    // Inside-Dropdown Spotlight Walkthrough when user taps Import Entries (explains BOTH Import by Code & Import by Excel!)
    if (showImportDropdown && !showImportModal && !showExcelImportModal) {
      return [
        {
          id: 'import-by-code-btn',
          selector: '[data-tour="import-by-code-btn"]',
          title: 'Import by TrackBook Code',
          description: 'Have a 5-character Share Code (e.g., TBK-82KD1) from another TrackBook user or your own backup? Tap here, enter the code, and all shared entries & bill attachments import into your book instantly.',
          preferredPlacement: 'bottom',
          padding: 4,
          interactive: true,
          actionHint: 'Tap to preview Code Import, or tap Next for Excel',
        },
        {
          id: 'import-by-excel-btn',
          selector: '[data-tour="import-by-excel-btn"]',
          title: 'Import by Excel (.xlsx, .xls, .csv)',
          description: 'Already keep records in Excel or Google Sheets? Tap here to upload an .xlsx, .xls, or .csv sheet. TrackBook checks required columns (Date & Time, Details, Amount, Type), shows a live row preview, and imports everything in one tap!',
          preferredPlacement: 'bottom',
          padding: 4,
          interactive: true,
          actionHint: 'Tap to preview Excel Import, or tap "Next: Book Menu"',
        },
      ];
    }

    if (currentTabName === 'reports') {
      return [
        {
          id: 'reports-summary',
          selector: '[data-tour="reports-summary"]',
          title: 'Reports Summary & Cash Flow Chart',
          description: 'View your Total Cash In, Total Cash Out, Net Balance, and visual Cash Flow distribution bar in one clean dashboard.',
          preferredPlacement: 'bottom',
        },
        {
          id: 'reports-export-excel',
          selector: '[data-tour="reports-export-excel"]',
          title: 'Export as Microsoft Excel',
          description: 'Tap this card anytime to download all entries as an Excel spreadsheet compatible with Excel, Google Sheets, and Numbers.',
          preferredPlacement: 'top',
        },
        {
          id: 'reports-export-pdf',
          selector: '[data-tour="reports-export-pdf"]',
          title: 'Export as PDF Statement',
          description: 'Generate a printable PDF of all attached bill photos & PDF pages using each entry’s SPLIT (page-by-page) or MERGE (2 side-by-side) layout—choose Original or Compressed quality and track it in Download Center.',
          preferredPlacement: 'top',
        },
        {
          id: 'book-back-btn',
          selector: '[data-tour="book-back-btn"]',
          title: 'Back Arrow (Entries & Home)',
          description: 'Tap this back arrow to return to your Cashbook entries, and tap again to go back to all Cashbooks. You’ve mastered TrackBook!',
          preferredPlacement: 'bottom',
        },
      ];
    }

    const cashbookSteps: TourStep[] = [
      // Phase 1: Explain the Cashbook Screen Overview
      {
        id: 'summary-cards',
        selector: '[data-tour="summary-cards"]',
        title: 'Live Balance Summary',
        description: 'This is your Cashbook dashboard! Your Net Balance, Total Cash In (+), and Total Cash Out (-) update here in real time after every entry.',
        preferredPlacement: 'bottom',
      },
      {
        id: 'entry-search',
        selector: '[data-tour="entry-search"]',
        title: 'Search Icon & Bar',
        description: 'Type any remark, amount, payment mode, or category name here to filter matching transactions instantly.',
        preferredPlacement: 'bottom',
      },
      {
        id: 'entry-filters',
        selector: '[data-tour="entry-filters"]',
        title: 'Type & Date Filters',
        description: 'Filter your entries by Cash In / Cash Out type, or narrow by Today, This Week, This Month, or a Custom date.',
        preferredPlacement: 'bottom',
      },
      {
        id: 'select-all-entries',
        selector: '[data-tour="select-all-entries"]',
        title: 'Select All (Bulk Share & Delete)',
        description: 'Select multiple entries at once to share them via a 5-character TrackBook sync code or delete them in bulk.',
        preferredPlacement: 'bottom',
      },
      // Phase 2: Hands-on Animated Hand-Tap Practice on Every Button & Icon!
      {
        id: 'cash-in-btn',
        selector: '[data-tour="cash-in-btn"]',
        title: 'Tap "+ Cash In" (+ Income)',
        description: 'Now let’s try every button live! Tap "+ Cash In" where the hand is pointing to explore the income form & bill photo uploads.',
        preferredPlacement: 'top',
        padding: 6,
        interactive: true,
        requireAction: true,
        showHandPointer: true,
        actionHint: 'Tap "+ Cash In" to open the income form',
      },
      {
        id: 'cash-out-btn',
        selector: '[data-tour="cash-out-btn"]',
        title: 'Tap "- Cash Out" (- Expense)',
        description: 'Now tap "- Cash Out" to walk through the expense form, fill the mandatory fields, and watch your Net Balance update!',
        preferredPlacement: 'top',
        padding: 6,
        interactive: true,
        requireAction: true,
        showHandPointer: true,
        actionHint: 'Tap "- Cash Out" to open the expense form',
      },
      {
        id: 'net-balance-updated',
        selector: '[data-tour="summary-cards"]',
        title: 'Live Net Balance Updated!',
        description: `Look here! Total Cash In (${formatCurrency(tourLiveTotals.in)}) − Total Cash Out (${formatCurrency(tourLiveTotals.out)}) = Net Balance (${formatCurrency(tourLiveTotals.net)}). Every Cash In, Cash Out, edit, or delete updates this balance automatically in real time!`,
        preferredPlacement: 'bottom',
      },
      {
        id: 'entry-edit-btn',
        selector: '[data-tour="entry-edit-btn"]',
        title: 'Edit Any Entry (Pencil Icon)',
        description: 'Made a typo or want to attach a bill photo later? Tap this Pencil icon on any entry to edit its amount, date, details, category, mode, or bill images—your balance updates instantly.',
        preferredPlacement: 'top',
        padding: 6,
      },
      {
        id: 'entry-delete-btn',
        selector: '[data-tour="entry-delete-btn"]',
        title: 'Delete Entry (Trash Icon)',
        description: 'Tap this red Trash icon on any entry to delete it safely (a confirmation check always protects you from accidental taps). For multiple entries, use Select All above.',
        preferredPlacement: 'top',
        padding: 6,
      },
      {
        id: 'ai-upload-btn',
        selector: '[data-tour="ai-upload-btn"]',
        title: 'Tap "AI Upload" (Bill Scanner)',
        description: 'Now tap "AI Upload" to see how TrackBook AI scans receipt photos and PDFs into automatic entries.',
        preferredPlacement: 'top',
        padding: 6,
        interactive: true,
        requireAction: true,
        showHandPointer: true,
        actionHint: 'Tap "AI Upload" to see AI bill scanning',
      },
      {
        id: 'import-entries',
        selector: '[data-tour="import-entries"]',
        title: 'Tap the Import Entries Icon',
        description: 'Now tap this cloud icon to explore both "Import by TrackBook Code" and "Import by Excel / CSV"!',
        preferredPlacement: 'bottom',
        interactive: true,
        requireAction: true,
        showHandPointer: true,
        actionHint: 'Tap the Import icon to see Code & Excel import options',
      },
      {
        id: 'book-menu',
        selector: '[data-tour="book-menu"]',
        title: 'Tap the 3-Lines Book Menu',
        description: 'Finally, tap this 3-lines menu icon to open your Cashbook menu so we can explore Reports & Exports!',
        preferredPlacement: 'bottom',
        interactive: true,
        requireAction: true,
        showHandPointer: true,
        actionHint: 'Tap the 3-lines icon to open Book Menu',
      },
    ];

    if (showBookMenu) {
      cashbookSteps.push({
        id: 'book-menu-reports',
        selector: '[data-tour="book-menu-reports"]',
        title: 'Tap "Reports"',
        description: 'Tap "Reports" right now to see your visual Cash Flow charts and one-tap PDF & Excel statement exports!',
        preferredPlacement: 'left',
        padding: 4,
        interactive: true,
        requireAction: true,
        showHandPointer: true,
        actionHint: 'Tap "Reports" to open the Reports screen',
      });
    }

    return cashbookSteps;
  }, [activeBookId, currentTabName, showForm, tourCreatedBookId, showBookMenu, showImportDropdown, showImportModal, showExcelImportModal, isTourAmountFilled, isTourDetailsFilled, tourLiveTotals, selectedImages.length]);

  // 1. Live Supabase Realtime WebSocket Channels: Cross-device instant sync (Mobile <-> Desktop)
  useEffect(() => {
    if (!supabase || !session?.user?.id) return;

    console.log('[Realtime] Setting up instant cross-device realtime subscription...');
    const channelName = `realtime_sync_${session.user.id}_${Date.now()}`;
    const channel = supabase.channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'entries',
          filter: `user_id=eq.${session.user.id}`
        },
        (payload) => {
          console.log('[Realtime] Live change on entries table from another device:', payload.eventType);
          if (activeBookId) {
            lastFetchTimeCache.delete(activeBookId);
          }
          fetchData(true);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'cashbooks',
          filter: `user_id=eq.${session.user.id}`
        },
        (payload) => {
          console.log('[Realtime] Live change on cashbooks table from another device:', payload.eventType);
          cachedCashbooks = null;
          fetchData(true);
        }
      )
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          console.log('[Realtime] Successfully connected to live cross-device sync channel.');
        } else if (err) {
          console.warn('[Realtime] Realtime subscription notice:', err);
        }
      });

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch (_) {}
    };
  }, [session?.user?.id, activeBookId, fetchData]);

  // 2. Cross-View / Cross-Tab Instant Sync (BroadcastChannel & Storage Event)
  useEffect(() => {
    if (!session?.user?.id) return;

    const handleSyncSignal = () => {
      console.log('[CrossViewSync] Immediate sync signal received across views/tabs.');
      if (activeBookId) {
        lastFetchTimeCache.delete(activeBookId);
      }
      fetchData(true);
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('trackbook_device_sync');
        bc.onmessage = handleSyncSignal;
      } catch (_) {}
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'trackbook_sync_ping') {
        handleSyncSignal();
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (bc) {
        try { bc.close(); } catch (_) {}
      }
      window.removeEventListener('storage', handleStorage);
    };
  }, [session?.user?.id, activeBookId, fetchData]);

  // 3. Instant Screen Focus / Visibility Change & Heartbeat Sync (Mobile wake-up & app switch)
  useEffect(() => {
    if (!session?.user?.id) return;

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        if (activeBookId) {
          lastFetchTimeCache.delete(activeBookId);
        }
        fetchData(true);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    // Fast periodic heartbeat: recheck every 4 seconds when tab is active
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchData(true);
      }
    }, 4000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      clearInterval(intervalId);
    };
  }, [session?.user?.id, activeBookId, fetchData]);

  // Automatic migration utility for legacy base64 images in database tables
  useEffect(() => {
    if (!supabase || !session) return;

    let isSubscribed = true;

    async function runDatabaseMigration() {
      try {
        console.log('[Migration] Checking for legacy base64 image rows in Supabase...');

        // 1. Query attachments table where file_url starts with data:
        const { data: legacyAttachments, error: error1 } = await supabase
          .from('attachments')
          .select('*')
          .like('file_url', 'data:%');

        if (error1) {
          console.warn('[Migration] Warning checking legacy attachments:', error1);
        } else if (legacyAttachments && legacyAttachments.length > 0) {
          console.log(`[Migration] Found ${legacyAttachments.length} base64 attachment rows to migrate.`);
          for (const row of legacyAttachments) {
            if (!isSubscribed) return;
            try {
              console.log(`[Migration] Migrating attachment item ${row.id}...`);
              const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);
              const cloudinaryUrl = await uploadToCloudinary(row.file_url, cloudinaryFolder);
              
              if (cloudinaryUrl) {
                const { error: updateError } = await supabase
                  .from('attachments')
                  .update({ file_url: cloudinaryUrl })
                  .eq('id', row.id);
                  
                if (updateError) {
                  throw updateError;
                }
                console.log(`[Migration] successfully migrated attachment row ${row.id} to Cloudinary.`);
              }
            } catch (err) {
              console.warn(`[Migration] Warning: Failed to migrate attachment row ${row.id}:`, err);
            }
          }
        }

        // 2. Query ai_attachments table where file_url starts with data:
        const { data: legacyAiAttachments, error: error2 } = await supabase
          .from('ai_attachments')
          .select('*')
          .like('file_url', 'data:%');

        if (error2) {
          console.warn('[Migration] Warning checking legacy ai_attachments:', error2);
        } else if (legacyAiAttachments && legacyAiAttachments.length > 0) {
          console.log(`[Migration] Found ${legacyAiAttachments.length} base64 AI attachment rows to migrate.`);
          for (const row of legacyAiAttachments) {
            if (!isSubscribed) return;
            try {
              console.log(`[Migration] Migrating AI attachment item ${row.id}...`);
              const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);
              const cloudinaryUrl = await uploadToCloudinary(row.file_url, cloudinaryFolder);
              
              if (cloudinaryUrl) {
                const { error: updateError } = await supabase
                  .from('ai_attachments')
                  .update({ file_url: cloudinaryUrl })
                  .eq('id', row.id);
                  
                if (updateError) {
                  throw updateError;
                }
                console.log(`[Migration] successfully migrated AI attachment row ${row.id} to Cloudinary.`);
              }
            } catch (err) {
              console.error(`[Migration] Failed to migrate AI attachment row ${row.id}:`, err);
            }
          }
        }

        // 3. Try "images" table with "image_url" column if applicable
        try {
          const { data: legacyImages, error: error3 } = await supabase
            .from('images')
            .select('*')
            .like('image_url', 'data:%');

          if (!error3 && legacyImages && legacyImages.length > 0) {
            console.log(`[Migration] Found ${legacyImages.length} base64 images rows to migrate.`);
            for (const row of legacyImages) {
              if (!isSubscribed) return;
              try {
                console.log(`[Migration] Migrating image item ${row.id}...`);
                const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);
                const cloudinaryUrl = await uploadToCloudinary(row.image_url, cloudinaryFolder);
                
                if (cloudinaryUrl) {
                  const { error: updateError } = await supabase
                    .from('images')
                    .update({ image_url: cloudinaryUrl })
                    .eq('id', row.id);
                    
                  if (updateError) {
                    throw updateError;
                  }
                  console.log(`[Migration] successfully migrated images row ${row.id} to Cloudinary.`);
                }
              } catch (err) {
                console.log(`[Migration] Failed on images row ${row.id}:`, err);
              }
            }
          }
        } catch (e) {
          // Ignore, expected if images table doesn't exist
        }

        // If any migrations were done, trigger refresh of current books
        if (isSubscribed) {
          fetchData(true);
        }

      } catch (err) {
        console.error('[Migration] Failed migration checks:', err);
      }
    }

    const timer = setTimeout(() => {
      runDatabaseMigration();
    }, 4000);

    return () => {
      isSubscribed = false;
      clearTimeout(timer);
    };
  }, [session, supabase]);

  // Autofocus Amount only when the transaction modal transitions from closed to open
  const prevShowFormRef = useRef<'in' | 'out' | null>(null);
  useEffect(() => {
    const wasOpen = prevShowFormRef.current !== null;
    prevShowFormRef.current = showForm;
    if (showForm) {
      setFormErrors({});
      if (!wasOpen && !isTourOpen) {
        const timer = setTimeout(() => {
          amountInputRef.current?.focus();
          amountInputRef.current?.select();
        }, 120);
        return () => clearTimeout(timer);
      }
    }
  }, [showForm, isTourOpen]);

  // Save to localStorage as fallback (without heavy images to avoid quota errors)
  useEffect(() => {
    if (books.length > 0 && session) {
      try {
        const booksToSave = books.map(book => ({
          ...book,
          transactions: book.transactions.map(t => {
            const { images, ...rest } = t;
            return rest;
          })
        }));
        localStorage.setItem(`cashbooks_${session.user.id}`, JSON.stringify(booksToSave));
      } catch (e) {
        console.warn('Failed to save to localStorage (Quota likely exceeded):', e);
      }
    }
  }, [books, session]);

  // Close dropdown on click outside (never dismiss open menus when tapping SpotlightTour controls)
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if ((event.target as HTMLElement | null)?.closest?.('[data-tour-ui="true"]')) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
      if (reportsRef.current && !reportsRef.current.contains(event.target as Node)) {
        setShowReportsMenu(false);
      }
      if (bookMenuRef.current && !bookMenuRef.current.contains(event.target as Node)) {
        setShowBookMenu(false);
      }
      if (importMenuRef.current && !importMenuRef.current.contains(event.target as Node)) {
        setShowImportDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const activeBook = useMemo(() => {
    const found = books.find(b => b.id === activeBookId);
    if (!found) return undefined;
    const uniques = new Map<string, typeof found.transactions[0]>();
    (found.transactions || []).forEach(t => {
      if (t && t.id && !uniques.has(t.id)) {
        uniques.set(t.id, t);
      }
    });
    return {
      ...found,
      transactions: Array.from(uniques.values())
    };
  }, [books, activeBookId]);

  const filteredBooks = useMemo(() => {
    const uniques = new Map<string, typeof books[0]>();
    books.forEach(b => {
      if (b && b.id && !uniques.has(b.id) && !pendingDeletedBookIdsRef.current.has(b.id)) {
        uniques.set(b.id, b);
      }
    });
    return Array.from(uniques.values()).filter(b => b.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [books, searchQuery]);

  const filteredTransactions = useMemo(() => {
    if (!activeBook) return [];
    const filtered = activeBook.transactions.filter(t => {
      const matchesSearch = t.description.toLowerCase().includes(transactionSearchQuery.toLowerCase()) || 
                            t.amount.toString().includes(transactionSearchQuery) ||
                            t.category.toLowerCase().includes(transactionSearchQuery.toLowerCase()) ||
                            t.mode.toLowerCase().includes(transactionSearchQuery.toLowerCase());
      const matchesType = transactionTypeFilter === 'all' || t.type === transactionTypeFilter;
      
      // Category Filter
      const matchesCategory = transactionCategoryFilter === 'All' || t.category === transactionCategoryFilter;

      // Duration Filter (canonical IST calendar days so Mobile and Desktop always match)
      let matchesDuration = true;
      const now = new Date();
      const todayParts = getISTDateParts(now);
      const txDateKey = getISTDateKey(t.date);

      if (transactionDurationFilter === 'Today') {
        matchesDuration = txDateKey === todayParts.dateKey;
      } else if (transactionDurationFilter === 'Yesterday') {
        const yestKey = getISTDateKey(createISTDate(todayParts.year, todayParts.month, todayParts.day - 1, 12, 0, 0));
        matchesDuration = txDateKey === yestKey;
      } else if (transactionDurationFilter === 'Last Week') {
        const weekAgoStart = createISTDate(todayParts.year, todayParts.month, todayParts.day - 7, 0, 0, 0, 0);
        matchesDuration = t.date >= weekAgoStart && t.date <= now;
      } else if (transactionDurationFilter === 'Custom' && customFilterDate) {
        matchesDuration = txDateKey === customFilterDate;
      }

      return matchesSearch && matchesType && matchesCategory && matchesDuration;
    });

    // Apply Dynamic Sorting
    return [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortColumn === 'category') {
        // Primary: Category, Secondary: Date (newest first)
        comparison = a.category.localeCompare(b.category);
        if (comparison === 0) {
          comparison = b.date.getTime() - a.date.getTime();
        }
      } else {
        // Primary: Date (newest first), Secondary: Category
        comparison = b.date.getTime() - a.date.getTime();
        if (comparison === 0) {
          comparison = a.category.localeCompare(b.category);
        }
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [activeBook, transactionSearchQuery, transactionTypeFilter, transactionCategoryFilter, transactionDurationFilter, customFilterDate, sortColumn, sortDirection]);

  // Calculate Cash In, Cash Out, and Net Balance dynamically from the active filtered entries
  const totals = useMemo(() => {
    if (!activeBook) return { in: 0, out: 0, net: 0 };
    let cashIn = 0;
    let cashOut = 0;
    for (const t of filteredTransactions) {
      const val = Number(t.amount) || 0;
      if (t.type === 'in') cashIn += val;
      else if (t.type === 'out') cashOut += val;
    }
    return {
      in: cashIn,
      out: cashOut,
      net: cashIn - cashOut
    };
  }, [activeBook, filteredTransactions]);

  // Reset visibleCount whenever the selected book or filters change to keep viewport neat and clean
  useEffect(() => {
    setVisibleCount(50);
  }, [activeBookId, transactionSearchQuery, transactionTypeFilter, transactionCategoryFilter, transactionDurationFilter, customFilterDate]);

  // Pre-calculate running balances for transaction list items with smart cached incremental logic
  const runningBalancesMap = useMemo(() => {
    if (!activeBookId) return new Map<string, number>();
    
    // Create a signature of the current list of filteredTransactions
    // To see if we can instantly reuse the cached map!
    const sig = filteredTransactions.map(t => `${t.id}_${t.amount}_${t.type}`).join('|');
    const cachedSig = computedBalancesSignatureCache.get(activeBookId);
    if (cachedSig === sig && computedBalancesCache.has(activeBookId)) {
      return computedBalancesCache.get(activeBookId)!;
    }
    
    const map = new Map<string, number>();
    // Calculate running balances incrementally starting from oldest (end of array) to newest (start of array, index 0)
    let current = 0;
    for (let i = filteredTransactions.length - 1; i >= 0; i--) {
      const t = filteredTransactions[i];
      current += (t.type === 'in' ? t.amount : -t.amount);
      map.set(t.id, current);
    }
    
    computedBalancesCache.set(activeBookId, map);
    computedBalancesSignatureCache.set(activeBookId, sig);
    return map;
  }, [filteredTransactions, activeBookId]);

  // Sliced set of transactions currently visible in the UI viewport
  const pagedTransactions = useMemo(() => {
    return filteredTransactions.slice(0, visibleCount);
  }, [filteredTransactions, visibleCount]);

  const selectedList = useMemo(() => {
    return filteredTransactions.filter(t => selectedTransactions.has(t.id));
  }, [filteredTransactions, selectedTransactions]);

  const selectedTotals = useMemo(() => {
    let cashIn = 0;
    let cashOut = 0;
    selectedList.forEach(t => {
      if (t.type === 'in') {
        cashIn += Number(t.amount);
      } else {
        cashOut += Number(t.amount);
      }
    });
    return { in: cashIn, out: cashOut };
  }, [selectedList]);


  const {
    startIndex: mobileStart,
    endIndex: mobileEnd,
    paddingTop: mobilePaddingTop,
    paddingBottom: mobilePaddingBottom,
  } = useVirtualWindow({
    itemsCount: pagedTransactions.length,
    itemHeight: 132,
    containerRef: mobileContainerRef,
  });

  // Auto load more while scrolling (Infinite scrolling)
  useEffect(() => {
    const handleScrollForInfinite = () => {
      if (filteredTransactions.length <= visibleCount) return;
      
      const threshold = 450; // px from bottom of the page
      const scrollHeight = document.documentElement.scrollHeight;
      const clientHeight = document.documentElement.clientHeight;
      const scrollPos = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;
      
      if (scrollHeight - clientHeight - scrollPos < threshold) {
        setVisibleCount(prev => prev + 20);
      }
    };
    
    window.addEventListener('scroll', handleScrollForInfinite, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollForInfinite);
    };
  }, [filteredTransactions.length, visibleCount]);

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingBookSubmitRef.current || !session) return;

    const trimmedName = newBookName.trim();
    if (!trimmedName) {
      setBookCreateError('Please enter a book name.');
      return;
    }

    // Prevent duplicate cashbook names (case-insensitive)
    const duplicateBook = books.find(
      (b) => (b.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateBook) {
      vibrate(30);
      setBookCreateError(`A cashbook named "${trimmedName}" already exists. Please use a different name.`);
      return;
    }

    isCreatingBookSubmitRef.current = true;
    setBookCreateError(null);
    setIsSubmitting(true);
    setSubmittingMessage('Creating new book...');

    const newBook: Cashbook = {
      id: safeUUID(),
      name: trimmedName,
      transactions: [],
      createdAt: new Date()
    };

    // Update local state immediately for perceived speed (deduplicated by ID)
    setBooks(prev => (prev.some(b => b.id === newBook.id) ? prev : [...prev, newBook]));
    cachedCashbooks = null;
    setNewBookName('');
    setIsCreatingBook(false);
    setIsSubmitting(false);

    // If the user created this real book during the Spotlight Tour, show Edit/Delete book icons first, then tap to open!
    if (isTourOpen) {
      setTourCreatedBookId(newBook.id);
      setTourFeedback(`"${newBook.name}" created! Let’s see how to Edit or Delete a book, then tap it to open.`);
      setTourStepId('book-edit-btn');
    }

    // Release double-tap guard after short cooldown so rapid mobile taps never create duplicates
    window.setTimeout(() => {
      isCreatingBookSubmitRef.current = false;
    }, 500);

    // Then handle Supabase in background
    if (supabase) {
      try {
        const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;
        const { error } = await supabase
          .from('cashbooks')
          .insert([{ 
            id: newBook.id, 
            name: newBook.name, 
            created_at: safeToISOString(newBook.createdAt),
            user_id: session.user.id,
            user_name: effectiveUserName
          }]);
        if (error) throw error;
        cachedCashbooks = null;
        notifyCrossViewSync();
      } catch (error) {
        console.error('Error creating book in Supabase:', error);
      }
    }
  };

  const handleUpdateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditingBook || !session) return;

    const trimmedName = editBookName.trim();
    if (!trimmedName) {
      setBookEditError('Please enter a book name.');
      return;
    }

    // Prevent renaming to an already-existing cashbook name (case-insensitive)
    const duplicateBook = books.find(
      (b) => b.id !== isEditingBook && (b.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateBook) {
      vibrate(30);
      setBookEditError(`A cashbook named "${trimmedName}" already exists. Please choose a different name.`);
      return;
    }

    setBookEditError(null);
    const savedId = isEditingBook;

    if (supabase) {
      try {
        const { error } = await supabase
          .from('cashbooks')
          .update({ name: trimmedName })
          .eq('id', isEditingBook);
        if (error) throw error;
        cachedCashbooks = null;
        notifyCrossViewSync();
      } catch (error) {
        console.error('Error updating book in Supabase:', error);
      }
    }

    setBooks(prev => prev.map(b => b.id === savedId ? { ...b, name: trimmedName } : b));
    setIsEditingBook(null);
    setEditBookName('');

    setJustEditedBookId(savedId);
    setTimeout(() => {
      setJustEditedBookId(null);
    }, 2000);
  };

  const handleAskAi = async () => {
    if (!helpQuery.trim()) return;
    setIsHelpLoading(true);
    setHelpResponse('');
    
    try {
      const res = await fetch("/api/gemini/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: helpQuery }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error ${res.status}`);
      }

      const data = await res.json();
      setHelpResponse(data.text || "I'm sorry, I couldn't generate a response.");
    } catch (err: any) {
      console.error('Error asking AI:', err);
      setHelpResponse(err.message || "Sorry, I encountered an error while processing your request.");
    } finally {
      setIsHelpLoading(false);
    }
  };

  const handleDeleteBook = (id: string) => {
    vibrate(50);
    if (!session) return;

    const bookToDeleteObj = books.find(b => b.id === id);
    const originalIndex = books.findIndex(b => b.id === id);
    if (!bookToDeleteObj) return;

    // Immediately mark as pending deletion so background sync won't resurrect it
    pendingDeletedBookIdsRef.current.add(id);

    // Immediately remove from visible React state
    setBooks(prevBooks => prevBooks.filter(b => b.id !== id));

    // Immediately update memory cache
    if (cachedCashbooks) {
      cachedCashbooks = cachedCashbooks.filter((b: any) => b.id !== id);
    }

    // Immediately update localStorage
    try {
      const savedBooks = localStorage.getItem(`cashbooks_${session.user.id}`);
      if (savedBooks) {
        const parsed = JSON.parse(savedBooks);
        if (Array.isArray(parsed)) {
          localStorage.setItem(
            `cashbooks_${session.user.id}`,
            JSON.stringify(parsed.filter((b: any) => b.id !== id))
          );
        }
      }
    } catch (e) {
      console.warn('Failed to update localStorage on delete:', e);
    }

    // Dismiss any confirmation modal
    setDeleteConfirmId(null);
    setDeleteConfirmed(false);

    // If active book was this book, navigate to cashbooks
    if (activeBookId === id) {
      handleSelectBook(null);
    }

    // Trigger immediate undoable toast
    handleStartUndoableDelete({
      type: 'book',
      data: {
        book: bookToDeleteObj,
        cachedEntries: entriesCache.get(id) || []
      },
      originalIndex
    });
  };

  const confirmDeleteBook = async () => {
    if (deleteConfirmId && session) {
      const id = deleteConfirmId;
      handleDeleteBook(id);
    }
  };

  const handleBulkDeleteBooks = async () => {
    if (selectedBooks.size === 0 || !session) return;

    const booksToDelete = Array.from(selectedBooks).map(id => {
      const book = books.find(b => b.id === id);
      return {
        book,
        cachedEntries: entriesCache.get(id) || []
      };
    }).filter(item => item.book !== undefined);

    const originalIndexes = Array.from(selectedBooks).map(id => {
      return books.findIndex(b => b.id === id);
    });

    const idsSet = new Set(selectedBooks);
    idsSet.forEach(id => pendingDeletedBookIdsRef.current.add(id));

    if (cachedCashbooks) {
      cachedCashbooks = cachedCashbooks.filter((b: any) => !idsSet.has(b.id));
    }

    setBooks(prev => prev.filter(b => !idsSet.has(b.id)));
    setSelectedBooks(new Set());
    setShowBulkDeleteConfirm(false);

    handleStartUndoableDelete({
      type: 'bulk_books',
      data: booksToDelete,
      originalIndexes
    });
  };

  const uploadSingleImageInBackground = async (blobUrl: string, transactionId: string, folderName: string) => {
    const file = imageFilesRef.current[blobUrl];
    if (!file) {
      console.warn('[BackgroundUpload] No file found in registry for blobUrl:', blobUrl);
      return;
    }

    setUploadStatuses(prev => ({
      ...prev,
      [blobUrl]: { status: 'uploading' }
    }));

    try {
      // 1. Compress image in background
      console.log('[BackgroundUpload] Compressing image...', file.name);
      const isImage = file.type && file.type.startsWith('image/');
      const isPdfPage = pdfExtractedFilesRef.current.has(file);
      let processedFile: File;

      if (isImage && !isPdfPage) {
        const prepared = await compressImage(file);
        processedFile = prepared === file
          ? file
          : new File([prepared], file.name || 'attachment.jpg', { type: prepared.type || file.type || 'image/jpeg' });
      } else {
        processedFile = file;
      }

      // 2. Upload to Cloudinary
      console.log('[BackgroundUpload] Uploading compressed file to Cloudinary...', file.name);
      const cloudUrl = await uploadToCloudinary(processedFile, folderName);
      console.log('[BackgroundUpload] Upload completed successfully:', cloudUrl);

      // 3. Save into Supabase 'attachments' table permanently
      if (supabase && session) {
        const validatedUrl = await validateAndResolveCloudinaryUrl(cloudUrl, session.user);
        console.log('[BackgroundUpload] Saving attachment metadata to database...', { transactionId, file_url: validatedUrl });
        const { error: insertError } = await supabase
          .from('attachments')
          .insert([{
            entry_id: transactionId,
            user_id: session.user.id,
            file_url: validatedUrl,
            file_name: file.name || 'manual_upload',
            file_type: 'image'
          }]);
        if (insertError) throw insertError;
      }

      // 4. Update local transaction images list: replace local blob URL with permanent Cloudinary URL
      setBooks(prevBooks => prevBooks.map(b => {
        if (b.id !== activeBookId) return b;
        return {
          ...b,
          transactions: b.transactions.map(t => {
            if (t.id !== transactionId) return t;
            const updatedImages = (t.images || []).map(img => img === blobUrl ? cloudUrl : img);
            
            // Also update attachmentCache permanently so that subsequent fetch revalidation gets correct Cloudinary URL
            const cacheAtt = attachmentCache.get(transactionId);
            attachmentCache.set(transactionId, {
              images: cacheAtt ? cacheAtt.images.map(img => img === blobUrl ? cloudUrl : img) : updatedImages,
              isAi: cacheAtt ? cacheAtt.isAi : false
            });

            return {
              ...t,
              images: updatedImages
            };
          })
        };
      }));

      // Update status to success
      setUploadStatuses(prev => ({
        ...prev,
        [blobUrl]: { status: 'success' }
      }));

      // Clean up the URL object reference
      try {
        URL.revokeObjectURL(blobUrl);
      } catch (err) {}
      delete imageFilesRef.current[blobUrl];

    } catch (err: any) {
      console.error('[BackgroundUpload] Failed to process background upload:', err);
      setUploadStatuses(prev => ({
        ...prev,
        [blobUrl]: { status: 'failed', error: err.message || 'Upload failed' }
      }));
    }
  };

  const handleRetryUpload = async (blobUrl: string, transactionId: string) => {
    const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);
    uploadSingleImageInBackground(blobUrl, transactionId, cloudinaryFolder);
  };

  const handleAddTransaction = async (
    e?: React.FormEvent,
    bypassDuplicateCheck: boolean = false,
    confirmedLayoutOverride?: 'split' | 'merge'
  ) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!activeBookId || !showForm || !session) return;

    // Rule: Amount and Details are mandatory fields
    const errors: { amount?: string; description?: string } = {};
    const amountNum = parseFloat(amount);

    if (!amount || isNaN(amountNum) || amountNum <= 0) {
      errors.amount = 'Amount is required and must be greater than 0';
    }

    if (!description || description.trim() === '') {
      errors.description = 'Details are required';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      if (isTourOpen && (showForm === 'in' || showForm === 'out')) {
        if (errors.amount) {
          setTourStepId('form-amount');
          setTourFeedback('Amount (*) is mandatory! Please enter an amount greater than 0 first.');
        } else if (errors.description) {
          setTourStepId('form-details');
          setTourFeedback('Details (*) is mandatory! Please enter a short remark before saving.');
        }
      }
      if (errors.amount) {
        amountInputRef.current?.focus();
      } else if (errors.description) {
        descriptionInputRef.current?.focus();
      }
      return;
    }

    setFormErrors({});

    const effectiveImageLayout: 'split' | 'merge' = confirmedLayoutOverride || imageLayout;

    // Warning popup only if 2+ images are attached and user has NOT selected Merge layout (and hasn't already confirmed via popup)
    if (selectedImages.length >= 2 && effectiveImageLayout !== 'merge' && !imageLayoutConfirmed && !confirmedLayoutOverride) {
      setShowImageWarningModal(true);
      return;
    }

    const finalCategory = category === 'Custom' ? customCategory : category;
    const finalMode = mode === 'Custom' ? customMode : mode;
    const dateObj = parseISTDateTimeLocal(transactionDate);

    // Duplicate Entry Detection:
    // When date (same IST calendar day), amount, and details match an existing transaction in the active cashbook
    if (!bypassDuplicateCheck && activeBook) {
      const isEdit = !!editingTransaction;
      const cleanDesc = description.trim().toLowerCase();
      const targetDateKey = getISTDateKey(dateObj);

      const matchingEntry = (activeBook.transactions || []).find(t => {
        // Exclude self if editing
        if (isEdit && editingTransaction && t.id === editingTransaction.id) {
          return false;
        }

        // Amount matching (numeric equality)
        const amountMatches = Math.abs(Number(t.amount) - amountNum) < 0.001;
        if (!amountMatches) return false;

        // Details / Description matching (case-insensitive & trimmed)
        const descMatches = (t.description || '').trim().toLowerCase() === cleanDesc;
        if (!descMatches) return false;

        // Date matching (same IST calendar day: YYYY-MM-DD)
        const tDate = t.date instanceof Date ? t.date : new Date(t.date);
        if (isNaN(tDate.getTime())) return false;
        return getISTDateKey(tDate) === targetDateKey;
      });

      if (matchingEntry) {
        vibrate([40, 60, 40]);
        setDuplicateWarning({
          isOpen: true,
          existingTransaction: matchingEntry,
          newTransactionData: {
            amount: amountNum,
            type: showForm,
            description: description.trim(),
            category: finalCategory || 'General',
            mode: finalMode,
            date: dateObj
          }
        });
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);

    const isEdit = !!editingTransaction;
    const tempId = isEdit ? editingTransaction.id : safeUUID();
    const effectiveFormType = showForm;
    const initialImages = [...selectedImages];
    const newBlobs = selectedImages.filter(img => img.startsWith('blob:'));
    const hasAttachments = newBlobs.length > 0;

    // Build optimistic transaction with immediate local images
    const optimisticTransaction: Transaction = {
      id: tempId,
      amount: amountNum,
      type: effectiveFormType,
      description: description,
      category: finalCategory || 'General',
      mode: finalMode,
      date: dateObj,
      images: initialImages,
      imageLayout: effectiveImageLayout,
      source: isEdit ? (editingTransaction.source || 'Manual') : 'Manual'
    };

    // Immediately close modal & reset form fields without clearing user's active filters
    setShowForm(null);
    resetForm();
    setIsSubmitting(false);

    // Apply to books state INSTANTLY - zero lag for user
    if (isEdit) {
      // Immediately update attachmentCache, local order registry, and entriesCache so instant PDF exports reflect the new side/order
      const existingCache = attachmentCache.get(tempId);
      attachmentCache.set(tempId, { images: initialImages, isAi: existingCache ? existingCache.isAi : false });
      saveLocalAttachmentOrder(tempId, initialImages);
      persistAttachmentCacheToStorage();
      const currCachedEdit = entriesCache.get(activeBookId);
      if (currCachedEdit) {
        entriesCache.set(activeBookId, currCachedEdit.map(t => t.id === tempId ? {
          ...t,
          amount: amountNum,
          type: effectiveFormType,
          description: description,
          category: finalCategory || 'General',
          mode: finalMode,
          date: dateObj,
          image_layout: effectiveImageLayout,
          images: initialImages
        } : t));
      }
      setBooks(prevBooks => prevBooks.map(b =>
        b.id === activeBookId
          ? { ...b, transactions: b.transactions.map(t => t.id === tempId ? optimisticTransaction : t) }
          : b
      ));
    } else {
      inFlightOptimisticEntryIds.add(tempId);
      setBooks(prevBooks => prevBooks.map(b =>
        b.id === activeBookId
          ? { ...b, transactions: [optimisticTransaction, ...b.transactions] }
          : b
      ));
      const currCached = entriesCache.get(activeBookId) || [];
      entriesCache.set(activeBookId, [{
        id: tempId,
        amount: amountNum,
        type: effectiveFormType,
        description: description,
        category: finalCategory || 'General',
        mode: finalMode,
        date: dateObj,
        image_layout: effectiveImageLayout,
        user_id: session.user.id,
        cashbook_id: activeBookId,
        source: 'Manual'
      }, ...currCached]);
    }

    notifyCrossViewSync(activeBookId);

    // Trigger instant visual feedback and toast confirmation so user knows entry is added
    setEntrySuccessToast({
      message: isEdit ? 'Entry updated successfully!' : 'Entry added successfully!',
      type: effectiveFormType,
      amount: amountNum
    });
    setTimeout(() => {
      setEntrySuccessToast(null);
    }, 3500);

    setJustEditedTransactionId(tempId);
    setTimeout(() => {
      document.getElementById(`entry-${tempId}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
    setTimeout(() => {
      setJustEditedTransactionId(null);
    }, 3000);

    // Mark image blobs as syncing in background so inline "Syncing to cloud..." shows
    if (newBlobs.length > 0) {
      newBlobs.forEach(blob => {
        setUploadStatuses(prev => ({
          ...prev,
          [blob]: { status: 'uploading', progress: 10 }
        }));
      });
    }

    // Keep progress modal closed (zero intrusive screens)
    setTxProgressModal(prev => ({ ...prev, isOpen: false }));

    try {
      const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);

      if (isEdit && editingTransaction) {
        console.log('[handleAddTransaction] Premium Edit Mode for ID:', editingTransaction.id);
        const editId = editingTransaction.id;

        // Step 1: Validate changes completed
        setTxProgressModal(prev => ({
          ...prev,
          progress: hasAttachments ? 30 : 50,
          currentStepMessage: hasAttachments ? 'Compressing image...' : 'Updating transaction in database...',
          steps: prev.steps.map(s => {
            if (s.id === 'validate') return { ...s, status: 'completed' };
            if (hasAttachments && s.id === 'compress') return { ...s, status: 'active' };
            if (!hasAttachments && s.id === 'save') return { ...s, status: 'active' };
            return s;
          })
        }));

        let uploadedUrls: { blobUrl: string; cloudUrl: string; isSuccess?: boolean }[] = [];

        if (hasAttachments) {
          // Step 2: Concurrently compress all new images in parallel
          const compressedFiles = (await Promise.all(
            newBlobs.map(async (blobUrl, i) => {
              const file = imageFilesRef.current[blobUrl];
              if (!file) return null;
              const isImage = file.type && file.type.startsWith('image/');
              const isPdfPage = pdfExtractedFilesRef.current.has(file);
              let processedFile: File;
              if (isImage && !isPdfPage) {
                const prepared = await compressImage(file);
                processedFile = prepared === file
                  ? file
                  : new File([prepared], file.name || `attachment_${i}.jpg`, { type: prepared.type || file.type || 'image/jpeg' });
              } else {
                processedFile = file;
              }
              return { blobUrl, file: processedFile, name: file.name || 'attachment' };
            })
          )).filter(Boolean) as { blobUrl: string; file: File; name: string }[];

          // Step 3: Real Upload with parallel concurrency
          setTxProgressModal(prev => ({
            ...prev,
            progress: 40,
            currentStepMessage: 'Uploading to TrackBook Cloud...',
            steps: prev.steps.map(s => {
              if (s.id === 'compress') return { ...s, status: 'completed' };
              if (s.id === 'upload') return { ...s, status: 'active' };
              return s;
            })
          }));

          const blobPcts: Record<string, number> = {};
          const updateEditProgress = () => {
            const totalPct = Object.values(blobPcts).reduce((a, b) => a + b, 0);
            const overallPct = Math.round(totalPct / Math.max(1, compressedFiles.length));
            const mapped = Math.round(40 + (overallPct * 0.5));
            setTxProgressModal(p => ({
              ...p,
              progress: Math.min(90, Math.max(40, mapped)),
              currentStepMessage: `Uploading attachment... (${overallPct}%)`
            }));
          };

          const uploadPromises = compressedFiles.map(async (item) => {
            blobPcts[item.blobUrl] = preUploadedCloudUrlsRef.current[item.blobUrl]
              ? 100
              : (preUploadProgressRef.current[item.blobUrl] || 0);
            updateEditProgress();

            try {
              let cloudUrl = preUploadedCloudUrlsRef.current[item.blobUrl] || '';
              if (!cloudUrl && preUploadPromisesRef.current[item.blobUrl]) {
                preUploadListenersRef.current[item.blobUrl] = (pct) => {
                  blobPcts[item.blobUrl] = pct;
                  updateEditProgress();
                };
                const preResult = await preUploadPromisesRef.current[item.blobUrl];
                delete preUploadListenersRef.current[item.blobUrl];
                if (preResult) {
                  cloudUrl = preResult;
                }
              }

              if (!cloudUrl) {
                cloudUrl = await uploadToCloudinary(item.file, cloudinaryFolder, (uploadPct) => {
                  blobPcts[item.blobUrl] = uploadPct;
                  updateEditProgress();
                });
                preUploadedCloudUrlsRef.current[item.blobUrl] = cloudUrl;
              }

              blobPcts[item.blobUrl] = 100;
              updateEditProgress();

              // Mark success immediately and keep blob URL valid for instant preview!
              setUploadStatuses(prev => ({
                ...prev,
                [item.blobUrl]: { status: 'success', progress: 100 }
              }));

              return { blobUrl: item.blobUrl, cloudUrl, fileName: item.name, isSuccess: true };
            } catch (err: any) {
              delete preUploadListenersRef.current[item.blobUrl];
              console.warn('[EditAttachment] Notice: Cloud upload timed out or failed, falling back to local preview:', err.message);
              setUploadStatuses(prev => ({
                ...prev,
                [item.blobUrl]: { status: 'failed', error: err.message || 'Upload timed out. Tap retry.' }
              }));
              return { blobUrl: item.blobUrl, cloudUrl: item.blobUrl, fileName: item.name, isSuccess: false };
            }
          });

          uploadedUrls = await Promise.all(uploadPromises);

          setTxProgressModal(prev => ({
            ...prev,
            progress: 90,
            currentStepMessage: 'Updating transaction...',
            steps: prev.steps.map(s => {
              if (s.id === 'upload') return { ...s, status: 'completed' };
              if (s.id === 'save') return { ...s, status: 'active' };
              return s;
            })
          }));
        }

        // Map final images
        const finalImages = selectedImages.map(img => {
          const found = uploadedUrls.find(u => u.blobUrl === img);
          return found ? found.cloudUrl : img;
        });

        const updatedTransaction: Transaction = {
          ...editingTransaction,
          amount: amountNum,
          type: effectiveFormType,
          description: description,
          category: finalCategory || 'General',
          mode: finalMode,
          date: dateObj,
          images: finalImages,
          imageLayout: effectiveImageLayout
        };

        // Step 4: Update Supabase entries table
        if (supabase) {
          const payload: any = {
            amount: amountNum,
            type: effectiveFormType,
            description: description,
            category: finalCategory || 'General',
            mode: finalMode,
            date: safeToISOString(dateObj)
          };

          const { error: entryError } = await supabase
            .from('entries')
            .update({ ...payload, image_layout: effectiveImageLayout })
            .eq('id', editId);

          if (entryError) {
            if (entryError.code === '42703' || entryError.message?.includes('column "image_layout" does not exist')) {
              await supabase.from('entries').update(payload).eq('id', editId);
            } else {
              throw entryError;
            }
          }

          // Safely sync additions, removals, AND exact user-chosen left/right order in Supabase
          const uploadedMeta = new Map<string, string>();
          uploadedUrls.forEach((u: any) => {
            if (u.isSuccess && u.cloudUrl && !u.cloudUrl.startsWith('blob:')) {
              uploadedMeta.set(u.cloudUrl, u.fileName || 'attachment');
            }
          });
          const syncRes = await syncEntryAttachmentOrderToSupabase(editId, session.user.id, finalImages, uploadedMeta);
          attachmentCache.set(editId, { images: finalImages, isAi: syncRes.isAi });
        } else {
          const existingCache = attachmentCache.get(editId);
          attachmentCache.set(editId, { images: finalImages, isAi: existingCache ? existingCache.isAi : false });
        }

        // Update local caches and immediately persist to localStorage
        saveLocalAttachmentOrder(editId, finalImages);
        persistAttachmentCacheToStorage();
        const currCached = entriesCache.get(activeBookId);
        if (currCached) {
          entriesCache.set(activeBookId, currCached.map(t => t.id === editId ? {
            ...t,
            amount: amountNum,
            type: effectiveFormType,
            description: description,
            category: finalCategory || 'General',
            mode: finalMode,
            date: dateObj,
            image_layout: effectiveImageLayout,
            images: finalImages
          } : t));
        }

        setBooks(prevBooks => prevBooks.map(b =>
          b.id === activeBookId
            ? {
                ...b,
                transactions: b.transactions.map(t => t.id === editId ? updatedTransaction : t)
              }
            : b
        ));

        // Highlight newly edited transaction
        setTimeout(() => {
          setJustEditedTransactionId(editId);
          document.getElementById(`entry-${editId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => {
            setJustEditedTransactionId(null);
          }, 2500);
        }, 100);

      } else {
        // CREATE NEW ENTRY (Reusing outer tempId that was stored in optimisticTransaction)
        console.log('[handleAddTransaction] Premium Create Mode for ID:', tempId);

        // Step 1: Preparing entry
        setTxProgressModal(prev => ({
          ...prev,
          progress: hasAttachments ? 30 : 40,
          currentStepMessage: hasAttachments ? 'Compressing image...' : 'Saving transaction...',
          steps: prev.steps.map(s => {
            if (s.id === 'prepare') return { ...s, status: 'completed' };
            if (hasAttachments && s.id === 'compress') return { ...s, status: 'active' };
            if (!hasAttachments && s.id === 'save') return { ...s, status: 'active' };
            return s;
          })
        }));

        let uploadedUrls: { blobUrl: string; cloudUrl: string; fileName: string; isSuccess?: boolean }[] = [];

        if (hasAttachments) {
          // Step 2: Concurrently compress all new images in parallel
          const compressedFiles = (await Promise.all(
            newBlobs.map(async (blobUrl, i) => {
              const file = imageFilesRef.current[blobUrl];
              if (!file) return null;
              const isImage = file.type && file.type.startsWith('image/');
              const isPdfPage = pdfExtractedFilesRef.current.has(file);
              let processedFile: File;
              if (isImage && !isPdfPage) {
                const prepared = await compressImage(file);
                processedFile = prepared === file
                  ? file
                  : new File([prepared], file.name || `receipt_${i}.jpg`, { type: prepared.type || file.type || 'image/jpeg' });
              } else {
                processedFile = file;
              }
              return { blobUrl, file: processedFile, name: file.name || 'receipt' };
            })
          )).filter(Boolean) as { blobUrl: string; file: File; name: string }[];

          // Step 3: Real Upload with parallel concurrency
          setTxProgressModal(prev => ({
            ...prev,
            progress: 40,
            currentStepMessage: 'Uploading to TrackBook Cloud...',
            steps: prev.steps.map(s => {
              if (s.id === 'compress') return { ...s, status: 'completed' };
              if (s.id === 'upload') return { ...s, status: 'active' };
              return s;
            })
          }));

          const blobPcts: Record<string, number> = {};
          const updateCreateProgress = () => {
            const totalPct = Object.values(blobPcts).reduce((a, b) => a + b, 0);
            const overallPct = Math.round(totalPct / Math.max(1, compressedFiles.length));
            const mapped = Math.round(40 + (overallPct * 0.5));
            setTxProgressModal(p => ({
              ...p,
              progress: Math.min(90, Math.max(40, mapped)),
              currentStepMessage: `Uploading attachment... (${overallPct}%)`
            }));
          };

          const uploadPromises = compressedFiles.map(async (item) => {
            blobPcts[item.blobUrl] = preUploadedCloudUrlsRef.current[item.blobUrl]
              ? 100
              : (preUploadProgressRef.current[item.blobUrl] || 0);
            updateCreateProgress();

            try {
              let cloudUrl = preUploadedCloudUrlsRef.current[item.blobUrl] || '';
              if (!cloudUrl && preUploadPromisesRef.current[item.blobUrl]) {
                preUploadListenersRef.current[item.blobUrl] = (pct) => {
                  blobPcts[item.blobUrl] = pct;
                  updateCreateProgress();
                };
                const preResult = await preUploadPromisesRef.current[item.blobUrl];
                delete preUploadListenersRef.current[item.blobUrl];
                if (preResult) {
                  cloudUrl = preResult;
                }
              }

              if (!cloudUrl) {
                cloudUrl = await uploadToCloudinary(item.file, cloudinaryFolder, (uploadPct) => {
                  blobPcts[item.blobUrl] = uploadPct;
                  updateCreateProgress();
                });
                preUploadedCloudUrlsRef.current[item.blobUrl] = cloudUrl;
              }

              blobPcts[item.blobUrl] = 100;
              updateCreateProgress();

              // Mark success immediately and keep blob URL valid for instant preview!
              setUploadStatuses(prev => ({
                ...prev,
                [item.blobUrl]: { status: 'success', progress: 100 }
              }));

              return { blobUrl: item.blobUrl, cloudUrl, fileName: item.name, isSuccess: true };
            } catch (err: any) {
              delete preUploadListenersRef.current[item.blobUrl];
              console.warn('[CreateAttachment] Notice: Cloud upload timed out or failed, falling back to local preview:', err.message);
              setUploadStatuses(prev => ({
                ...prev,
                [item.blobUrl]: { status: 'failed', error: err.message || 'Upload timed out. Tap retry.' }
              }));
              return { blobUrl: item.blobUrl, cloudUrl: item.blobUrl, fileName: item.name, isSuccess: false };
            }
          });

          uploadedUrls = await Promise.all(uploadPromises);

          setTxProgressModal(prev => ({
            ...prev,
            progress: 92,
            currentStepMessage: 'Saving transaction...',
            steps: prev.steps.map(s => {
              if (s.id === 'upload') return { ...s, status: 'completed' };
              if (s.id === 'save') return { ...s, status: 'active' };
              return s;
            })
          }));
        }

        // Map final images with permanent Cloudinary URLs (or keep local blob preview if upload was delayed)
        const finalImages = selectedImages.map(img => {
          const found = uploadedUrls.find(u => u.blobUrl === img);
          return found ? found.cloudUrl : img;
        });

        // Step 4: Save transaction to Supabase
        if (supabase) {
          const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;
          const payload: any = {
            id: tempId,
            cashbook_id: activeBookId,
            user_id: session.user.id,
            user_name: effectiveUserName,
            amount: amountNum,
            type: effectiveFormType,
            description: description,
            category: finalCategory || 'General',
            mode: finalMode,
            date: safeToISOString(dateObj)
          };

          let entryError: any = null;
          const firstTry = await supabase.from('entries').insert([{ ...payload, image_layout: effectiveImageLayout }]);
          entryError = firstTry.error;

          if (entryError && (entryError.code === '42703' || entryError.message?.toLowerCase().includes('column'))) {
            const secondTry = await supabase.from('entries').insert([payload]);
            entryError = secondTry.error;

            if (entryError && (entryError.code === '42703' || entryError.message?.toLowerCase().includes('column'))) {
              const minPayload = { ...payload };
              delete minPayload.user_name;
              const thirdTry = await supabase.from('entries').insert([minPayload]);
              entryError = thirdTry.error;
            }
          }

          if (entryError) {
            console.error('[handleAddTransaction] Supabase insert notice:', entryError);
          }

          // Save successfully uploaded cloud attachments into attachments table in exact finalImages order
          const successfulMap = new Map<string, { cloudUrl: string; fileName: string }>();
          uploadedUrls.forEach(item => {
            if (item.isSuccess && !item.cloudUrl.startsWith('blob:')) {
              successfulMap.set(item.cloudUrl, { cloudUrl: item.cloudUrl, fileName: item.fileName });
            }
          });
          const orderedSuccessful = finalImages
            .map(url => successfulMap.get(url))
            .filter(Boolean) as { cloudUrl: string; fileName: string }[];

          if (orderedSuccessful.length > 0) {
            const baseMs = Date.now() - orderedSuccessful.length * 1000;
            const attachmentInserts = orderedSuccessful.map((item, idx) => ({
              entry_id: tempId,
              user_id: session.user.id,
              file_url: item.cloudUrl,
              file_name: item.fileName,
              file_type: 'image',
              created_at: new Date(baseMs + idx * 1000).toISOString()
            }));
            const { error: attInsertErr } = await supabase.from('attachments').insert(attachmentInserts);
            if (attInsertErr && (attInsertErr.code === '42703' || attInsertErr.message?.includes('created_at'))) {
              const fallbackInserts = attachmentInserts.map(({ created_at: _omit, ...rest }) => rest);
              await supabase.from('attachments').insert(fallbackInserts);
            }
          }
        }

        // Update local state and caches with permanent cloud URLs
        const newTransaction: Transaction = {
          id: tempId,
          amount: amountNum,
          type: effectiveFormType,
          description: description,
          category: finalCategory || 'General',
          mode: finalMode,
          date: dateObj,
          images: finalImages,
          imageLayout: effectiveImageLayout,
          source: 'Manual'
        };

        attachmentCache.set(tempId, { images: finalImages, isAi: false });
        saveLocalAttachmentOrder(tempId, finalImages);
        persistAttachmentCacheToStorage();

        const currCached = entriesCache.get(activeBookId) || [];
        entriesCache.set(activeBookId, currCached.map(t => t.id === tempId ? {
          ...t,
          amount: amountNum,
          type: effectiveFormType,
          description: description,
          category: finalCategory || 'General',
          mode: finalMode,
          date: dateObj,
          image_layout: effectiveImageLayout,
          images: finalImages
        } : t));

        setBooks(prevBooks => prevBooks.map(b =>
          b.id === activeBookId
            ? { ...b, transactions: b.transactions.map(t => t.id === tempId ? newTransaction : t) }
            : b
        ));

        // Highlight newly created entry
        setTimeout(() => {
          setJustEditedTransactionId(tempId);
          document.getElementById(`entry-${tempId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => {
            setJustEditedTransactionId(null);
          }, 2500);
        }, 100);

        // Advance live interactive Spotlight Tour automatically after recording a real entry
        if (isTourOpen) {
          window.setTimeout(() => {
            if (effectiveFormType === 'in') {
              setTourStepId('cash-out-btn');
              setTourFeedback('Cash In saved! Now tap Cash Out to log an expense.');
            } else {
              setTourStepId('ai-upload-btn');
              setTourFeedback('Expense saved & Net Balance updated! Next, tap AI Upload.');
            }
          }, 300);
        }
      }
    } catch (error: any) {
      console.error('[handleAddTransaction] Error in transaction flow:', error);
      setIsSubmitting(false);
      if (newBlobs.length > 0) {
        newBlobs.forEach(blob => {
          setUploadStatuses(prev => {
            if (prev[blob]?.status === 'uploading') {
              return { ...prev, [blob]: { status: 'failed', error: error?.message || 'Upload failed' } };
            }
            return prev;
          });
        });
      }
    } finally {
      inFlightOptimisticEntryIds.delete(tempId);
      notifyCrossViewSync(activeBookId);
    }
  };

  const handleDeleteTransaction = (id: string) => {
    vibrate(50);
    setTransactionToDelete(id);
    setDeleteConfirmed(false);
  };

  const confirmDeleteTransaction = async () => {
    if (!activeBookId || !transactionToDelete || !session) return;

    const idToDelete = transactionToDelete;

    // Get the transaction object to back up before deleting from local state
    const activeBook = books.find(b => b.id === activeBookId);
    const transactionObj = activeBook?.transactions.find(t => t.id === idToDelete);
    const originalIndex = activeBook?.transactions.findIndex(t => t.id === idToDelete);

    if (transactionObj) {
      await handleStartUndoableDelete({
        type: 'transaction',
        data: transactionObj,
        originalIndex,
        parentBookId: activeBookId
      });
    }

    // Close the confirmation modal to keep UI responsive
    setTransactionToDelete(null);

    // Trigger delete animation
    setAnimatingDeleteId(idToDelete);

    // Wait for the animation (300ms)
    await new Promise(resolve => setTimeout(resolve, 300));

    // Synchronize entries cache for the active book
    const currCached = entriesCache.get(activeBookId);
    if (currCached) {
      entriesCache.set(activeBookId, currCached.filter(t => t.id !== idToDelete));
    }

    setBooks(books.map(b => 
      b.id === activeBookId 
        ? { ...b, transactions: b.transactions.filter(t => t.id !== idToDelete) }
        : b
    ));
    setSelectedTransactions(prev => {
      const next = new Set(prev);
      next.delete(idToDelete);
      return next;
    });
    setAnimatingDeleteId(null);
  };

  const handleBulkDelete = async () => {
    if (!activeBookId || selectedTransactions.size === 0 || !session) return;

    // Get transactions list to back up before deleting from local state
    const activeBook = books.find(b => b.id === activeBookId);
    if (!activeBook) return;

    const txsToDelete = Array.from(selectedTransactions).map(id => {
      return activeBook.transactions.find(t => t.id === id);
    }).filter(t => t !== undefined);

    const originalIndexes = Array.from(selectedTransactions).map(id => {
      return activeBook.transactions.findIndex(t => t.id === id);
    });

    await handleStartUndoableDelete({
      type: 'bulk_transactions',
      data: txsToDelete,
      originalIndexes,
      parentBookId: activeBookId
    });

    // Local filter and state updates
    const idsSet = new Set(selectedTransactions);
    const currCached = entriesCache.get(activeBookId);
    if (currCached) {
      entriesCache.set(activeBookId, currCached.filter(t => !idsSet.has(t.id)));
    }

    setBooks(books.map(b => 
      b.id === activeBookId 
        ? { ...b, transactions: b.transactions.filter(t => !idsSet.has(t.id)) }
        : b
    ));

    setSelectedTransactions(new Set());
    setShowBulkTransactionDeleteConfirm(false);
  };

  const handleEditTransaction = (t: Transaction) => {
    setEditingTransaction(t);
    setShowForm(t.type);
    setAmount(t.amount.toString());
    setDescription(t.description);
    setCategory(CATEGORIES.includes(t.category) ? t.category : 'Custom');
    if (!CATEGORIES.includes(t.category)) setCustomCategory(t.category);
    setMode(MODES.includes(t.mode) ? t.mode : 'Custom');
    if (!MODES.includes(t.mode)) setCustomMode(t.mode);
    setTransactionDate(safeToDateTimeLocal(t.date));
    setSelectedImages([...(t.images || [])]);
    setImageLayout(t.imageLayout || 'split');
  };

  const toggleSelectTransaction = (id: string) => {
    setSelectedTransactions(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedTransactions.size === filteredTransactions.length) {
      setSelectedTransactions(new Set());
    } else {
      setSelectedTransactions(new Set(filteredTransactions.map(t => t.id)));
    }
  };

  const generateShareCode = () => {
    const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let result = '';
    for (let i = 0; i < 5; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `TBK-${result}`;
  };

  const handleCopy = () => {
    if (generatedCode) {
      navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleGenerateShareCode = async (withNameParam?: boolean | React.MouseEvent) => {
    const withName = typeof withNameParam === 'boolean' ? withNameParam : true;
    if (selectedList.length === 0 || !session) return;
    if (isGenerating) return; // Atomic loading lock protection
    setIsGenerating(true);
    setShareError('');
    setRestoredMessage('');
    try {
      const nowIso = new Date().toISOString();
      const ids = selectedList.map(t => t.id).filter(Boolean);
      const baseSignature = generateEntriesSignature(ids);
      const signature = `${baseSignature}_${withName ? 'named' : 'anon'}`;

      const rowMatchesPreference = (row: any) => {
        if (!Array.isArray(row?.entries_json) || row.entries_json.length === 0) return false;
        const firstEntry = row.entries_json[0];
        const rowIsAnon = firstEntry?.is_anonymous === true || (!firstEntry?.author_name && !firstEntry?.user_name);
        return rowIsAnon === !withName;
      };

      // Run cleanup on expired entries first
      try {
        await supabase
          .from('shared_entries')
          .delete()
          .lt('expires_at', nowIso);
      } catch (cleanErr) {
        console.warn('Error during pre-share expired cleanup:', cleanErr);
      }

      console.log('[ShareCode] Checking for existing active share session...');
      let existingActiveSession: any = null;

      try {
        // Try to query directly with entries_signature and cashbook_id
        const { data: primaryData, error: primaryErr } = await supabase
          .from('shared_entries')
          .select('share_code, expires_at, entries_json')
          .eq('created_by', session.user.id)
          .eq('cashbook_id', activeBookId)
          .eq('entries_signature', signature)
          .gt('expires_at', nowIso);

        if (!primaryErr && primaryData && primaryData.length > 0) {
          const matchedRow = primaryData.find(rowMatchesPreference);
          if (matchedRow) {
            existingActiveSession = matchedRow;
            console.log('[ShareCode] Primary matching session found:', existingActiveSession.share_code);
          }
        } else if (primaryErr && (primaryErr.code === '42703' || primaryErr.message?.includes('column') || primaryErr.message?.includes('does not exist'))) {
          console.warn('[ShareCode] entries_signature column missing on select, using client-side fallback matching...');
          // Fallback querying user's active codes of this cashbook
          const { data: fallbackData, error: fallbackErr } = await supabase
            .from('shared_entries')
            .select('share_code, expires_at, entries_json')
            .eq('created_by', session.user.id)
            .gt('expires_at', nowIso);

          if (!fallbackErr && fallbackData) {
            existingActiveSession = fallbackData.find((row: any) => {
              if (!Array.isArray(row.entries_json)) return false;
              const rowIds = row.entries_json.map((e: any) => e.id).filter(Boolean);
              return generateEntriesSignature(rowIds) === baseSignature && rowMatchesPreference(row);
            });
          }
        }
      } catch (err) {
        console.warn('[ShareCode] Error during direct session checking:', err);
      }

      if (existingActiveSession) {
        const reusedCode = existingActiveSession.share_code;
        const expiryTime = new Date(existingActiveSession.expires_at).getTime();
        setGeneratedCode(reusedCode);
        setShareExpiryTime(expiryTime);
        
        setRestoredMessage("Previous active share session restored");
        setTimeout(() => setRestoredMessage(''), 3000);

        if (activeBookId) {
          localStorage.setItem(`trackbook_share_session_${activeBookId}`, JSON.stringify({
            code: reusedCode,
            expiry: expiryTime
          }));
        }
        setIsGenerating(false);
        return;
      }

      // No matching session found: delete previous active state for this cashbook before adding a new one
      if (activeBookId) {
        const savedSessionStr = localStorage.getItem(`trackbook_share_session_${activeBookId}`);
        if (savedSessionStr) {
          try {
            const savedSession = JSON.parse(savedSessionStr);
            if (savedSession && savedSession.code) {
              await supabase
                .from('shared_entries')
                .delete()
                .eq('share_code', savedSession.code.toUpperCase());
            }
          } catch (e) {
            console.warn('Error cleanup old session from DB:', e);
          }
        }
      }

      // Generate a new code
      const code = generateShareCode();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const expiryTime = Date.now() + 5 * 60 * 1000;
      const createdAt = new Date().toISOString();
      
      const resolvedAuthorName = (userName || session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || '').trim();
      const authorName = withName ? resolvedAuthorName : null;

      const payload: any = {
        share_code: code,
        created_by: session.user.id,
        user_name: authorName,
        entries_count: selectedList.length,
        expires_at: expiresAt,
        created_at: createdAt,
        cashbook_id: activeBookId,
        entries_signature: signature,
        entries_json: selectedList.map(t => ({
          id: t.id,
          amount: t.amount,
          type: t.type,
          description: t.description,
          category: t.category,
          mode: t.mode,
          date: t.date,
          image_layout: t.imageLayout || 'split',
          images: t.images || [],
          is_anonymous: !withName,
          author_name: withName ? resolvedAuthorName : '',
          user_name: withName ? resolvedAuthorName : ''
        }))
      };

      const { error: insertErr } = await supabase
        .from('shared_entries')
        .insert([payload]);

      if (insertErr) {
        console.warn('[ShareCode] Insert with signature failed, falling back...', insertErr.message);
        if (insertErr.code === '42703' || insertErr.message?.includes('column') || insertErr.message?.includes('does not exist')) {
          const { entries_signature, cashbook_id, user_name, ...fallbackPayload } = payload;
          const { error: retryErr } = await supabase
            .from('shared_entries')
            .insert([fallbackPayload]);
          if (retryErr) {
            throw new Error(retryErr.message);
          }
        } else {
          throw new Error(insertErr.message);
        }
      }
      
      setGeneratedCode(code);
      setShareExpiryTime(expiryTime);
      setRestoredMessage("New share session generated");
      setTimeout(() => setRestoredMessage(''), 3000);

      // Save current active share session to localStorage
      if (activeBookId) {
        localStorage.setItem(`trackbook_share_session_${activeBookId}`, JSON.stringify({
          code,
          expiry: expiryTime
        }));
      }
    } catch (err: any) {
      console.error('Error generating share code:', err);
      setShareError('Failed to export entries. Clear connection and try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleImportSharedEntries = async () => {
    if (!importCode.trim() || !session) return;
    if (isImporting) return; // Atomic loading lock protection (Rule 5)
    setIsImporting(true);
    setImportError('');
    setImportSuccess(false);
    setImportSummary('');
    
    let targetBookId = activeBookId;

    try {
      const cleanedCode = importCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();

      // 1. Supabase query layer validation for existence
      let sharedRow: any = null;
      const { data: rowWithAll, error: fetchError } = await supabase
        .from('shared_entries')
        .select('*')
        .eq('share_code', cleanedCode)
        .maybeSingle();

      if (fetchError) {
        const { data: fallbackRow, error: fallbackErr } = await supabase
          .from('shared_entries')
          .select('entries_json, expires_at, created_by')
          .eq('share_code', cleanedCode)
          .maybeSingle();
        if (fallbackErr || !fallbackRow) {
          throw new Error('Failed to import entries due to dynamic fetch error.');
        }
        sharedRow = fallbackRow;
      } else {
        sharedRow = rowWithAll;
      }

      if (!sharedRow || !sharedRow.entries_json) {
        setImportError('Invalid share code. Please double-check and try again.');
        setIsImporting(false);
        return;
      }

      // 2. Clear query layer validation for expiration (expires_at > nowIso)
      const { data: queryLayerVal } = await supabase
        .from('shared_entries')
        .select('share_code')
        .eq('share_code', cleanedCode)
        .gt('expires_at', nowIso)
        .maybeSingle();

      const isExpiredInQueryLayer = !queryLayerVal;
      const isExpiredInFrontend = new Date(sharedRow.expires_at).getTime() < Date.now();

      if (isExpiredInQueryLayer || isExpiredInFrontend) {
        setImportError("This share code has expired.");
        setIsImporting(false);
        return;
      }

      const entriesToImport = sharedRow.entries_json as any[];
      if (!Array.isArray(entriesToImport) || entriesToImport.length === 0) {
        setImportError('No entries found in this shared code.');
        setIsImporting(false);
        return;
      }

      // Check whether User A explicitly shared "Without Name" (anonymously)
      const isAnonymousShare =
        (Array.isArray(entriesToImport) &&
          entriesToImport.some(
            (e: any) =>
              e?.is_anonymous === true ||
              (('author_name' in (e || {}) || 'user_name' in (e || {})) &&
                !e?.author_name &&
                !e?.user_name)
          )) ||
        (sharedRow && 'user_name' in sharedRow && !sharedRow.user_name && !sharedRow.author_name);

      // Resolve original author's name (User A) ONLY when shared "With Name"
      let authorName = isAnonymousShare
        ? ''
        : (
            sharedRow.user_name || 
            sharedRow.author_name || 
            (Array.isArray(entriesToImport) && (entriesToImport[0]?.author_name || entriesToImport[0]?.user_name)) || 
            ''
          ).trim();

      // Fallback: look up author name from profiles or cashbooks ONLY if NOT an anonymous share
      if (!isAnonymousShare && !authorName && sharedRow.created_by) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, username')
            .eq('id', sharedRow.created_by)
            .maybeSingle();
          if (profile) {
            authorName = (profile.full_name || profile.username || '').trim();
          }
        } catch (_) {}
      }

      if (!isAnonymousShare && !authorName && sharedRow.created_by) {
        try {
          const { data: cb } = await supabase
            .from('cashbooks')
            .select('user_name')
            .eq('user_id', sharedRow.created_by)
            .not('user_name', 'is', null)
            .limit(1)
            .maybeSingle();
          if (cb?.user_name) {
            authorName = cb.user_name.trim();
          }
        } catch (_) {}
      }

      const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;

      // If there is no active book, create a new book!
      if (!targetBookId) {
        const newBookTitle = `Imported Book (${cleanedCode})`;
        const { data: newBook, error: createError } = await supabase
          .from('cashbooks')
          .insert([{
            name: newBookTitle,
            user_id: session.user.id,
            user_name: effectiveUserName
          }])
          .select()
          .single();

        if (createError) {
          throw new Error('Failed to create imported cashbook.');
        }
        targetBookId = newBook.id;
        
        // Add to local state
        const newBookWithTransactions = {
          ...newBook,
          transactions: []
        };
        setBooks(prev => [newBookWithTransactions, ...prev]);
      } else {
        // 7. Clear stale import locks automatically after failed imports or refresh interruptions.
        try {
          const { data: locks } = await supabase
            .from('shared_entry_imports')
            .select('id, share_code, cashbook_id')
            .eq('cashbook_id', targetBookId)
            .eq('share_code', cleanedCode);
          
          if (locks && locks.length > 0) {
            for (const lock of locks) {
              const { data: anyEntries } = await supabase
                .from('entries')
                .select('id')
                .eq('cashbook_id', lock.cashbook_id)
                .eq('imported_from_share_code', lock.share_code)
                .limit(1);
              
              if (!anyEntries || anyEntries.length === 0) {
                console.log(`[Import] Clearing stale import lock for code: ${lock.share_code} in cashbook: ${lock.cashbook_id}`);
                await supabase
                  .from('shared_entry_imports')
                  .delete()
                  .eq('id', lock.id);
              }
            }
          }
        } catch (cleanupErr) {
          console.warn('[Import] Non-blocking safety lock cleanup warning:', cleanupErr);
        }
      }

      // Rule 1: Fetch all existing entries in target cashbook beforehand
      let existingEntries: any[] = [];
      try {
        const { data: dbEntries, error: existingErr } = await supabase
          .from('entries')
          .select('id, amount, type, category, description, date, mode, imported_from_share_code')
          .eq('cashbook_id', targetBookId);

        if (!existingErr && dbEntries) {
          existingEntries = dbEntries;
        } else if (existingErr) {
          console.warn('[Import] Primary entries select failed, running fallback...', existingErr.message);
          const { data: fallbackEntries } = await supabase
            .from('entries')
            .select('id, amount, type, category, description, date, mode')
            .eq('cashbook_id', targetBookId);
          if (fallbackEntries) {
            existingEntries = fallbackEntries;
          }
        }
      } catch (e) {
        console.error('[Import] Failed to query existing entries:', e);
      }

      // Rule 2 & 3: Generate deterministic signatures and compare to find final inserts
      const existingSignatures = new Set(existingEntries.map(item => getEntrySignature(item)));
      
      const finalInserts: any[] = [];
      let skippedDuplicatesCount = 0;

      for (const t of entriesToImport) {
        const entrySig = getEntrySignature(t);

        if (existingSignatures.has(entrySig)) {
          // Rule 4: Skip duplicates entirely
          skippedDuplicatesCount++;
        } else {
          const entryIsAnon = isAnonymousShare || t?.is_anonymous === true;
          const entryAuthor = entryIsAnon ? '' : (t.author_name || t.user_name || authorName || '').trim();
          const originalDesc = (t.description || '').trim();
          let finalDesc = originalDesc;
          if (entryAuthor) {
            const authorTag = `(${entryAuthor})`;
            if (!originalDesc) {
              finalDesc = authorTag;
            } else if (!originalDesc.includes(authorTag)) {
              finalDesc = `${originalDesc} ${authorTag}`;
            }
          }

          finalInserts.push({
            id: safeUUID(),
            amount: parseFloat(t.amount) || 0,
            type: t.type || 'out',
            description: finalDesc,
            category: t.category || 'Food',
            mode: t.mode || 'Cash',
            date: t.date || new Date().toISOString(),
            image_layout: t.image_layout || t.imageLayout || 'split',
            cashbook_id: targetBookId,
            user_id: session.user.id,
            user_name: effectiveUserName,
            imported_from_share_code: cleanedCode, // Rule 6
            is_imported: true,
            import_batch_id: cleanedCode,
            images: t.images || [], // kept in memory for attachments insert
            source: 'Imported'
          });
        }
      }

      // If there are no unique entries to import (they all already exist by signature/date)
      if (finalInserts.length === 0) {
        // If 0 duplicates exist, never show duplicate warning (Instruction 8)
        if (skippedDuplicatesCount === 0) {
          setImportSummary("Imported: 0");
        } else {
          setImportSummary(`Imported: 0 | Skipped Duplicates: ${skippedDuplicatesCount}`);
          setImportError("These entries were already imported into this cashbook.");
        }
        setIsImporting(false);
        return;
      }

      // Convert entries list to clean rows for `entries` database schema (strip extra `images` key)
      const cleanInserts = finalInserts.map(({ images, ...rest }) => rest);

      console.log('[Import] Ingesting unique entries to database...', cleanInserts.length);
      const { error: err1 } = await supabase
        .from('entries')
        .insert(cleanInserts);

      if (err1) {
        console.warn('[Import] Attempt 1 failed:', err1.message, err1.code);
        const isColumnError = err1.code === '42703' || 
                              err1.message?.includes('column') || 
                              err1.message?.includes('does not exist');

        if (isColumnError) {
          // Rescue Step: Retry without is_imported and import_batch_id first (keep original column set)
          console.log('[Import] Retrying without is_imported and import_batch_id...');
          const baseInserts = cleanInserts.map(({ is_imported, import_batch_id, source, ...rest }) => rest);
          const { error: errBase } = await supabase
            .from('entries')
            .insert(baseInserts);

          if (errBase) {
            console.warn('[Import] Retry without is_imported/import_batch_id failed:', errBase.message);
            const isColErrorBase = errBase.code === '42703' || 
                                   errBase.message?.includes('column') || 
                                   errBase.message?.includes('does not exist');
            
            if (isColErrorBase) {
              // Attempt 2: Without imported_from_share_code
              console.log('[Import] Retrying without imported_from_share_code...');
              const inserts2 = baseInserts.map(({ imported_from_share_code, ...rest }) => rest);
              const { error: err2 } = await supabase
                .from('entries')
                .insert(inserts2);

              if (err2) {
                console.warn('[Import] Attempt 2 failed:', err2.message, err2.code);
                const isColError2 = err2.code === '42703' || 
                                    err2.message?.includes('column') || 
                                    err2.message?.includes('does not exist');

                if (isColError2) {
                  // Attempt 3: Without image_layout
                  console.log('[Import] Retrying without image_layout...');
                  const inserts3 = baseInserts.map(({ image_layout, ...rest }) => rest);
                  const { error: err3 } = await supabase
                    .from('entries')
                    .insert(inserts3);

                  if (err3) {
                    console.warn('[Import] Attempt 3 failed:', err3.message, err3.code);
                    const isColError3 = err3.code === '42703' || 
                                        err3.message?.includes('column') || 
                                        err3.message?.includes('does not exist');

                    if (isColError3) {
                      // Attempt 4: Without both image_layout and imported_from_share_code
                      console.log('[Import] Retrying without both image_layout and imported_from_share_code...');
                      const inserts4 = baseInserts.map(({ image_layout, imported_from_share_code, ...rest }) => rest);
                      const { error: err4 } = await supabase
                        .from('entries')
                        .insert(inserts4);

                      if (err4) {
                        console.error('[Import] Attempt 4 failed:', err4);
                        throw new Error('Failed to import entries database save failed.');
                      }
                    } else {
                      throw err3;
                    }
                  }
                } else {
                  throw err2;
                }
              }
            } else {
              throw errBase;
            }
          }
        } else {
          throw err1;
        }
      }

      // 6. Ensure imported_from_share_code is only written / logged to history after successful insert completion.
      if (targetBookId) {
        try {
          await supabase
            .from('shared_entry_imports')
            .insert([{
              share_code: cleanedCode,
              cashbook_id: targetBookId,
              imported_by: session.user.id,
              imported_at: new Date().toISOString()
            }]);
          console.log('[Import] History logging completed successfully.');
        } catch (historyLogErr) {
          console.warn('[Import] History logging failed:', historyLogErr);
        }
      }

      // Clone entry images into attachments table
      const attachmentInserts: any[] = [];
      finalInserts.forEach(entry => {
        if (Array.isArray(entry.images) && entry.images.length > 0) {
          entry.images.forEach((imgUrl: string) => {
            if (imgUrl) {
              attachmentInserts.push({
                entry_id: entry.id,
                file_url: imgUrl
              });
            }
          });
        }
      });

      if (attachmentInserts.length > 0) {
        try {
          const { error: attachError } = await supabase
            .from('attachments')
            .insert(attachmentInserts);
          if (attachError) {
            console.warn('[ImportGD] attachments saving warning:', attachError);
          }
        } catch (attachmentsCatchErr) {
          console.warn('[ImportGD] attachments catch warning:', attachmentsCatchErr);
        }
      }

      // Optimistic update of the books list locally to prevent freezing or reload latency
      setBooks(prevBooks => {
        return prevBooks.map(b => {
          if (b.id === targetBookId) {
            const mappedNew = finalInserts.map((ins, index) => ({
              id: ins.id || `imported-temp-${index}-${Date.now()}`,
              amount: ins.amount,
              type: ins.type as 'in' | 'out',
              description: ins.description,
              category: ins.category,
              mode: ins.mode,
              date: new Date(ins.date),
              images: ins.images || [],
              imageLayout: (ins.image_layout || 'split') as 'split' | 'merge'
            }));
            return {
              ...b,
              transactions: [...mappedNew, ...b.transactions]
            };
          }
          return b;
        });
      });

      // Clear caches
      if (targetBookId) {
        entriesCache.delete(targetBookId);
        lastFetchTimeCache.delete(targetBookId);
      }

      if (skippedDuplicatesCount === 0) {
        setImportSummary(`Imported: ${finalInserts.length}`);
      } else {
        setImportSummary(`Imported: ${finalInserts.length} | Skipped Duplicates: ${skippedDuplicatesCount}`);
      }
      setImportSuccess(true);
      setImportCode('');
      
      // Fetch fresh data asynchronously while staying optimistic so UI is instant and doesn't block!
      const updatePromise = fetchData();
      if (targetBookId) {
        handleSelectBook(targetBookId);
      }
      
      setTimeout(() => {
        setShowImportModal(false);
        setImportSuccess(false);
        setImportSummary('');
      }, 3000);

    } catch (err: any) {
      console.error('Error importing shared entries:', err);
      setImportError(err.message || 'Failed to import entries. Please try again.');
    } finally {
      setIsImporting(false);
    }
  };

  const resetFormFields = (keepMode?: boolean) => {
    setAmount('');
    setDescription('');
    setCategory('Food');
    setCustomCategory('');
    if (!keepMode) {
      setMode('Cash');
      setCustomMode('');
    }
    setTransactionDate(safeToDateTimeLocal(new Date()));
    setSelectedImages([]);
    setImageLayoutConfirmed(false);
    setFormErrors({});
  };

  const resetForm = () => {
    setShowForm(null);
    setEditingTransaction(null);
    resetFormFields(false);
    setFormErrors({});
    setIsSubmitting(false);
  };

  const handleBillFiles = (files: FileList | File[]) => {
    const filesArray = Array.from(files);
    const pdfFile = filesArray.find(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    const imageFiles = filesArray.filter(f => (f.type && f.type.startsWith('image/')) || /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif)$/i.test(f.name || ''));

    dragCounterRef.current = 0;
    setIsGlobalDragging(false);

    if (pdfFile) {
      setPdfForPageSelector(pdfFile);
      setIsPdfSelectorOpen(true);
    }

    if (imageFiles.length > 0) {
      const availableSlots = Math.max(0, 6 - selectedImages.length);
      const filesToAdd = imageFiles.slice(0, availableSlots);
      const addedEntries = filesToAdd.map(file => {
        const blobUrl = URL.createObjectURL(file);
        imageFilesRef.current[blobUrl] = file;
        return { blobUrl, file };
      });

      if (addedEntries.length > 0) {
        setSelectedImages(prev => {
          const remainingSlots = Math.max(0, 6 - prev.length);
          const blobsToAppend = addedEntries.slice(0, remainingSlots).map(e => e.blobUrl);
          return [...prev, ...blobsToAppend];
        });
        // Kick off background pre-upload immediately while user fills out the form
        addedEntries.forEach(({ blobUrl, file }) => startEagerPreUpload(blobUrl, file, false));
      }
      setImageLayoutConfirmed(false);
      setShowFlyingAttachmentAnim(true);
      setTimeout(() => setShowFlyingAttachmentAnim(false), 1100);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    handleBillFiles(files);
    e.target.value = '';
  };

  // Reusable Excel / CSV File Parsing Handler (works for both file picker & drag-and-drop)
  const parseExcelFile = async (file: File) => {
    if (!file) return;

    if (!isSpreadsheetFile(file)) {
      setExcelError('Unsupported file format. Please upload a .xlsx, .xls, or .csv spreadsheet file.');
      return;
    }

    setIsParsingExcel(true);
    setExcelError(null);
    setExcelPreviewRows([]);
    setExcelDetectedColumns([]);
    setExcelSuccessCount(null);

    try {
      const [{ default: XLSX }, data] = await Promise.all([
        import('xlsx-js-style'),
        file.arrayBuffer(),
      ]);
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        throw new Error('The uploaded Excel file does not contain any sheets.');
      }

      const worksheet = workbook.Sheets[firstSheetName];
      const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

      if (!matrix || matrix.length === 0) {
        throw new Error('No transaction rows found in the sheet. Please make sure data is present.');
      }

      const normalizeHeader = (h: any): string =>
        String(h ?? '')
          .replace(/\(.*?\)/g, '') // strip currency/unit hints like (₹), (INR)
          .replace(/[_\-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();

      const datePatterns = [/^date\s*&?\s*\/?\s*time$/, /^date$/, /^datetime$/, /^timestamp$/, /^txn\s*date$/, /^transaction\s*date$/];
      const detailsPatterns = [/^details?$/, /^description$/, /^particulars?$/, /^narration$/, /^notes?$/, /^remarks?$/];
      const categoryPatterns = [/^category$/, /^cat$/];
      const modePatterns = [/^mode$/, /^payment\s*mode$/, /^pay\s*mode$/, /^method$/];
      const cashInPatterns = [/^cash\s*in$/, /^cashin$/, /^in$/, /^credit$/, /^income$/, /^receipts?$/];
      const cashOutPatterns = [/^cash\s*out$/, /^cashout$/, /^out$/, /^debit$/, /^expense$/, /^payments?$/];
      const amountPatterns = [/^amount$/, /^amt$/, /^transaction\s*amount$/, /^value$/];
      const typePatterns = [/^type$/, /^entry\s*type$/, /^dr\s*\/?\s*cr$/];

      const matchesAny = (norm: string, patterns: RegExp[]) => patterns.some(p => p.test(norm));

      // Auto-detect header row within the first 10 rows (handles sheets with title banner or blank top rows)
      let headerRowIdx = -1;
      for (let r = 0; r < Math.min(10, matrix.length); r++) {
        const rowVals = (matrix[r] || []).map(normalizeHeader);
        const hasDate = rowVals.some(v => matchesAny(v, datePatterns));
        const hasDetails = rowVals.some(v => matchesAny(v, detailsPatterns));
        const hasMoney = rowVals.some(
          v => matchesAny(v, cashInPatterns) || matchesAny(v, cashOutPatterns) || matchesAny(v, amountPatterns)
        );
        if (hasDate && (hasDetails || hasMoney)) {
          headerRowIdx = r;
          break;
        }
      }

      if (headerRowIdx === -1) {
        headerRowIdx = 0;
      }

      const rawHeaderCells = (matrix[headerRowIdx] || []).map(c => String(c ?? '').trim());
      const nonEmptyHeaders = rawHeaderCells.filter(Boolean);
      setExcelDetectedColumns(nonEmptyHeaders);

      const findColIdx = (patterns: RegExp[]): number =>
        rawHeaderCells.findIndex(h => matchesAny(normalizeHeader(h), patterns));

      const dateTimeCol = findColIdx(datePatterns);
      const detailsCol = findColIdx(detailsPatterns);
      const categoryCol = findColIdx(categoryPatterns);
      const modeCol = findColIdx(modePatterns);
      const cashInCol = findColIdx(cashInPatterns);
      const cashOutCol = findColIdx(cashOutPatterns);
      const amountCol = findColIdx(amountPatterns);
      const typeCol = findColIdx(typePatterns);

      const missingMandatory: string[] = [];
      if (dateTimeCol === -1) missingMandatory.push('Date & Time');
      if (detailsCol === -1) missingMandatory.push('Details');
      if (categoryCol === -1) missingMandatory.push('Category');

      if (missingMandatory.length > 0) {
        throw new Error(`Missing mandatory columns: ${missingMandatory.join(', ')}. Excel sheet must include "Date & Time", "Details", and "Category".`);
      }

      if (cashInCol === -1 && cashOutCol === -1 && amountCol === -1) {
        throw new Error('Missing amount column. Include either "Cash In" / "Cash Out" columns or an "Amount" column.');
      }

      const MONTH_MAP: Record<string, number> = {
        jan: 1, january: 1,
        feb: 2, february: 2,
        mar: 3, march: 3,
        apr: 4, april: 4,
        may: 5,
        jun: 6, june: 6,
        jul: 7, july: 7,
        aug: 8, august: 8,
        sep: 9, sept: 9, september: 9,
        oct: 10, october: 10,
        nov: 11, november: 11,
        dec: 12, december: 12
      };

      const applyAmPm = (hours: number, ampm?: string): number => {
        if (!ampm) return hours;
        const upper = ampm.toUpperCase();
        if (upper === 'PM' && hours < 12) return hours + 12;
        if (upper === 'AM' && hours === 12) return 0;
        return hours;
      };

      const parseDateHelper = (val: any): Date | null => {
        if (val === null || val === undefined || val === '') return null;
        if (val instanceof Date) {
          if (isNaN(val.getTime())) return null;
          // Preserve exact wall-clock date/time as canonical IST across mobile & desktop timezones
          return createISTDate(
            val.getFullYear(),
            val.getMonth() + 1,
            val.getDate(),
            val.getHours(),
            val.getMinutes(),
            val.getSeconds()
          );
        }
        if (typeof val === 'number') {
          // Excel serial date stores wall-clock time without timezone; interpret as IST
          const d = new Date(Math.round((val - 25569) * 86400 * 1000) - IST_OFFSET_MS);
          return isNaN(d.getTime()) ? null : d;
        }
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (!trimmed) return null;

          // 1. Explicit ISO timestamp with timezone (Z or +/-HH:MM)
          if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
            const d = new Date(trimmed);
            if (!isNaN(d.getTime())) return d;
          }

          // 2. DD/MM/YYYY or DD-MM-YYYY (with optional time & AM/PM) — check BEFORE Date() to avoid US MM/DD flip
          const dmy = trimmed.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})(?:[\s,T]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?)?$/i);
          if (dmy) {
            const day = parseInt(dmy[1], 10);
            const month1Based = parseInt(dmy[2], 10);
            const year = parseInt(dmy[3], 10);
            const hours = applyAmPm(dmy[4] ? parseInt(dmy[4], 10) : 0, dmy[7]);
            const mins = dmy[5] ? parseInt(dmy[5], 10) : 0;
            const secs = dmy[6] ? parseInt(dmy[6], 10) : 0;
            if (month1Based >= 1 && month1Based <= 12 && day >= 1 && day <= 31) {
              const res = createISTDate(year, month1Based, day, hours, mins, secs);
              if (!isNaN(res.getTime())) return res;
            }
          }

          // 3. YYYY-MM-DD (with optional time & AM/PM) without timezone -> interpret as IST
          const ymd = trimmed.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})(?:[\s,T]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?)?$/i);
          if (ymd) {
            const year = parseInt(ymd[1], 10);
            const month1Based = parseInt(ymd[2], 10);
            const day = parseInt(ymd[3], 10);
            const hours = applyAmPm(ymd[4] ? parseInt(ymd[4], 10) : 0, ymd[7]);
            const mins = ymd[5] ? parseInt(ymd[5], 10) : 0;
            const secs = ymd[6] ? parseInt(ymd[6], 10) : 0;
            if (month1Based >= 1 && month1Based <= 12 && day >= 1 && day <= 31) {
              const res = createISTDate(year, month1Based, day, hours, mins, secs);
              if (!isNaN(res.getTime())) return res;
            }
          }

          // 4. Text month DD Mon YYYY (e.g. "26 Nov 2026" or "26 Nov 2026, 07:15 PM") -> explicit IST
          const dMonY = trimmed.match(/^(\d{1,2})[\s\-,]+([A-Za-z]+)[\s\-,]+(\d{4})(?:[\s,]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?)?$/i);
          if (dMonY) {
            const day = parseInt(dMonY[1], 10);
            const month1Based = MONTH_MAP[dMonY[2].toLowerCase()];
            const year = parseInt(dMonY[3], 10);
            if (month1Based && day >= 1 && day <= 31) {
              const hours = applyAmPm(dMonY[4] ? parseInt(dMonY[4], 10) : 0, dMonY[7]);
              const mins = dMonY[5] ? parseInt(dMonY[5], 10) : 0;
              const secs = dMonY[6] ? parseInt(dMonY[6], 10) : 0;
              const res = createISTDate(year, month1Based, day, hours, mins, secs);
              if (!isNaN(res.getTime())) return res;
            }
          }

          // 5. Text month Mon DD, YYYY (e.g. "Nov 26, 2026") -> explicit IST
          const monDY = trimmed.match(/^([A-Za-z]+)[\s\-]+(\d{1,2})[\s\-,]+(\d{4})(?:[\s,]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?)?$/i);
          if (monDY) {
            const month1Based = MONTH_MAP[monDY[1].toLowerCase()];
            const day = parseInt(monDY[2], 10);
            const year = parseInt(monDY[3], 10);
            if (month1Based && day >= 1 && day <= 31) {
              const hours = applyAmPm(monDY[4] ? parseInt(monDY[4], 10) : 0, monDY[7]);
              const mins = monDY[5] ? parseInt(monDY[5], 10) : 0;
              const secs = monDY[6] ? parseInt(monDY[6], 10) : 0;
              const res = createISTDate(year, month1Based, day, hours, mins, secs);
              if (!isNaN(res.getTime())) return res;
            }
          }

          // 6. Fallback
          const d = new Date(trimmed);
          if (!isNaN(d.getTime())) {
            return createISTDate(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
          }
        }
        return null;
      };

      const EXACT_SUMMARY_LABELS = new Set([
        'total',
        'totals',
        'balance',
        'total balance',
        'net balance',
        'closing balance',
        'opening balance',
        'sub total',
        'subtotal',
        'grand total',
        'summary',
        'total cash in',
        'total cash out',
        'total in',
        'total out',
        'balance b/f',
        'balance c/f'
      ]);

      const isExactSummaryLabel = (val: any): boolean => {
        if (val === null || val === undefined) return false;
        const s = String(val).trim().toLowerCase().replace(/[:\-]+$/, '').trim();
        return EXACT_SUMMARY_LABELS.has(s);
      };

      const parseNumericAmount = (val: any): number => {
        if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
        const cleaned = String(val ?? '').replace(/[^0-9.\-]/g, '');
        const parsedNum = parseFloat(cleaned);
        return Number.isFinite(parsedNum) ? parsedNum : 0;
      };

      const parsed: any[] = [];
      for (let r = headerRowIdx + 1; r < matrix.length; r++) {
        const row = matrix[r];
        if (!row || row.every(cell => String(cell ?? '').trim() === '')) continue;

        const rawDate = row[dateTimeCol];
        const rawDetails = String(row[detailsCol] ?? '').trim();
        const categoryVal = String(row[categoryCol] ?? '').trim();
        const modeVal = modeCol !== -1 && row[modeCol] !== '' ? String(row[modeCol] ?? '').trim() : 'Cash';

        // Skip footer / summary rows (e.g. TrackBook TOTAL & BALANCE rows where date/details are blank and Mode is "TOTAL"/"BALANCE")
        if (
          isExactSummaryLabel(rawDate) ||
          isExactSummaryLabel(rawDetails) ||
          (!rawDate && (isExactSummaryLabel(categoryVal) || isExactSummaryLabel(modeVal)))
        ) {
          continue;
        }

        const dateObj = parseDateHelper(rawDate);
        if (!rawDate || !dateObj) {
          continue;
        }

        if (!rawDetails || rawDetails === '-' || rawDetails === '--' || rawDetails.toLowerCase() === 'n/a') {
          continue;
        }

        let type: 'in' | 'out' = 'out';
        let amt = 0;

        if (cashInCol !== -1 && cashOutCol !== -1) {
          const inVal = Math.abs(parseNumericAmount(row[cashInCol]));
          const outVal = Math.abs(parseNumericAmount(row[cashOutCol]));
          if (inVal > 0 && outVal === 0) {
            type = 'in';
            amt = inVal;
          } else if (outVal > 0 && inVal === 0) {
            type = 'out';
            amt = outVal;
          } else if (inVal > 0 && outVal > 0) {
            type = inVal >= outVal ? 'in' : 'out';
            amt = Math.max(inVal, outVal);
          }
        } else if (cashInCol !== -1) {
          const inVal = Math.abs(parseNumericAmount(row[cashInCol]));
          if (inVal > 0) {
            type = 'in';
            amt = inVal;
          }
        } else if (cashOutCol !== -1) {
          const outVal = Math.abs(parseNumericAmount(row[cashOutCol]));
          if (outVal > 0) {
            type = 'out';
            amt = outVal;
          }
        } else if (amountCol !== -1) {
          const rawAmt = parseNumericAmount(row[amountCol]);
          if (typeCol !== -1 && row[typeCol]) {
            const tStr = String(row[typeCol]).toLowerCase();
            type = (tStr.includes('in') || tStr.includes('cr') || tStr.includes('income')) ? 'in' : 'out';
            amt = Math.abs(rawAmt);
          } else {
            type = rawAmt < 0 ? 'out' : 'in';
            amt = Math.abs(rawAmt);
          }
        }

        if (amt <= 0 || isNaN(amt)) {
          continue;
        }

        parsed.push({
          id: safeUUID(),
          date: dateObj,
          details: rawDetails,
          category: categoryVal || 'General',
          mode: modeVal || 'Cash',
          type,
          amount: amt
        });
      }

      if (parsed.length === 0) {
        throw new Error('No valid records could be extracted from the Excel file. Check that rows have a valid Date, Details, and positive Amount.');
      }

      // Chronological sorting (earliest date/time first)
      parsed.sort((a, b) => a.date.getTime() - b.date.getTime());

      setExcelPreviewRows(parsed);
    } catch (err: any) {
      console.error('Error parsing Excel:', err);
      setExcelError(err.message || 'Failed to parse Excel file.');
    } finally {
      setIsParsingExcel(false);
    }
  };

  parseExcelFileRef.current = parseExcelFile;

  const handleExcelFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await parseExcelFile(file);
  };

  const handleConfirmExcelImport = async () => {
    const targetBookId = activeBookId || activeBook?.id;
    if (!targetBookId || excelPreviewRows.length === 0 || !session) return;
    setIsImportingExcel(true);
    setExcelError(null);

    try {
      const newTransactions: Transaction[] = excelPreviewRows.map(r => ({
        id: r.id || safeUUID(),
        amount: Number(r.amount) || 0,
        type: r.type,
        description: r.details,
        category: r.category || 'General',
        mode: r.mode || 'Cash',
        date: r.date instanceof Date && !isNaN(r.date.getTime()) ? r.date : new Date(r.date || Date.now()),
        images: [],
        imageLayout: 'split',
        source: 'Imported'
      }));

      // 1. Optimistic update in books state
      setBooks(prev => prev.map(b => {
        if (b.id !== targetBookId) return b;
        return {
          ...b,
          transactions: [...newTransactions, ...(b.transactions || [])]
        };
      }));

      const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;

      // 2. Synchronize in entriesCache so background refresh or tab changes keep them
      const currCached = entriesCache.get(targetBookId) || [];
      const cacheEntriesToAdd = newTransactions.map(tx => ({
        id: tx.id,
        cashbook_id: targetBookId,
        user_id: session.user.id,
        user_name: effectiveUserName,
        amount: tx.amount,
        type: tx.type,
        description: tx.description,
        category: tx.category,
        mode: tx.mode,
        date: tx.date,
        image_layout: 'split',
        source: 'Imported'
      }));
      entriesCache.set(targetBookId, [...cacheEntriesToAdd, ...currCached]);
      lastFetchTimeCache.set(targetBookId, Date.now());

      // 3. Persist to localStorage
      try {
        const savedBooks = localStorage.getItem(`cashbooks_${session.user.id}`);
        if (savedBooks) {
          const parsed = JSON.parse(savedBooks);
          if (Array.isArray(parsed)) {
            const updated = parsed.map((b: any) => {
              if (b.id !== targetBookId) return b;
              return {
                ...b,
                transactions: [...newTransactions.map(({ images, ...rest }) => rest), ...(b.transactions || [])]
              };
            });
            localStorage.setItem(`cashbooks_${session.user.id}`, JSON.stringify(updated));
          }
        }
      } catch (err) {
        console.warn('Failed to update localStorage with Excel entries:', err);
      }

      // 4. Reset date & search filters to 'All' so imported entries are immediately visible in table
      setTransactionDurationFilter('All');
      setTransactionTypeFilter('all');
      setTransactionCategoryFilter('All');
      setTransactionSearchQuery('');

      // 5. Persist to Supabase in batches without schema conflict
      if (supabase) {
        const dbPayloads = newTransactions.map(tx => ({
          id: tx.id,
          cashbook_id: targetBookId,
          user_id: session.user.id,
          user_name: effectiveUserName,
          amount: tx.amount,
          type: tx.type,
          description: tx.description,
          category: tx.category,
          mode: tx.mode,
          date: safeToISOString(tx.date)
        }));

        let failedBatches = 0;
        let lastBatchErrMsg = '';
        for (let i = 0; i < dbPayloads.length; i += 50) {
          const batch = dbPayloads.slice(i, i + 50);
          const { error: insErr1 } = await supabase
            .from('entries')
            .insert(batch.map(p => ({ ...p, image_layout: 'split' })));

          if (insErr1) {
            console.warn('[handleConfirmExcelImport] Batch insert attempt 1 failed:', insErr1.message);
            const { error: insErr2 } = await supabase
              .from('entries')
              .insert(batch);

            if (insErr2) {
              console.warn('[handleConfirmExcelImport] Batch insert attempt 2 failed:', insErr2.message);
              const minBatch = batch.map(({ user_name, ...rest }) => rest);
              const { error: insErr3 } = await supabase
                .from('entries')
                .insert(minBatch);

              if (insErr3) {
                failedBatches++;
                lastBatchErrMsg = insErr3.message || 'Database insert error';
                console.error('[handleConfirmExcelImport] Batch insert failed:', insErr3);
              }
            }
          }
        }
        if (failedBatches > 0) {
          setExcelError(`Imported locally, but cloud sync failed for ${failedBatches} batch(es): ${lastBatchErrMsg}`);
        }
      }

      setExcelSuccessCount(newTransactions.length);
      setTimeout(() => {
        setShowExcelImportModal(false);
        setExcelPreviewRows([]);
        setExcelSuccessCount(null);
        setIsImportingExcel(false);
      }, 1200);

    } catch (err: any) {
      console.error('Error saving imported transactions:', err);
      setExcelError(err.message || 'Failed to save imported entries.');
      setIsImportingExcel(false);
    }
  };

  const exportToExcel = async () => {
    if (!activeBook || reportLoading) return;
    setReportLoading({ type: 'excel', progress: 0 });
    
    // Simulate progress
    for (let i = 0; i <= 100; i += 10) {
      setReportLoading(prev => prev ? { ...prev, progress: i } : null);
      await new Promise(r => setTimeout(r, 100));
    }

    // Calculate PDF page numbers for reference
    let currentPage = 1;
    const transactionPageMap = new Map<string, string>();
    
    const transactionsWithImages = filteredTransactions.filter(t => t.images && t.images.length > 0);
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

    const [{ default: XLSX }, ws] = await Promise.all([
      import('xlsx-js-style'),
      buildTransactionsWorksheet(filteredTransactions, transactionPageMap),
    ]);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Transactions");
    XLSX.writeFile(wb, `${activeBook.name}.xlsx`);
    
    setReportLoading(null);
    setShowReportsMenu(false);
  };
  const exportToPDF = async (isCompressed = true) => {
    if (!activeBook || reportLoading) return;
    try {
      console.log("Starting PDF export. Compressed mode:", isCompressed);
      setReportLoading({ type: 'pdf', progress: 5, message: 'Preparing document setup...' });
      
      // Yield to the browser main thread to render the loading backdrop/popup instantly
      await new Promise(r => setTimeout(r, 60));

      // Dynamically load jsPDF + branding footer only when exporting PDF
      const [{ jsPDF }, { addPdfBrandingFooter }] = await Promise.all([
        import('jspdf'),
        import('../utils/pdfBranding'),
      ]);

      // Feature 11: PDF Object/Stream Compression enabled internally
      const doc = new jsPDF({ compress: true });
      
      setReportLoading({ type: 'pdf', progress: 10, message: 'Scanning cashbook attachments...' });
      await new Promise(r => setTimeout(r, 30));

      // Feature 10: Adaptive Compression by Entry Count
      const isStrongCompression = filteredTransactions.length >= 80;
      if (isCompressed && isStrongCompression) {
        console.log('[PDFExport] 80+ entries detected. Enabling extra aggressive receipt compression.');
      }

      // Attachments only
      const transactionsWithImages = filteredTransactions.filter(t => t.images && t.images.length > 0);
      
      const pool = async <T, R>(
        items: T[],
        limit: number,
        fn: (item: T) => Promise<R>
      ): Promise<R[]> => {
        const results: R[] = [];
        const promises: Promise<void>[] = [];
        let index = 0;

        const run = async (): Promise<void> => {
          const currentIdx = index++;
          if (currentIdx >= items.length) return;
          const item = items[currentIdx];
          results[currentIdx] = await fn(item);
          await run();
        };

        for (let i = 0; i < Math.min(limit, items.length); i++) {
          promises.push(run());
        }

        await Promise.all(promises);
        return results;
      };

      // Inline visual asset helper for jsPDF alias mapping (Feature 5: Prevent Duplicate Embedded Assets)
      const addOptimizedImageToDoc = (
        pdfDoc: any,
        img: HTMLImageElement | string,
        alias: string,
        x: number,
        y: number,
        w: number,
        h: number
      ) => {
        let format = 'JPEG';
        let src: any = img;
        if (typeof img === 'string') {
          if (img.startsWith('data:image/png')) format = 'PNG';
          else if (img.startsWith('data:image/webp')) format = 'WEBP';
          src = img.includes('base64,') ? img.split('base64,')[1] : img;
        }
        pdfDoc.addImage(src, format as any, x, y, w, h, alias, 'FAST');
      };

      if (transactionsWithImages.length > 0) {
        // Collect all distinct and unique image URLs to compress before PDF rendering begins (Feature 9)
        const allImageUrls: string[] = [];
        transactionsWithImages.forEach(t => {
          if (t.images) {
            t.images.forEach(imgUrl => {
              if (imgUrl && !allImageUrls.includes(imgUrl)) {
                allImageUrls.push(imgUrl);
              }
            });
          }
        });

        // 5. CHUNKED PARALLEL IMAGE LOADING: Fetch in background. Use a queue size of max 5.
        // We do NOT block/await the entire pool. We let the background pool start fetching immediately
        // while we progressively render pages. Since we fetch 5 at a time concurrently, and the PDF drawer 
        // will progressively wait for each image in sequence, this ensures incredible speed and smoothness!
        const prefetchPromises = pool(allImageUrls, 5, async (url) => {
          try {
            return await getCachedOptimizedImage(url, isCompressed, isStrongCompression, () => {});
          } catch (e) {
            console.warn('[PDF] Parallel prefetch failed for url:', url, e);
            return url;
          }
        });

        const totalImages = transactionsWithImages.reduce((acc, t) => acc + (t.images?.length || 0), 0);
        let processedImages = 0;
        let isFirstPage = true;

        for (const t of transactionsWithImages) {
          await new Promise(r => setTimeout(r, 10));

          if (t.images) {
            const layout = t.imageLayout || 'split';
            
            if (layout === 'merge') {
              // Merge layout: 2 images per page side-by-side
              for (let i = 0; i < t.images.length; i += 2) {
                await new Promise(r => setTimeout(r, 10));

                if (!isFirstPage) doc.addPage();
                isFirstPage = false;

                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();
                const margin = 10;
                const gap = 5;
                const availableWidth = pageWidth - (margin * 2) - gap;
                const imgWidth = availableWidth / 2;
                const imgHeight = pageHeight * 0.55; // leaves perfect space for footer (Requirement 6)
                const y = 18; // Start below header

                // Add transaction header
                doc.setFontSize(10);
                doc.setTextColor(80);
                doc.text(`Transaction: ${t.description} (${t.amount}) - ${safeFormatDate(t.date)}`, 10, 10);

                // First image in pair
                try {
                  const rawImg1 = t.images[i];
                  const currentImgIdx = processedImages + 1;
                  setReportLoading({ 
                    type: 'pdf', 
                    progress: Math.min(94, Math.round(10 + (processedImages / totalImages) * 85)),
                    message: `Drawing attachment ${currentImgIdx}/${totalImages} to layout...`
                  });
                  
                  const img1 = await getCachedOptimizedImage(rawImg1, isCompressed, isStrongCompression, () => {});
                  addOptimizedImageToDoc(doc, img1, rawImg1, margin, y, imgWidth, imgHeight);
                } catch (e) { console.error(e); }
                processedImages++;

                await new Promise(r => setTimeout(r, 10));

                // Second image in pair (if exists)
                if (i + 1 < t.images.length) {
                  try {
                    const rawImg2 = t.images[i + 1];
                    const currentImgIdx = processedImages + 1;
                    setReportLoading({ 
                      type: 'pdf', 
                      progress: Math.min(94, Math.round(10 + (processedImages / totalImages) * 85)),
                      message: `Drawing attachment ${currentImgIdx}/${totalImages} to layout...`
                    });
                    
                    const img2 = await getCachedOptimizedImage(rawImg2, isCompressed, isStrongCompression, () => {});
                    addOptimizedImageToDoc(doc, img2, rawImg2, margin + imgWidth + gap, y, imgWidth, imgHeight);
                  } catch (e) { console.error(e); }
                  processedImages++;
                }
              }
            } else {
              // Split layout: 1 image per page (current behavior)
              for (const img of t.images) {
                await new Promise(r => setTimeout(r, 10));

                try {
                  if (!isFirstPage) doc.addPage();
                  isFirstPage = false;
                  
                  const currentImgIdx = processedImages + 1;
                  setReportLoading({ 
                    type: 'pdf', 
                    progress: Math.min(94, Math.round(10 + (processedImages / totalImages) * 85)),
                    message: `Drawing attachment ${currentImgIdx}/${totalImages} to layout...`
                  });

                  const optimizedImg = await getCachedOptimizedImage(img, isCompressed, isStrongCompression, () => {});
                  
                  const pageWidth = doc.internal.pageSize.getWidth();
                  const pageHeight = doc.internal.pageSize.getHeight();
                  
                  // Centered, tall and slim layout
                  const safeTop = 16;
                  const safeBottom = pageHeight - 25;
                  const availableHeight = safeBottom - safeTop;
                  
                  const imgWidth = pageWidth * 0.62;
                  const imgHeight = Math.min(pageHeight * 0.70, availableHeight);
                  const x = (pageWidth - imgWidth) / 2;
                  const y = safeTop + (availableHeight - imgHeight) / 2;

                  // Add transaction header
                  doc.setFontSize(10);
                  doc.setTextColor(80);
                  doc.text(`Transaction: ${t.description} (${t.amount}) - ${safeFormatDate(t.date)}`, 10, 10);

                  addOptimizedImageToDoc(doc, optimizedImg, img, x, y, imgWidth, imgHeight);
                } catch (e) { console.error(e); }
                
                processedImages++;
              }
            }
          }
        }
      } else {
        doc.setFontSize(12);
        doc.text("No attachments found in this book.", 14, 20);
        await new Promise(r => setTimeout(r, 200));
      }

      setReportLoading({ type: 'pdf', progress: 95, message: 'Finalizing document pagination...' });
      await new Promise(r => setTimeout(r, 100));
      
      const fileName = `${activeBook.name}.pdf`;
      
      // Add page numbers and footer with professional TrackBook branding on every page
      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        if (i % 4 === 0) {
          await new Promise(r => setTimeout(r, 15));
        }
        
        doc.setPage(i);
        addPdfBrandingFooter(doc, i, totalPages, activeBook.name);
      }

      await new Promise(r => setTimeout(r, 50));
      setReportLoading({ type: 'pdf', progress: 98, message: 'Saving PDF file to disk...' });
      doc.save(fileName);
      console.log("PDF saved successfully");
      
      setReportLoading({ type: 'pdf', progress: 100, message: 'Export complete!' });
      await new Promise(r => setTimeout(r, 200));
    } catch (error) {
      console.error("PDF Export failed:", error);
      alert("Failed to download PDF. Please try again.");
    } finally {
      setReportLoading(null);
      setShowReportsMenu(false);
    }
  };

  const processFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0 || !activeBookId) return;

    const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);

    // Limit to 6 images as per user request
    const filesToProcess = Array.from(files).slice(0, 6) as File[];

    setIsUploading(true);
    setUploadingMessage('Detecting bills with TrackBook AI...');
    setError(null);

    try {
      if (aiMode === 'merge' && filesToProcess.length > 1) {
        setUploadingMessage('Merging and detecting bills...');
        const imagesData: { base64: string, mimeType: string, raw: string | File }[] = [];
        
        for (const file of filesToProcess) {
          const isImage = file.type && file.type.startsWith('image/');
          let processedFile: File;

          if (isImage) {
            const prepared = await compressImage(file);
            processedFile = prepared === file
              ? file
              : new File([prepared], file.name || 'attachment.jpg', { type: prepared.type || file.type || 'image/jpeg' });
          } else {
            processedFile = file;
          }
          
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(processedFile);
          });
          
          imagesData.push({
            base64: base64.split(',')[1],
            mimeType: processedFile.type || 'image/jpeg',
            raw: processedFile
          });
        }

        console.log('[processFiles] Querying Gemini receipt parser for merged receipts...');
        const result = await parseMultipleReceipts(imagesData.map(img => ({ base64: img.base64, mimeType: img.mimeType })));
        
        if (result) {
          setUploadingMessage('Uploading merged bills to TrackBook Cloud...');
          console.log('[processFiles] Uploading receipt documents to Cloudinary store...');
          
          const cloudinaryUrls: string[] = [];
          for (const img of imagesData) {
            try {
              const u = await uploadToCloudinary(img.raw, cloudinaryFolder);
              cloudinaryUrls.push(u);
            } catch (err: any) {
              console.error('[processFiles] Merged Cloudinary upload error:', err);
              throw new Error(`Cloudinary upload failed: ${err.message || err}`);
            }
          }

          const newTransactionId = safeUUID();

          if (supabase && session) {
            setUploadingMessage('Registering transaction in database...');
            console.log('[processFiles] Inserting entry to database:', { id: newTransactionId });
            try {
              const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;
              const payload: any = {
                id: newTransactionId,
                cashbook_id: activeBookId,
                user_id: session.user.id,
                user_name: effectiveUserName,
                amount: result.amount,
                type: result.type,
                description: result.description,
                category: result.category,
                mode: 'Online',
                date: safeToISOString(parseAIDate(result.date)),
                source: 'AI'
              };

              // Try with image_layout first
              const { error: entryError } = await supabase.from('entries').insert([{ ...payload, image_layout: 'merge' }]);
              
              if (entryError) {
                if (entryError.code === '42703' || entryError.message?.includes('column "image_layout" does not exist') || entryError.message?.includes('column "source" does not exist')) {
                  console.warn('[processFiles] image_layout or source missing in schema, retrying fallback...');
                  const fallbackPayload = { ...payload };
                  delete fallbackPayload.source;
                  const { error: retryError } = await supabase.from('entries').insert([fallbackPayload]);
                  if (retryError) throw retryError;
                } else {
                  throw entryError;
                }
              }

              if (cloudinaryUrls.length > 0) {
                console.log('[processFiles] Saving AI attachments rows...');
                const aiAttachmentInserts = await Promise.all(
                  cloudinaryUrls.map(async (url) => {
                    const validated = await validateAndResolveCloudinaryUrl(url, session.user);
                    return {
                      entry_id: newTransactionId,
                      user_id: session.user.id,
                      file_url: validated,
                      file_name: 'ai_merged_bill',
                      file_type: 'image'
                    };
                  })
                );
                const { error: attachError } = await supabase.from('ai_attachments').insert(aiAttachmentInserts);
                if (attachError) throw attachError;
              }

              console.log('[processFiles] Completed insertions, triggering database refetch...');
              await fetchData();
            } catch (error: any) {
              console.error('[processFiles] Error syncing merged AI entry (detailed):', error);
              const msg = error.message || 'Unknown error';
              setError(`Database Sync Error: ${msg}. Please ensure your Supabase "amount" column supports decimals.`);
            }
          } else {
            // Local fallback
            const newTransaction: Transaction = {
              id: newTransactionId,
              amount: result.amount,
              type: result.type,
              description: result.description,
              category: result.category,
              mode: 'Online',
              date: parseAIDate(result.date),
              images: cloudinaryUrls,
              isAi: true,
              imageLayout: 'merge',
              source: 'AI'
            };
            setBooks(prev => prev.map(b => 
              b.id === activeBookId 
                ? { ...b, transactions: [newTransaction, ...b.transactions] }
                : b
            ));
          }
        }
      } else {
        let completed = 0;
        const total = filesToProcess.length;
        
        for (const file of filesToProcess) {
          setUploadingMessage(`Detecting bill ${completed + 1}/${total}...`);
          
          const isImage = file.type && file.type.startsWith('image/');
          let processedFile: File;

          if (isImage) {
            const prepared = await compressImage(file);
            processedFile = prepared === file
              ? file
              : new File([prepared], file.name || 'attachment.jpg', { type: prepared.type || file.type || 'image/jpeg' });
          } else {
            processedFile = file;
          }
          
          await new Promise<void>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('File reading failed'));
            reader.onloadend = async () => {
              try {
                const base64String = (reader.result as string).split(',')[1];
                console.log(`[processFiles] Uploading file ${completed + 1}/${total} to Gemini...`);
                const result = await parseReceipt(base64String, processedFile.type || 'image/jpeg');
                
                if (result) {
                  setUploadingMessage(`Uploading receipt ${completed + 1}/${total} to TrackBook Cloud...`);
                  console.log(`[processFiles] Uploading file ${completed + 1}/${total} to Cloudinary...`);
                  
                  let cloudinaryUrl = '';
                  try {
                    cloudinaryUrl = await uploadToCloudinary(processedFile, cloudinaryFolder);
                  } catch (err: any) {
                    console.error('[processFiles] Single Cloudinary upload failed:', err);
                    throw new Error(`Cloudinary file upload failed: ${err.message || err}`);
                  }

                  const newTransactionId = safeUUID();
                  completed++;
                  
                  if (supabase && session) {
                    setUploadingMessage(`Saving bill ${completed}/${total} (SQL)...`);
                    try {
                      const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;
                      const payload: any = {
                        id: newTransactionId,
                        cashbook_id: activeBookId,
                        user_id: session.user.id,
                        user_name: effectiveUserName,
                        amount: result.amount,
                        type: result.type,
                        description: result.description,
                        category: result.category,
                        mode: 'Online',
                        date: safeToISOString(parseAIDate(result.date)),
                        source: 'AI'
                      };

                      // Try with image_layout first
                      const { error: entryError } = await supabase.from('entries').insert([{ ...payload, image_layout: 'split' }]);
                      
                      if (entryError) {
                        if (entryError.code === '42703' || entryError.message?.includes('column "image_layout" does not exist') || entryError.message?.includes('column "source" does not exist')) {
                          const fallbackPayload = { ...payload };
                          delete fallbackPayload.source;
                          const { error: retryError } = await supabase.from('entries').insert([fallbackPayload]);
                          if (retryError) throw retryError;
                        } else {
                          throw entryError;
                        }
                      }

                      console.log('[processFiles] Saving single AI image attachment row...');
                      const validatedSingleUrl = await validateAndResolveCloudinaryUrl(cloudinaryUrl, session.user);
                      const aiAttachmentInserts = [{
                        entry_id: newTransactionId,
                        user_id: session.user.id,
                        file_url: validatedSingleUrl,
                        file_name: 'ai_detected_bill',
                        file_type: 'image'
                      }];
                      const { error: attachError } = await supabase.from('ai_attachments').insert(aiAttachmentInserts);
                      if (attachError) throw attachError;
                      
                    } catch (error: any) {
                      console.error('[processFiles] Error syncing AI entry:', error);
                      const msg = error.message || 'Unknown error';
                      setError(`AI Sync Error: ${msg}. Your Supabase "amount" column likely needs to be changed to DECIMAL.`);
                    }
                  } else {
                    // Local fallback
                    const newTransaction: Transaction = {
                      id: newTransactionId,
                      amount: result.amount,
                      type: result.type,
                      description: result.description,
                      category: result.category,
                      mode: 'Online',
                      date: parseAIDate(result.date),
                      images: [cloudinaryUrl],
                      isAi: true,
                      imageLayout: 'split',
                      source: 'AI'
                    };
                    setBooks(prev => prev.map(b => 
                      b.id === activeBookId 
                        ? { ...b, transactions: [newTransaction, ...b.transactions] }
                        : b
                    ));
                  }
                }
                resolve();
              } catch (err) {
                console.error('Error in file processing callback:', err);
                reject(err);
              }
            };
            reader.readAsDataURL(processedFile);
          });
        }

        // Fetch everything freshly to finalize the batch update
        if (supabase && session && completed > 0) {
          setUploadingMessage('Syncing backend changes...');
          await fetchData();
        }
      }

      setIsUploading(false);
      setShowDropZone(false);
    } catch (error: any) {
      console.error("[processFiles] Upload/AI chain failed:", error);
      setIsUploading(false);
      setShowDropZone(false);
      setError(error.message || 'Processing failed');
    }
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  const startAiUploadReceiptParsing = async (filesInput: File | File[] | FileList) => {
    if (!activeBookId) return;

    let files: File[] = [];
    if (filesInput instanceof File) {
      files = [filesInput];
    } else if (filesInput instanceof FileList) {
      files = Array.from(filesInput);
    } else if (Array.isArray(filesInput)) {
      files = filesInput;
    }

    if (files.length === 0) return;

    // Limit to 6 receipts as per user request
    const filesToScan = files.slice(0, 6);
    setSelectedFiles(filesToScan);

    // Auto-detect task name (BUG 3: Food vs Travel Receipts)
    const isFood = filesToScan.some(f => 
      f.name.toLowerCase().includes('food') || 
      f.name.toLowerCase().includes('restaurant') || 
      f.name.toLowerCase().includes('meal') || 
      f.name.toLowerCase().includes('cafe') || 
      f.name.toLowerCase().includes('swiggy') || 
      f.name.toLowerCase().includes('zomato')
    ) || (isHandwritten && handwrittenIsFood);

    const taskName = isFood ? "Food Receipts" : "Travel Receipts";

    // Transition the wizard modal to the scanning/loading step
    setAiConstructionModal('upload');
    setAiWorkflowStep('scanning');

    // Increment uploaded counts today
    for (let i = 0; i < filesToScan.length; i++) {
      incrementUploadedCount();
    }

    // Enqueue the AI Scan Task in the background queue
    const taskId = await backgroundExportManager.enqueueAiScanTask(
      activeBookId,
      activeBook?.name || 'Cashbook',
      filesToScan,
      taskName,
      aiGroupSize,
      isHandwritten,
      handwrittenTime,
      handwrittenIsFood
    );
    setActiveAiTaskId(taskId);
  };

  const handleSaveAiEntry = async () => {
    if (!activeBookId) return;
    setIsUploading(true);
    setError(null);

    const amountNum = parseFloat(aiAmount) || 0;
    
    // Parse the date (which is in DD-MM-YYYY format) explicitly in IST
    const parts = aiDate.split('-');
    let dateObj = new Date();
    if (parts.length === 3) {
      const p0 = parseInt(parts[0], 10);
      const p1 = parseInt(parts[1], 10);
      const p2 = parseInt(parts[2], 10);
      if (!isNaN(p0) && !isNaN(p1) && !isNaN(p2)) {
        dateObj = p0 > 1900 ? createISTDate(p0, p1, p2) : createISTDate(p2, p1, p0);
      }
    }

    const tempId = safeUUID();
    const cloudinaryFolder = await getUserCloudinaryFolder(session?.user);

    const localBlobUrl = aiFilePreviewUrl;
    const imagesToStore = localBlobUrl ? [localBlobUrl] : [];

    const ocrData = {
      merchant: aiMerchant,
      billType: aiBillType,
      extractedTime: aiTime,
      mealType: aiMealType,
      groupSize: aiGroupSize,
      ocr_confidence: aiOcrConfidence,
      ocr_duration_ms: aiOcrDuration
    };

    const newTransaction: Transaction = {
      id: tempId,
      amount: amountNum,
      type: 'out', // Expense
      description: aiDescription,
      category: aiCategory || 'General',
      mode: 'Online',
      date: dateObj,
      images: imagesToStore,
      imageLayout: 'split',
      isAi: true
    };

    // Cache the attachments
    attachmentCache.set(tempId, { images: imagesToStore, isAi: true });

    // Update entriesCache
    const currCached = entriesCache.get(activeBookId) || [];
    entriesCache.set(activeBookId, [{ 
      id: tempId, 
      amount: amountNum, 
      type: 'out', 
      description: aiDescription, 
      category: aiCategory || 'General', 
      mode: 'Online', 
      date: dateObj, 
      image_layout: 'split',
      user_id: session?.user?.id,
      cashbook_id: activeBookId
    }, ...currCached]);

    // Instantly add to State
    setBooks(prevBooks => prevBooks.map(b => 
      b.id === activeBookId 
        ? { ...b, transactions: [newTransaction, ...b.transactions] }
        : b
    ));

    // Run direct database updates in background!
    incrementProcessedCount(1);
    if (supabase && session) {
      const savedAmount = amountNum;
      const savedDescription = aiDescription;
      const savedCategory = aiCategory;
      const savedBillType = aiBillType;
      const savedDateObj = dateObj;
      const savedFile = aiFile;
      const savedCloudinaryUrl = aiCloudinaryUrl;

      (async () => {
        try {
          let imageUrl = savedCloudinaryUrl;
          if (!imageUrl && savedFile) {
            imageUrl = await uploadToCloudinary(savedFile, cloudinaryFolder);
          }

          const effectiveUserName = userName || session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null;
          const payload: any = {
            id: tempId,
            cashbook_id: activeBookId,
            user_id: session.user.id,
            user_name: effectiveUserName,
            amount: savedAmount,
            type: 'out',
            description: savedDescription,
            category: savedCategory || 'General',
            mode: 'Online',
            date: safeToISOString(savedDateObj),
            image_layout: 'split'
          };

          const { error: entryError } = await supabase.from('entries').insert([payload]);
          if (entryError) {
            if (entryError.code === '42703' || entryError.message?.includes('column "image_layout" does not exist')) {
              delete payload.image_layout;
              const { error: retryError } = await supabase.from('entries').insert([payload]);
              if (retryError) throw retryError;
            } else {
              throw entryError;
            }
          }

          if (imageUrl) {
            const validatedUrl = await validateAndResolveCloudinaryUrl(imageUrl, session.user);
            const aiAttachmentInserts = [{
              entry_id: tempId,
              user_id: session.user.id,
              file_url: validatedUrl,
              file_name: JSON.stringify({
                original_name: savedFile?.name || 'receipt',
                ocr: ocrData,
                classification: savedBillType,
                groupSize: aiGroupSize
              }),
              file_type: 'image'
            }];
            await supabase.from('ai_attachments').insert(aiAttachmentInserts);
          }
          await fetchData();
        } catch (dbErr) {
          console.error('[AI Save BG] Database sync error:', dbErr);
        }
      })();
    }

    // Shift queue for next handwritten bill if available
    const nextIndex = currentQueueIndex + 1;
    if (nextIndex < handwrittenQueue.length) {
      setCurrentQueueIndex(nextIndex);
      const nextItem = handwrittenQueue[nextIndex];
      setAiAmount(String(nextItem.result.amount));
      setAiMerchant(nextItem.result.merchant || 'Unknown Vendor');
      setAiBillType(nextItem.result.billType || 'Food');
      setAiCategory(nextItem.result.category || 'Food');
      setAiDate(nextItem.result.date || '27-05-2026');
      setAiTime(nextItem.result.time || '12:00 PM');
      setAiMealType(nextItem.result.mealType || '');
      setAiDescription(nextItem.result.description || 'Food Expense');
      setAiOcrConfidence(nextItem.result.ocr_confidence ?? 100);
      setAiOcrDuration(nextItem.result.ocr_duration_ms ?? 0);
      setAiAnalytics(nextItem.result.analytics || null);
      setAiCloudinaryUrl(nextItem.result.cloudinaryUrl || '');
      setAiFile(nextItem.file);
      setAiFilePreviewUrl(nextItem.previewUrl);
      setIsUploading(false); // Let user edit next
    } else {
      // Completed last entry, transition to completion screen
      setAiWorkflowStep('completion');
      setIsUploading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await processFiles(e.target.files);
    }
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  if (isLoading) {
    return null;
  }

  return (
    <div className={cn(
      "min-h-screen transition-colors duration-300",
      theme === 'dark' ? "bg-black text-slate-100" : "bg-slate-50 text-black"
    )}>
      {/* Error Alert */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-rose-500 text-white px-4 py-2 text-center text-sm font-medium flex items-center justify-center gap-2 sticky top-0 z-[60] flex-wrap"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="hover:bg-white/20 rounded p-0.5 transition-colors cursor-pointer outline-none border-none">
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dynamic Session Restored Alert */}
      <AnimatePresence>
        {restoredMessage && (
          <motion.div
            initial={{ height: 0, opacity: 0, y: -20 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -20 }}
            className="bg-emerald-600 dark:bg-emerald-700 text-white px-4 py-3 text-center text-xs sm:text-xs font-bold flex items-center justify-center gap-2 sticky top-0 z-[60] shadow-md tracking-wide"
          >
            <CheckSquare size={16} />
            <span>{restoredMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Component */}
      {!activeBookId && (
        <header className={cn(
          "border-b sticky top-0 z-50 px-4 h-14 sm:h-16 transition-colors duration-300",
          theme === 'dark' ? "bg-black border-zinc-900" : "bg-white border-slate-100"
        )}>
          <div className="max-w-[98%] mx-auto h-full flex items-center justify-between gap-2 sm:gap-4">
            
            {/* Left: Logo */}
            <div 
              onClick={() => { vibrate(); setActiveBookId(null); }}
              className="flex items-center shrink-0 cursor-pointer select-none"
            >
              <div 
                className="flex items-center leading-none text-base sm:text-lg tracking-normal"
                style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 400 }}
              >
                <span className="text-indigo-600 dark:text-indigo-400">Track</span>
                <span className={cn(
                  "transition-colors duration-300",
                  theme === 'dark' ? "text-slate-100" : "text-slate-800"
                )}>Book</span>
              </div>
            </div>

            {/* Center: Desktop Search (Centered) */}
            <div className="hidden sm:flex flex-1 justify-center px-4">
              <div data-tour="home-search" className="w-full max-w-md relative group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={18} />
                <input 
                  type="text"
                  placeholder="Search your books..."
                  value={searchQueryInput}
                  onChange={(e) => setSearchQueryInput(e.target.value)}
                  className={cn(
                    "w-full pl-10 pr-4 py-2 border-none rounded-full focus:ring-2 focus:ring-indigo-500 outline-none transition-all",
                    theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-100 text-black"
                  )}
                />
              </div>
            </div>

            {/* Right: Mobile Search Icon + Profile Dropdown */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Mobile Search Button (Right side) */}
              <button 
                data-tour="home-search"
                onClick={() => { vibrate(); setIsSearchExpanded(true); }}
                className="sm:hidden p-2 text-slate-400 hover:text-indigo-600 transition-colors"
                aria-label="Search books"
              >
                <Search size={20} />
              </button>

              {/* Inline Download Center Trigger (Prevent absolute-position overlaps) */}
              <DownloadCenterTrigger theme={theme} isOpen={showDownloadCenter} setIsOpen={setShowDownloadCenter} />

              <div className="relative shrink-0" ref={dropdownRef}>
                <button 
                  data-tour="profile-menu"
                  onClick={() => { vibrate(); setIsProfileOpen(!isProfileOpen); }}
                  className="flex items-center gap-1.5 sm:gap-2 p-1 pr-2 sm:pr-3 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                >
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-xs sm:text-sm">
                    {userName && userName.length > 0 ? userName[0].toUpperCase() : 'U'}
                  </div>
                  <ChevronDown size={14} className={cn("text-slate-400 transition-transform", isProfileOpen && "rotate-180")} />
                </button>

                <AnimatePresence>
                  {isProfileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className={cn(
                        "absolute right-0 mt-2 w-64 rounded-2xl shadow-2xl border p-2 z-50 transition-colors duration-300",
                        theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                      )}
                    >
                      <div className={cn(
                        "p-3 border-b mb-2 transition-colors duration-300",
                        theme === 'dark' ? "border-zinc-800" : "border-slate-100"
                      )}>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Signed in as</p>
                        <p className={cn(
                          "font-bold truncate transition-colors duration-300",
                          theme === 'dark' ? "text-slate-100" : "text-black"
                        )}>{userName}</p>
                        {userPhoneVerified && (
                          <div className="flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[8.5px] font-extrabold uppercase tracking-widest bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/40 dark:border-emerald-900/30 w-fit">
                            ✓ Verified Mobile Number
                          </div>
                        )}
                      </div>

                      <button 
                        onClick={(e) => { vibrate(); toggleTheme(e); }}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-xl transition-all",
                          theme === 'dark' ? "hover:bg-zinc-900 text-slate-300" : "hover:bg-slate-50 text-black"
                        )}
                      >
                        <div className="flex items-center gap-3 flex-1">
                          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                          <span className="font-medium text-left">Appearance</span>
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {theme}
                        </div>
                      </button>

                      <button 
                        onClick={() => { setIsHelpOpen(true); setIsProfileOpen(false); }}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-xl transition-all",
                          theme === 'dark' ? "hover:bg-zinc-900 text-slate-300" : "hover:bg-slate-50 text-black"
                        )}
                      >
                        <HelpCircle size={18} />
                        <span className="font-medium flex-1 text-left">Help & Support</span>
                      </button>

                      <button 
                        onClick={() => { setIsEditingName(true); setIsProfileOpen(false); }}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-xl transition-all",
                          theme === 'dark' ? "hover:bg-zinc-900 text-slate-300" : "hover:bg-slate-50 text-black"
                        )}
                      >
                        <Settings size={18} />
                        <span className="font-medium flex-1 text-left">Profile Settings</span>
                      </button>

                      <button 
                        onClick={handleReplayTour}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-xl transition-all",
                          theme === 'dark' ? "hover:bg-zinc-900 text-indigo-400" : "hover:bg-indigo-50/70 text-indigo-700"
                        )}
                      >
                        <Compass size={18} />
                        <span className="font-medium flex-1 text-left">Replay App Tutorial</span>
                      </button>

                      <button 
                        onClick={handleSignOut}
                        className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-600 transition-all"
                      >
                        <LogOut size={18} />
                        <span className="font-medium flex-1 text-left">Sign Out</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Mobile Search Overlay */}
          <AnimatePresence>
            {isSearchExpanded && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={cn(
                  "absolute inset-0 z-[60] px-4 flex items-center gap-2 transition-colors duration-300",
                  theme === 'dark' ? "bg-black" : "bg-white"
                )}
              >
                <button onClick={() => setIsSearchExpanded(false)} className="p-2 text-slate-400 hover:text-indigo-600">
                  <ArrowLeft size={20} />
                </button>
                <input 
                  autoFocus
                  type="text"
                  placeholder="Search books..."
                  value={searchQueryInput}
                  onChange={(e) => setSearchQueryInput(e.target.value)}
                  className={cn(
                    "flex-1 rounded-full py-2 px-4 outline-none text-sm transition-all",
                    theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-100 text-black"
                  )}
                />
                {searchQueryInput && (
                  <button onClick={() => { setSearchQueryInput(''); setSearchQuery(''); }} className="p-2 text-slate-400">
                    <X size={18} />
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </header>
      )}

      {/* Main Content Area */}
      <main className="w-full mx-auto p-2 sm:p-4 lg:p-6 lg:px-6 xl:px-10">
        <AnimatePresence mode="wait">
          {!activeBookId ? (
            /* PAGE 1: HOME / BOOKS LIST */
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              {/* User Welcome Section */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5 sm:space-y-1">
                    <h2 className={cn(
                      "text-2xl sm:text-3xl font-bold transition-colors duration-300 flex items-center gap-2 flex-wrap",
                      theme === 'dark' ? "text-slate-100" : "text-slate-800"
                    )}>
                      Hello, <span className="text-indigo-600 dark:text-indigo-400">{userName}</span>!
                      {userPhoneVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/40 dark:border-emerald-900/30">
                          ✓ Verified
                        </span>
                      )}
                    </h2>
                    <p className={cn(
                      "text-sm sm:text-base transition-colors duration-300",
                      theme === 'dark' ? "text-slate-400" : "text-slate-500"
                    )}>Welcome back to your financial dashboard.</p>
                </div>

                <div className="flex items-center gap-3 sm:gap-4">
                  {selectedBooks.size > 0 ? (
                    <button
                      onClick={() => { vibrate(); setShowBulkDeleteConfirm(true); setDeleteConfirmed(false); }}
                      className={cn(
                        "flex-1 sm:flex-none py-2 sm:py-2.5 px-4 sm:px-6 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 text-sm sm:text-base animate-in fade-in zoom-in duration-200",
                        theme === 'dark' ? "shadow-none" : "shadow-lg shadow-rose-100"
                      )}
                    >
                      <Trash2 size={18} />
                      Delete ({selectedBooks.size})
                    </button>
                  ) : (
                    books.length > 0 && (
                      <button
                        data-tour="create-book"
                        onClick={() => { vibrate(); setIsCreatingBook(true); }}
                        className={cn(
                          "group/shortcut relative flex-1 sm:flex-none py-2 sm:py-2.5 px-4 sm:px-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 text-sm sm:text-base hover:scale-[1.02] active:scale-[0.98] duration-200 cursor-pointer",
                          theme === 'dark' ? "shadow-none" : "shadow-lg shadow-indigo-100"
                        )}
                      >
                        <Plus size={18} />
                        Create a Book
                        <span className="hidden lg:group-hover/shortcut:flex absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-slate-800 text-white text-[10px] rounded shadow-lg whitespace-nowrap items-center gap-1 z-50">
                          Press <kbd className="bg-slate-700 px-1 rounded">C</kbd> + <kbd className="bg-slate-700 px-1 rounded">B</kbd>
                        </span>
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Books Section */}
              {filteredBooks.length === 0 ? (
                <div className={cn(
                  "flex flex-col items-center justify-center py-8 sm:py-12 text-center space-y-4 sm:space-y-6 border rounded-[24px] sm:rounded-[32px] shadow-sm mx-auto max-w-md transition-colors duration-300",
                  theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                )}>
                  <div className={cn(
                    "w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-colors duration-300",
                    theme === 'dark' ? "bg-indigo-950/30 text-indigo-400" : "bg-indigo-50 text-indigo-600"
                  )}>
                    <BookOpen size={24} className="sm:w-8 sm:h-8" />
                  </div>
                  <div className="space-y-1 sm:space-y-2 px-4">
                    <h3 className={cn(
                      "text-lg sm:text-xl font-black transition-colors duration-300",
                      theme === 'dark' ? "text-slate-100" : "text-slate-800"
                    )}>No Cashbooks Yet</h3>
                    <p className={cn(
                      "max-w-[200px] sm:max-w-xs mx-auto text-[10px] sm:text-xs transition-colors duration-300",
                      theme === 'dark' ? "text-slate-500" : "text-slate-400"
                    )}>Start your financial journey by creating your first cashbook today.</p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-2 w-full justify-center">
                    <button
                      data-tour="create-book"
                      onClick={() => { vibrate(); setIsCreatingBook(true); }}
                      className={cn(
                        "w-full sm:w-auto py-2 sm:py-2.5 px-5 sm:px-8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 active:scale-95 text-xs sm:text-sm cursor-pointer",
                        theme === 'dark' ? "shadow-none" : "shadow-xl shadow-indigo-100"
                      )}
                    >
                      <Plus size={16} />
                      Create a Book
                    </button>
                  </div>
                </div>
              ) : (
                /* FULL-WIDTH CASHBOOK LIST WITH SEPARATOR LINES */
                <div data-tour="books-list" className="w-full border border-slate-200 dark:border-zinc-800 divide-y divide-slate-200 dark:divide-zinc-800 bg-white dark:bg-zinc-950 rounded-none shadow-xs">
                  {filteredBooks.map((book, idx) => {
                    const displayInfo = getBookDisplayInfo(book);
                    const isTourTargetBook =
                      (tourCreatedBookId && book.id === tourCreatedBookId) ||
                      (!tourCreatedBookId && idx === 0);
                    return (
                      <CashbookListCard
                        key={book.id}
                        book={book}
                        displayInfo={displayInfo}
                        selected={selectedBooks.has(book.id)}
                        justEdited={justEditedBookId === book.id}
                        theme={theme}
                        canDelete={(book as any).role !== 'Viewer'}
                        dataTour={isTourTargetBook ? 'tour-open-book' : undefined}
                        onTouchStart={onTouchStartBook}
                        onTouchEnd={onTouchEndBook}
                        onPress={handleBookPress}
                        onEdit={(b, e) => {
                          e.stopPropagation();
                          setIsEditingBook(b.id);
                          setEditBookName(b.name);
                        }}
                        onDelete={(id, e) => {
                          e.stopPropagation();
                          vibrate(50);
                          setDeleteConfirmId(id);
                          setDeleteConfirmed(false);
                        }}
                        onOpen={handleSelectBook}
                      />
                    );
                  })}
                </div>
              )}
            </motion.div>
          ) : (
            /* PAGE 2: INDIVIDUAL CASHBOOK VIEW */
            <motion.div
              key="cashbook"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full space-y-4 sm:space-y-6 pb-[180px] lg:pb-16"
            >
              {/* STICKY TOP CONTROLS SECTION */}
              <div className={cn(
                "sticky top-0 z-30 transition-colors duration-300 border-b",
                "-mt-2 pt-2 -mx-2 px-2 pb-3 mb-2",
                "sm:-mt-4 sm:pt-4 sm:-mx-4 sm:px-4 sm:pb-4 sm:mb-4",
                "lg:-mt-6 lg:pt-6 lg:-mx-6 lg:px-6 lg:pb-5 lg:mb-5",
                "xl:-mx-10 xl:px-10",
                "space-y-2.5 sm:space-y-4 shadow-sm",
                theme === 'dark' ? "bg-black/95 backdrop-blur-md border-zinc-900" : "bg-slate-50/95 backdrop-blur-md border-slate-200"
              )}>
                {/* Header Actions */}
                <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 sm:gap-4">
                <div className="flex items-center gap-1.5 sm:gap-2.5">
                  <button 
                    data-tour="book-back-btn"
                    onClick={() => {
                      vibrate();
                      if (currentTabName !== 'entries') {
                        const slug = getBookSlug(activeBook?.name || '', activeBook?.id || '');
                        navigate(`/cashbooks/${slug}/entries`);
                      } else {
                        handleSelectBook(null);
                      }
                    }}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-450 transition-colors shrink-0"
                  >
                    <ArrowLeft size={22} className="sm:w-[24px] sm:h-[24px]" />
                  </button>
                  <div className="flex items-center font-sans font-bold text-base sm:text-lg tracking-tight select-none leading-none">
                    <h2 className={cn(
                      "font-black truncate max-w-[160px] sm:max-w-[280px] md:max-w-none transition-colors duration-300 text-slate-900 dark:text-slate-100",
                    )}>{activeBook?.name}</h2>
                  </div>
                </div>
                </div>
                
                {/* Right actions: Import Entries Dropdown + 3-Lines Menu */}
                <div className="flex items-center gap-1.5 sm:gap-2.5">

                  {/* Import Entries Dropdown Button (Brought out to entries page right next to processing bar) */}
                  <div className="relative" ref={importMenuRef}>
                    <button
                      type="button"
                      data-tour="import-entries"
                      onClick={() => setShowImportDropdown(!showImportDropdown)}
                      className={cn(
                        "p-2 rounded-xl transition-all cursor-pointer flex items-center gap-1 active:scale-95 duration-150 shrink-0",
                        theme === 'dark'
                          ? "bg-transparent text-slate-400 hover:text-white hover:bg-zinc-800/40"
                          : "bg-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-200/40"
                      )}
                      aria-label="Import Entries"
                      title="Import Entries"
                    >
                      <DownloadCloud size={20} className="shrink-0 text-indigo-500" />
                      <span className="hidden md:inline text-xs font-bold">Import</span>
                      <ChevronDown size={13} className="text-slate-400" />
                    </button>

                    <AnimatePresence>
                      {showImportDropdown && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.95 }}
                          className={cn(
                            "absolute right-0 mt-2 w-56 rounded-2xl shadow-2xl p-1.5 z-[110] border backdrop-blur-xl",
                            theme === 'dark' ? "bg-zinc-950/95 border-zinc-900 text-white" : "bg-white/95 border-slate-200 text-slate-900"
                          )}
                        >
                          <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-zinc-500">
                            Import Options
                          </div>

                          <button
                            type="button"
                            data-tour="import-by-code-btn"
                            onClick={() => {
                              setShowImportDropdown(false);
                              setShowImportModal(true);
                            }}
                            className={cn(
                              "w-full flex items-center gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left text-xs mb-1",
                              theme === 'dark' ? "hover:bg-zinc-900 text-slate-200" : "hover:bg-slate-100 text-slate-800"
                            )}
                          >
                            <Code2 size={15} className="text-amber-500 shrink-0" />
                            <div>
                              <p className="font-bold text-xs">Import by TrackBook Code</p>
                              <p className="text-[10px] text-slate-400">Restore via 5-char share code</p>
                            </div>
                          </button>

                          <button
                            type="button"
                            data-tour="import-by-excel-btn"
                            onClick={() => {
                              setShowImportDropdown(false);
                              setExcelPreviewRows([]);
                              setExcelDetectedColumns([]);
                              setExcelError(null);
                              setExcelSuccessCount(null);
                              setShowExcelImportModal(true);
                            }}
                            className={cn(
                              "w-full flex items-center gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left text-xs",
                              theme === 'dark' ? "hover:bg-zinc-900 text-slate-200" : "hover:bg-slate-100 text-slate-800"
                            )}
                          >
                            <FileSpreadsheet size={15} className="text-emerald-500 shrink-0" />
                            <div>
                              <p className="font-bold text-xs">Import by Excel</p>
                              <p className="text-[10px] text-slate-400">Upload .xlsx, .xls or .csv</p>
                            </div>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* 3-Lines (Hamburger) Book Actions Menu */}
                  <div className="relative" ref={bookMenuRef}>
                    <button 
                      data-tour="book-menu"
                      onClick={() => setShowBookMenu(!showBookMenu)}
                      className={cn(
                        "p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center active:scale-95 duration-150 shrink-0",
                        theme === 'dark' 
                          ? "bg-transparent text-slate-400 hover:text-white hover:bg-zinc-800/40" 
                          : "bg-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-200/40"
                      )}
                      aria-label="Book Options"
                      title="Book Menu"
                    >
                      <Menu size={22} />
                    </button>
                  <AnimatePresence>
                    {showBookMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className={cn(
                          "absolute right-0 mt-2 w-52 rounded-2xl shadow-2xl p-1.5 z-50 border backdrop-blur-xl transition-all",
                          theme === 'dark' 
                            ? "bg-zinc-950/95 border-zinc-900 text-white" 
                            : "bg-white/95 border-slate-200 text-slate-900"
                        )}
                      >
                        {/* Navigation Section */}
                        <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-zinc-500">
                          View Sections
                        </div>
                        {[
                          { id: 'entries', label: 'Entries', icon: List },
                          { id: 'reports', label: 'Reports', icon: FileText }
                        ].map((tab) => {
                          const isActive = currentTabName === tab.id;
                          const Icon = tab.icon;
                          return (
                            <button
                              key={tab.id}
                              data-tour={tab.id === 'reports' ? 'book-menu-reports' : undefined}
                              onClick={() => {
                                setShowBookMenu(false);
                                vibrate();
                                const slug = getBookSlug(activeBook?.name || '', activeBook?.id || '');
                                navigate(`/cashbooks/${slug}/${tab.id}`);
                              }}
                              className={cn(
                                "w-full flex items-center gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left shadow-sm text-xs border mb-1 last:mb-0",
                                isActive 
                                  ? theme === 'dark'
                                    ? "bg-indigo-950/40 border-indigo-900/60 text-indigo-400 font-extrabold"
                                    : "bg-indigo-50/60 border-indigo-100/80 text-indigo-700 font-extrabold"
                                  : theme === 'dark'
                                    ? "bg-transparent border-transparent text-slate-300 hover:bg-zinc-900 hover:border-zinc-805"
                                    : "bg-transparent border-transparent text-slate-700 hover:bg-slate-50 hover:border-slate-105"
                              )}
                            >
                              <Icon size={14} className={cn("shrink-0", isActive ? "text-indigo-500" : "opacity-70 dark:opacity-80")} />
                              <span>{tab.label}</span>
                            </button>
                          );
                        })}

                        <div className={cn(
                          "my-1.5 border-t",
                          theme === 'dark' ? "border-zinc-800" : "border-slate-100"
                        )} />

                        <button
                          type="button"
                          onClick={handleReplayTour}
                          className={cn(
                            "w-full flex items-center gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left text-xs font-semibold",
                            theme === 'dark'
                              ? "text-indigo-400 hover:bg-zinc-900"
                              : "text-indigo-700 hover:bg-indigo-50/70"
                          )}
                        >
                          <Compass size={14} className="shrink-0" />
                          <span>Replay App Tutorial</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {currentTabName === 'entries' && (
              <>
                {/* Mobile Summary Card (Reference Image Style) */}
              <div data-tour="summary-cards" className={cn(
                "lg:hidden rounded-2xl border shadow-sm overflow-hidden transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
              )}>
                <div className="p-3 px-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className={cn(
                      "text-sm font-bold transition-colors duration-300",
                      theme === 'dark' ? "text-slate-100" : "text-black"
                    )}>Net Balance</h3>
                    <p className={cn(
                      "font-black transition-colors duration-300",
                      theme === 'dark' ? "text-slate-100" : "text-black",
                      "text-sm"
                    )}>
                      {formatCurrency(totals.net)}
                    </p>
                  </div>
                  
                  <div className={cn(
                    "space-y-1.5 pt-1.5 border-t transition-colors duration-300",
                    theme === 'dark' ? "border-zinc-800" : "border-slate-50"
                  )}>
                    <div className="flex items-center justify-between">
                      <p className={cn(
                        "text-xs font-bold transition-colors duration-300",
                        theme === 'dark' ? "text-slate-400" : "text-slate-500"
                      )}>Total In (+)</p>
                      <p className={cn(
                        "font-black text-emerald-600",
                        "text-xs"
                      )}>{formatCurrency(totals.in)}</p>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className={cn(
                        "text-xs font-bold transition-colors duration-300",
                        theme === 'dark' ? "text-slate-400" : "text-slate-500"
                      )}>Total Out (-)</p>
                      <p className={cn(
                        "font-black text-rose-600",
                        "text-xs"
                      )}>{formatCurrency(totals.out)}</p>
                    </div>
                  </div>
                </div>

              </div>

              {/* Action Buttons Row (Desktop Only) */}
              <div data-tour="add-entry" className="hidden lg:flex items-center gap-3">
                <button
                  data-tour="cash-in-btn"
                  onClick={() => { vibrate(); setShowForm('in'); setTransactionDate(safeToDateTimeLocal(new Date())); }}
                  className={cn(
                    "group/shortcut relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all active:scale-95 cursor-pointer",
                    theme === 'dark' 
                      ? "bg-emerald-900/20 text-emerald-400 hover:bg-emerald-900/40" 
                      : "bg-emerald-50/50 border border-emerald-150 text-emerald-800 hover:bg-emerald-100/70 shadow-sm shadow-emerald-50/20"
                  )}
                >
                  <Plus size={20} />
                  Cash In
                  <span className="hidden lg:group-hover/shortcut:flex absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-slate-800 text-white text-[10px] rounded shadow-lg whitespace-nowrap items-center gap-1 z-50">
                    Press <kbd className="bg-slate-700 px-1 rounded">C</kbd> + <kbd className="bg-slate-700 px-1 rounded">I</kbd>
                  </span>
                </button>
                <button
                  data-tour="cash-out-btn"
                  onClick={() => { vibrate(); setShowForm('out'); setTransactionDate(safeToDateTimeLocal(new Date())); }}
                  className={cn(
                    "group/shortcut relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all active:scale-95 cursor-pointer",
                    theme === 'dark' 
                      ? "bg-rose-900/20 text-rose-400 hover:bg-rose-900/40" 
                      : "bg-rose-50/50 border border-rose-150 text-rose-800 hover:bg-rose-100/70 shadow-sm shadow-rose-50/20"
                  )}
                >
                  <Minus size={20} />
                  Cash Out
                  <span className="hidden lg:group-hover/shortcut:flex absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-slate-800 text-white text-[10px] rounded shadow-lg whitespace-nowrap items-center gap-1 z-50">
                    Press <kbd className="bg-slate-700 px-1 rounded">C</kbd> + <kbd className="bg-slate-700 px-1 rounded">O</kbd>
                  </span>
                </button>
                <button
                  data-tour="ai-upload-btn"
                  onClick={() => { 
                    vibrate(); 
                    setShowAiWarning(true);
                  }}
                  className={cn(
                    "group/shortcut relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all active:scale-95 cursor-pointer",
                    theme === 'dark' 
                      ? "bg-indigo-900/20 text-indigo-400 hover:bg-indigo-900/40" 
                      : "bg-indigo-50/40 border border-indigo-150 text-indigo-750 hover:bg-indigo-100 shadow-sm shadow-indigo-100/20"
                  )}
                >
                  <Upload size={20} className="text-indigo-650 dark:text-indigo-400 shrink-0" />
                  AI Upload
                  <span className="hidden lg:group-hover/shortcut:flex absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-slate-800 text-white text-[10px] rounded shadow-lg whitespace-nowrap items-center gap-1 z-50">
                    Press <kbd className="bg-slate-700 px-1 rounded">A</kbd> + <kbd className="bg-slate-700 px-1 rounded">U</kbd>
                  </span>
                </button>
              </div>

              {/* Filters & Search Row */}
              <div className="flex flex-col lg:flex-row items-center gap-3 sm:gap-4">
                <div data-tour="entry-search" className="flex-1 relative w-full">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input 
                    type="text"
                    placeholder="Search by remark, amount, category..."
                    value={transactionSearchQueryInput}
                    onChange={(e) => setTransactionSearchQueryInput(e.target.value)}
                    className={cn(
                      "w-full pl-10 pr-4 py-2 sm:py-3 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm",
                      theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-slate-100" : "bg-white border-slate-200 text-black"
                    )}
                  />
                </div>                {/* Desktop Action & Filter Row */}
                <div className="hidden lg:flex items-center gap-2 pb-1 sm:pb-0">
                  {selectedTransactions.size === 0 ? (
                    <button
                      data-tour="select-all-entries"
                      onClick={toggleSelectAll}
                      className={cn(
                        "flex items-center gap-2 px-4 h-11 rounded-xl font-bold transition-all text-sm whitespace-nowrap cursor-pointer hover:scale-[1.02] active:scale-[0.98] duration-200",
                        theme === 'dark' ? "bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shadow-sm"
                      )}
                    >
                      <Square size={16} />
                      Select All
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => setSelectedTransactions(new Set())}
                        className={cn(
                          "flex items-center gap-2 px-4 h-11 rounded-xl font-bold transition-all text-sm whitespace-nowrap cursor-pointer hover:scale-[1.02] active:scale-[0.98] duration-200 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shadow-sm",
                          theme === 'dark' && "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                        )}
                      >
                        <X size={16} />
                        <span>Deselect All</span>
                      </button>
                      <button
                        onClick={() => { setGeneratedCode(''); setShareExpiryTime(null); setCountdownText(''); setShowShareModal(true); }}
                        className={cn(
                          "flex items-center gap-2 px-4 h-11 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap text-sm cursor-pointer duration-200",
                          theme === 'dark' ? "shadow-none" : "shadow-lg shadow-indigo-100"
                        )}
                      >
                        <Share size={16} />
                        Share Entries
                      </button>
                      <button
                        onClick={() => { setShowBulkTransactionDeleteConfirm(true); setDeleteConfirmed(false); }}
                        className={cn(
                          "flex items-center gap-2 px-4 h-11 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-all hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap text-sm cursor-pointer duration-200",
                          theme === 'dark' ? "shadow-none" : "shadow-lg shadow-rose-100"
                        )}
                      >
                        <Trash size={16} />
                        Delete ({selectedTransactions.size})
                      </button>
                    </>
                  )}
                  <div data-tour="entry-filters" className="flex items-center gap-2">
                    <div className="relative min-w-[120px]">
                      <select 
                        value={transactionTypeFilter}
                        onChange={(e) => setTransactionTypeFilter(e.target.value as any)}
                        className={cn(
                          "w-full pl-4 pr-10 h-11 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm font-bold appearance-none",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-black"
                        )}
                      >
                        <option value="all">All Types</option>
                        <option value="in">Cash In</option>
                        <option value="out">Cash Out</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                    <div className="relative min-w-[140px]">
                      <select 
                        value={transactionDurationFilter}
                        onChange={(e) => setTransactionDurationFilter(e.target.value)}
                        className={cn(
                          "w-full pl-4 pr-10 h-11 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm font-bold appearance-none",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-black"
                        )}
                      >
                        {DURATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                  </div>
                  {transactionDurationFilter === 'Custom' && (
                    <div className="relative min-w-[150px]">
                      <input 
                        type="date"
                        value={customFilterDate}
                        onChange={(e) => setCustomFilterDate(e.target.value)}
                        className={cn(
                          "w-full px-3 h-11 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm font-bold",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white [color-scheme:dark]" : "bg-white border-slate-200 text-black"
                        )}
                        style={{ contentVisibility: 'auto' }}
                      />
                    </div>
                  )}
                </div>

                {/* Mobile Action & Filter Stacked Layout */}
                <div className="lg:hidden w-full flex flex-col gap-2.5">

                  {/* ROW 3: [All Types] [All] */}
                  <div data-tour="entry-filters" className="grid grid-cols-2 gap-2.5 w-full">
                    <div className="relative w-full">
                      <select 
                        value={transactionTypeFilter}
                        onChange={(e) => setTransactionTypeFilter(e.target.value as any)}
                        className={cn(
                          "w-full pl-4 pr-10 h-11 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-xs font-bold appearance-none",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-black"
                        )}
                      >
                        <option value="all">All Types</option>
                        <option value="in">Cash In</option>
                        <option value="out">Cash Out</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                    <div className="relative w-full">
                      <select 
                        value={transactionDurationFilter}
                        onChange={(e) => setTransactionDurationFilter(e.target.value)}
                        className={cn(
                          "w-full pl-4 pr-10 h-11 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-xs font-bold appearance-none",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-black"
                        )}
                      >
                        {DURATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                    </div>
                  </div>
                  {transactionDurationFilter === 'Custom' && (
                    <div className="relative w-full">
                      <input 
                        type="date"
                        value={customFilterDate}
                        onChange={(e) => setCustomFilterDate(e.target.value)}
                        className={cn(
                          "w-full px-3 h-11 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-xs font-bold",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white [color-scheme:dark]" : "bg-white border-slate-200 text-black"
                        )}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Balance Cards Row (Desktop Only) */}
              <div data-tour="summary-cards" className="hidden lg:grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                <div className={cn(
                  "p-6 rounded-3xl border flex items-center gap-4 shadow-sm transition-colors duration-300",
                  theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
                )}>
                  <div className={cn(
                    "p-3 rounded-2xl",
                    theme === 'dark' ? "bg-emerald-900/20 text-emerald-400" : "bg-emerald-50 text-emerald-600"
                  )}>
                    <Plus size={24} />
                  </div>
                  <div>
                    <p className={cn(
                      "text-sm font-bold uppercase tracking-wider",
                      theme === 'dark' ? "text-slate-400" : "text-slate-500"
                    )}>Cash In</p>
                    <p className={cn(
                      "font-black text-emerald-600 dark:text-emerald-400",
                      "text-xl"
                    )}>
                      {formatCurrency(totals.in)}
                    </p>
                  </div>
                </div>

                <div className={cn(
                  "p-6 rounded-3xl border flex items-center gap-4 shadow-sm transition-colors duration-300",
                  theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
                )}>
                  <div className={cn(
                    "p-3 rounded-2xl",
                    theme === 'dark' ? "bg-rose-900/20 text-rose-400" : "bg-rose-50 text-rose-600"
                  )}>
                    <Minus size={24} />
                  </div>
                  <div>
                    <p className={cn(
                      "text-sm font-bold uppercase tracking-wider",
                      theme === 'dark' ? "text-slate-400" : "text-slate-500"
                    )}>Cash Out</p>
                    <p className={cn(
                      "font-black text-rose-600 dark:text-rose-400",
                      "text-xl"
                    )}>
                      {formatCurrency(totals.out)}
                    </p>
                  </div>
                </div>

                <div className={cn(
                  "p-6 rounded-3xl border flex items-center gap-4 shadow-sm transition-colors duration-300",
                  theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
                )}>
                  <div className={cn(
                    "p-3 rounded-2xl",
                    theme === 'dark' ? "bg-indigo-900/20 text-indigo-400" : "bg-indigo-50 text-indigo-600"
                  )}>
                    <Wallet size={24} />
                  </div>
                  <div>
                    <p className={cn(
                      "text-sm font-bold uppercase tracking-wider",
                      theme === 'dark' ? "text-slate-400" : "text-slate-500"
                    )}>Net Balance</p>
                    <p className={cn(
                      "font-black text-indigo-600 dark:text-indigo-400",
                      "text-xl"
                    )}>
                      {formatCurrency(totals.net)}
                    </p>
                  </div>
                </div>
              </div>
              </>
            )}
              </div> {/* Close STICKY TOP CONTROLS SECTION */}

              {/* Transaction List Section */}
              {currentTabName === 'entries' && (
                <>
                  <div className="space-y-4">
                {/* Mobile Transaction List (Card Based) */}
                 <div ref={mobileContainerRef} className="lg:hidden space-y-3">
                  {(isEntriesLoading || (activeBookId !== null && !entriesCache.has(activeBookId))) && filteredTransactions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                      <div className="relative flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full border-2 border-indigo-500/20 animate-ping absolute" />
                        <Loader2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400 animate-spin relative z-10" />
                      </div>
                      <p className={cn(
                        "text-xs font-black uppercase tracking-widest leading-none font-mono",
                        theme === 'dark' ? "text-slate-500" : "text-slate-400"
                      )}>
                        Loading entries...
                      </p>
                    </div>
                  ) : filteredTransactions.length === 0 ? (
                    isTourOpen && (tourStepId === 'entry-edit-btn' || tourStepId === 'entry-delete-btn') ? (
                      <div className={cn(
                        "rounded-2xl border p-4 space-y-3 shadow-sm",
                        theme === 'dark' ? "bg-zinc-950 border-indigo-900/50" : "bg-white border-indigo-200"
                      )}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded-md bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 mb-1">
                              Sample Entry · Tour Preview
                            </span>
                            <p className={cn("font-bold text-sm", theme === 'dark' ? "text-white" : "text-slate-900")}>
                              Sample Payment Entry
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">Sales · Cash</p>
                          </div>
                          <span className="font-black text-base text-emerald-600 dark:text-emerald-400 tabular-nums">
                            +₹500.00
                          </span>
                        </div>
                        <div className={cn(
                          "pt-2.5 border-t flex items-center justify-between",
                          theme === 'dark' ? "border-zinc-800" : "border-slate-100"
                        )}>
                          <span className="text-[11px] font-semibold text-slate-400">Today · 10:30 AM</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-tour="entry-edit-btn"
                              className={cn(
                                "w-8 h-8 flex items-center justify-center rounded-lg border shadow-sm",
                                theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-indigo-400" : "bg-slate-50 border-slate-200 text-indigo-600"
                              )}
                              aria-label="Edit Transaction Preview"
                            >
                              <Pencil size={12.5} />
                            </button>
                            <button
                              type="button"
                              data-tour="entry-delete-btn"
                              className={cn(
                                "w-8 h-8 flex items-center justify-center rounded-lg border shadow-sm",
                                theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-rose-400" : "bg-rose-50 border-rose-200 text-rose-600"
                              )}
                              aria-label="Delete Transaction Preview"
                            >
                              <Trash2 size={12.5} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                    <div className={cn(
                      "py-12 text-center rounded-3xl border transition-colors duration-300",
                      theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
                    )}>
                      <History size={40} className={cn(
                        "mx-auto mb-2 transition-colors duration-300",
                        theme === 'dark' ? "text-slate-700" : "text-slate-200"
                      )} />
                      <p className={cn(
                        "text-sm font-medium transition-colors duration-300",
                        theme === 'dark' ? "text-slate-500" : "text-black"
                      )}>No entries found</p>
                    </div>
                    )
                  ) : (
                    (() => {
                      // Group transactions by date for headers in viewport
                      const visibleSlice = pagedTransactions.slice(mobileStart, mobileEnd + 1);
                      const groups: { [key: string]: Transaction[] } = {};
                      visibleSlice.forEach(t => {
                        const dateStr = safeFormatDate(t.date, { day: 'numeric', month: 'long', year: 'numeric' });
                        if (!groups[dateStr]) groups[dateStr] = [];
                        groups[dateStr].push(t);
                      });

                      return (
                        <>
                          {mobilePaddingTop > 0 && <div style={{ height: `${mobilePaddingTop}px` }} />}
                          {Object.entries(groups).map(([date, transactions]) => (
                            <div key={date} className="space-y-2">
                              <div className="flex items-center gap-2 px-1">
                                <div className="w-1 h-4 bg-indigo-600 rounded-full" />
                                <h4 className={cn(
                                  "text-xs font-bold transition-colors duration-300",
                                  theme === 'dark' ? "text-slate-500" : "text-slate-600"
                                )}>{date}</h4>
                              </div>
                              
                              {transactions.map((t) => (
                                <MobileTransactionRow
                                  key={t.id}
                                  t={t}
                                  runningBalance={runningBalancesMap.get(t.id) || 0}
                                  selected={selectedTransactions.has(t.id)}
                                  isCurrentlyDeleting={animatingDeleteId === t.id}
                                  onTouchStart={onTouchStart}
                                  onTouchEnd={onTouchEnd}
                                  onClick={handleTransactionPress}
                                  handleEditTransaction={handleEditTransaction}
                                  handleDeleteTransaction={handleDeleteTransaction}
                                  handleRetryUpload={handleRetryUpload}
                                  uploadStatuses={uploadStatuses}
                                  setPreviewImages={setPreviewImages}
                                  setPreviewIndex={setPreviewIndex}
                                  setPreviewRotation={setPreviewRotation}
                                  setPreviewZoom={setPreviewZoom}
                                  theme={theme}
                                  index={visibleSlice.indexOf(t)}
                                  isJustEdited={justEditedTransactionId === t.id}
                                  isTourFirstRow={isTourOpen && visibleSlice.indexOf(t) === 0}
                                />
                              ))}
                            </div>
                          ))}
                          {mobilePaddingBottom > 0 && <div style={{ height: `${mobilePaddingBottom}px` }} />}
                        </>
                      );
                    })()


                  )}
                </div>

                {/* Desktop Transaction Table */}
                <div className="hidden lg:block">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2 mb-4">
                    <p className="text-sm text-slate-500 font-medium">
                      Showing 1 - {filteredTransactions.length} of {filteredTransactions.length} entries
                    </p>
                  </div>

                  <div className={cn(
                    "rounded-3xl border shadow-sm transition-colors duration-300",
                    theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
                  )}>
                    <div className="w-full">
                      <table className="w-full text-left">
                        <thead>
                          <tr className={cn(
                            "text-xs font-bold uppercase tracking-wider transition-colors duration-300",
                            theme === 'dark' ? "bg-slate-800/50 text-slate-300" : "bg-slate-50 text-slate-400"
                          )}>
                            <th className="px-3 sm:px-6 py-4 w-12">
                              <button 
                                onClick={toggleSelectAll}
                                className={cn(
                                  "w-5 h-5 rounded border-2 flex items-center justify-center transition-colors",
                                  selectedTransactions.size === filteredTransactions.length && filteredTransactions.length > 0
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "border-slate-300 dark:border-slate-700"
                                )}
                              >
                                {selectedTransactions.size === filteredTransactions.length && filteredTransactions.length > 0 && <CheckSquare size={14} />}
                              </button>
                            </th>
                             <th className="px-3 sm:px-6 py-4">
                               <div className="flex items-center gap-2">
                                 Date & Time
                               </div>
                             </th>
                            <th className="px-3 sm:px-6 py-4">Details</th>
                            <th 
                              className="px-3 sm:px-6 py-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              onClick={() => toggleSort('category')}
                            >
                              <div className="flex items-center gap-2">
                                Category
                                {sortColumn === 'category' ? (
                                  <ArrowUp size={12} className={cn("transition-transform duration-200", sortDirection === 'desc' ? "rotate-180" : "")} />
                                ) : (
                                  <ArrowUpDown size={12} className="text-slate-300 dark:text-slate-700" />
                                )}
                              </div>
                            </th>
                            <th className="px-3 sm:px-6 py-4">Mode</th>
                            <th className="px-3 sm:px-6 py-4">Bill</th>
                            <th className="px-3 sm:px-6 py-4 text-right">Amount</th>
                            <th className="px-3 sm:px-6 py-4 text-right">Balance</th>
                            <th className="px-3 sm:px-6 py-4 text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody 
                          ref={desktopTableRef}
                          className={cn(
                            "divide-y transition-colors duration-300",
                            theme === 'dark' ? "divide-slate-800" : "divide-slate-50"
                          )}
                        >{(isEntriesLoading || (activeBookId !== null && !entriesCache.has(activeBookId))) && filteredTransactions.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-6 py-20">
                                <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
                                  <div className="relative flex items-center justify-center">
                                    <div className="w-12 h-12 rounded-full border-2 border-indigo-500/20 animate-ping absolute" />
                                    <Loader2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400 animate-spin relative z-10" />
                                  </div>
                                  <p className={cn(
                                    "text-xs font-black uppercase tracking-widest leading-none font-mono",
                                    theme === 'dark' ? "text-slate-500" : "text-slate-400"
                                  )}>
                                    Loading entries...
                                  </p>
                                </div>
                              </td>
                            </tr>
                          ) : filteredTransactions.length === 0 ? (
                            isTourOpen && (tourStepId === 'entry-edit-btn' || tourStepId === 'entry-delete-btn') ? (
                              <tr className={cn(theme === 'dark' ? "bg-indigo-950/20" : "bg-indigo-50/40")}>
                                <td className="px-3 sm:px-6 py-4">
                                  <div className="w-5 h-5 rounded border-2 border-slate-300 dark:border-slate-700" />
                                </td>
                                <td className="px-3 sm:px-6 py-4 whitespace-nowrap">
                                  <p className={cn("font-bold text-sm", theme === 'dark' ? "text-slate-200" : "text-slate-800")}>Today</p>
                                  <p className="text-[10px] font-bold text-slate-400">10:30 AM</p>
                                </td>
                                <td className="px-3 sm:px-6 py-4">
                                  <div className="flex items-center gap-2">
                                    <p className={cn("text-sm font-bold", theme === 'dark' ? "text-white" : "text-black")}>Sample Payment Entry</p>
                                    <span className="px-1.5 py-0.5 text-[9px] font-black rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 uppercase">Tour Preview</span>
                                  </div>
                                </td>
                                <td className="px-3 sm:px-6 py-4 text-sm font-bold text-slate-500">Sales</td>
                                <td className="px-3 sm:px-6 py-4 text-sm font-bold text-slate-500">Cash</td>
                                <td className="px-3 sm:px-6 py-4 text-xs text-slate-400">—</td>
                                <td className="px-3 sm:px-6 py-4 text-right font-black text-emerald-600 tabular-nums">+₹500.00</td>
                                <td className="px-3 sm:px-6 py-4 text-right font-black tabular-nums">₹500.00</td>
                                <td className="px-3 sm:px-6 py-4">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      type="button"
                                      data-tour="entry-edit-btn"
                                      className="p-1.5 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg"
                                      aria-label="Edit Entry Preview"
                                    >
                                      <Pencil size={16} />
                                    </button>
                                    <button
                                      type="button"
                                      data-tour="entry-delete-btn"
                                      className="p-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 rounded-lg"
                                      aria-label="Delete Entry Preview"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ) : (
                            <tr>
                              <td colSpan={9} className="px-6 py-20 text-center">
                                <div className="flex flex-col items-center justify-center space-y-3">
                                  <div className={cn(
                                    "w-12 h-12 rounded-full flex items-center justify-center transition-colors duration-300",
                                    theme === 'dark' ? "bg-slate-800 text-slate-700" : "bg-slate-50 text-slate-300"
                                  )}>
                                    <History size={24} />
                                  </div>
                                  <p className={cn(
                                    "text-sm font-medium transition-colors duration-300",
                                    theme === 'dark' ? "text-slate-500" : "text-black"
                                  )}>No entries found for this book.</p>
                                </div>
                              </td>
                            </tr>
                            )
                          ) : (
                            <>
                              {pagedTransactions.map((t, index) => (
                                <DesktopTransactionRow
                                  key={t.id}
                                  t={t}
                                  runningBalance={runningBalancesMap.get(t.id) || 0}
                                  selected={selectedTransactions.has(t.id)}
                                  isCurrentlyDeleting={animatingDeleteId === t.id}
                                  toggleSelectTransaction={toggleSelectTransaction}
                                  handleEditTransaction={handleEditTransaction}
                                  handleDeleteTransaction={handleDeleteTransaction}
                                  handleRetryUpload={handleRetryUpload}
                                  uploadStatuses={uploadStatuses}
                                  setPreviewImages={setPreviewImages}
                                  setPreviewIndex={setPreviewIndex}
                                  setPreviewRotation={setPreviewRotation}
                                  setPreviewZoom={setPreviewZoom}
                                  theme={theme}
                                  index={index}
                                  isJustEdited={justEditedTransactionId === t.id}
                                  isTourFirstRow={isTourOpen && index === 0}
                                />
                              ))}
                            </>
                          )}

                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {filteredTransactions.length > visibleCount && (
                  <div className="flex justify-center pt-6 pb-2">
                    <button
                      onClick={() => setVisibleCount(prev => prev + 30)}
                      className={cn(
                        "px-6 py-2.5 rounded-full text-xs font-black tracking-wider transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-sm border",
                        theme === 'dark'
                          ? "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800"
                          : "bg-white border-slate-200 text-slate-700 hover:text-black hover:bg-slate-50"
                      )}
                    >
                      LOAD MORE ENTRIES ({filteredTransactions.length - visibleCount} REMAINING)
                    </button>
                  </div>
                )}
              </div>

              {/* Mobile Sticky Bottom Buttons */}
              <div data-tour="add-entry" className={cn(
                "lg:hidden fixed bottom-0 left-0 right-0 p-4 pb-6 backdrop-blur-lg border-t z-40 transition-colors duration-300",
                theme === 'dark' ? "bg-slate-900/80 border-slate-800" : "bg-white/80 border-slate-100"
              )}>
                <div className="w-full font-sans">
                  <div className="flex flex-col gap-3 w-full">
                    {/* Row 1: AI UPLOAD */}
                    <button
                      data-tour="ai-upload-btn"
                      onClick={() => { 
                        vibrate(); 
                        setShowAiWarning(true);
                      }}
                      className={cn(
                        "w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black shadow-sm transition-all active:scale-95 cursor-pointer text-xs sm:text-sm border",
                        theme === 'dark' 
                          ? "bg-indigo-950/25 text-indigo-400 border-indigo-900/50 hover:bg-indigo-950/40" 
                          : "bg-white border-indigo-200 text-indigo-650 shadow-sm shadow-indigo-100/30 hover:bg-indigo-50"
                      )}
                    >
                      <Upload size={18} className="shrink-0" />
                      AI UPLOAD
                    </button>

                    {/* Row 2: CASH IN & CASH OUT */}
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        data-tour="cash-in-btn"
                        onClick={() => { vibrate(); vibrate(); setShowForm('in'); setTransactionDate(safeToDateTimeLocal(new Date())); }}
                        className={cn(
                          "flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black shadow-sm transition-all active:scale-95 cursor-pointer text-xs sm:text-sm border",
                          theme === 'dark' 
                            ? "bg-emerald-950/20 text-emerald-400 border-emerald-900/40 shadow-none hover:bg-emerald-950/35" 
                            : "bg-white border-emerald-200 text-emerald-700 shadow-sm shadow-emerald-100/30 hover:bg-emerald-50"
                        )}
                      >
                        <Plus size={16} />
                        CASH IN
                      </button>
                      <button
                        data-tour="cash-out-btn"
                        onClick={() => { vibrate(); vibrate(); setShowForm('out'); setTransactionDate(safeToDateTimeLocal(new Date())); }}
                        className={cn(
                          "flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black shadow-sm transition-all active:scale-95 cursor-pointer text-xs sm:text-sm border",
                          theme === 'dark' 
                            ? "bg-rose-950/20 text-rose-400 border-rose-900/40 shadow-none hover:bg-rose-950/35" 
                            : "bg-white border-rose-200 text-rose-700 shadow-sm shadow-rose-100/30 hover:bg-rose-50"
                        )}
                      >
                        <Minus size={16} />
                        CASH OUT
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              </>
            )}

            {currentTabName === 'ai-upload' && (
              <div className="space-y-6 max-w-2xl mx-auto py-8 px-4">
                {/* 1. Group Size Selector Modal/Card */}
                {aiWorkflowStep === 'group' && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={cn(
                      "rounded-3xl border p-8 shadow-xl space-y-8 transition-colors duration-300 max-w-md mx-auto relative overflow-hidden",
                      theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-150"
                    )}
                  >
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl -z-10" />
                    
                    <div className="text-center space-y-3">
                      <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                        <Users size={24} />
                      </div>
                      <h3 className={cn(
                        "text-xl font-extrabold tracking-tight transition-colors duration-300",
                        theme === 'dark' ? "text-white" : "text-zinc-900"
                      )}>Who was included in this expense?</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-sm">
                        Select the group size to automatically divide and describe this bill.
                      </p>
                    </div>

                    <div className="flex flex-col items-center justify-center space-y-4">
                      <div className="flex items-center gap-6">
                        <button 
                          type="button"
                          onClick={() => {
                            vibrate();
                            setAiGroupSize(prev => Math.max(1, prev - 1));
                          }}
                          disabled={aiGroupSize <= 1}
                          className={cn(
                            "w-12 h-12 rounded-2xl border flex items-center justify-center transition-all font-bold hover:scale-105 active:scale-95 text-lg disabled:opacity-40 select-none cursor-pointer",
                            theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-800"
                          )}
                          id="btn-dec-groupsize"
                        >
                          -
                        </button>
                        
                        <div className="text-center min-w-[100px]">
                          <span className={cn(
                            "text-4xl font-black tracking-tight block",
                            theme === 'dark' ? "text-white" : "text-zinc-900"
                          )}>
                            {aiGroupSize}
                          </span>
                          <span className="text-xs font-semibold text-slate-400/80 uppercase tracking-widest mt-1 block">
                            {aiGroupSize === 1 ? 'Member' : 'Members'}
                          </span>
                        </div>

                        <button 
                          type="button"
                          onClick={() => {
                            vibrate();
                            setAiGroupSize(prev => Math.min(50, prev + 1));
                          }}
                          disabled={aiGroupSize >= 50}
                          className={cn(
                            "w-12 h-12 rounded-2xl border flex items-center justify-center transition-all font-bold hover:scale-105 active:scale-95 text-lg disabled:opacity-40 select-none cursor-pointer",
                            theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-800"
                          )}
                          id="btn-inc-groupsize"
                        >
                          +
                        </button>
                      </div>

                      <div className="text-center py-2 px-4 bg-indigo-50/50 dark:bg-indigo-950/10 rounded-2xl border border-indigo-100/10 text-xs font-medium text-indigo-650 dark:text-indigo-400">
                        {aiGroupSize} Member{aiGroupSize > 1 ? 's' : ''} expense structure will be auto-calculated.
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 w-full">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiWorkflowStep('upload');
                        }}
                        className={cn(
                          "w-full py-4 rounded-2xl font-bold text-sm tracking-wide shadow-lg cursor-pointer flex items-center justify-center gap-2 text-white",
                          theme === 'dark'
                            ? "bg-indigo-600 md:hover:bg-indigo-500 md:hover:translate-y-[-1px] md:transition-all active:scale-95 shadow-indigo-950/40"
                            : "bg-indigo-600 md:hover:bg-indigo-700 md:hover:translate-y-[-1px] md:transition-all active:scale-95 shadow-indigo-100"
                        )}
                        id="btn-confirm-groupsize"
                      >
                        Continue
                        <ArrowRight size={16} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiConstructionModal(null);
                        }}
                        className={cn(
                          "w-full py-2.5 rounded-xl font-bold text-xs tracking-wide cursor-pointer flex items-center justify-center gap-1.5 border transition-all hover:bg-slate-50 dark:hover:bg-zinc-900",
                          theme === 'dark'
                            ? "border-zinc-800 text-zinc-400"
                            : "border-slate-200 text-slate-500"
                        )}
                      >
                        Back to Dashboard
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* 2. File Upload / Picker Select Area */}
                {aiWorkflowStep === 'upload' && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={cn(
                      "rounded-3xl border p-8 shadow-sm space-y-6 transition-colors duration-300",
                      theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-150"
                    )}
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-zinc-900/60 font-sans">
                      <button
                        type="button"
                        onClick={() => setAiWorkflowStep('group')}
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                      >
                        <ArrowLeft size={14} /> Back
                      </button>
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/10 px-3 py-1 rounded-full uppercase tracking-wider">
                        {aiGroupSize} {aiGroupSize === 1 ? 'Member' : 'Members'} Selected
                      </span>
                    </div>

                    <div className="text-center space-y-1.5">
                      <h3 className={cn(
                        "text-lg font-extrabold transition-colors duration-300",
                        theme === 'dark' ? "text-white" : "text-black"
                      )}>Upload Bill or Document</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                        Camera snapshots, library photos, or PDF invoices are fully supported.
                      </p>
                    </div>

                    {/* Drag & Drop Zone */}
                    <div 
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                          startAiUploadReceiptParsing(e.dataTransfer.files);
                        }
                      }}
                      onClick={() => {
                        vibrate();
                        // Open file input directly!
                        const el = document.getElementById('custom-ai-file-picker');
                        if (el) el.click();
                      }}
                      className={cn(
                        "border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer group",
                        theme === 'dark' ? "border-indigo-900/50 bg-indigo-900/5 hover:bg-indigo-900/10" : "border-indigo-200 bg-indigo-50/30 hover:bg-indigo-50/50"
                      )}
                    >
                      <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-2xl shadow-sm flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
                        <Upload size={32} />
                      </div>
                      <div className="text-center">
                        <p className={cn(
                          "font-bold transition-colors duration-300",
                          theme === 'dark' ? "text-white" : "text-black"
                        )}>Drag & Drop bill here</p>
                        <p className={cn(
                          "text-sm transition-colors duration-300",
                          theme === 'dark' ? "text-slate-400" : "text-slate-500"
                        )}>or click to browse files</p>
                      </div>
                    </div>

                    {/* Quick Selection Buttons */}
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          const el = document.getElementById('custom-ai-file-picker');
                          if (el) el.click();
                        }}
                        className={cn(
                          "flex items-center justify-center gap-2 py-3 border rounded-xl text-xs font-bold transition-all cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-900 active:scale-95",
                          theme === 'dark' ? "border-zinc-800 text-slate-300" : "border-slate-200 text-slate-700"
                        )}
                        id="btn-upload-camera"
                      >
                        <Camera size={14} />
                        Camera / Gallery
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          const el = document.getElementById('custom-ai-file-picker');
                          if (el) el.click();
                        }}
                        className={cn(
                          "flex items-center justify-center gap-2 py-3 border rounded-xl text-xs font-bold transition-all cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-900 active:scale-95",
                          theme === 'dark' ? "border-zinc-800 text-slate-300" : "border-slate-200 text-slate-700"
                        )}
                        id="btn-upload-doc"
                      >
                        <FileText size={14} />
                        Upload PDF Bill
                      </button>
                    </div>

                    {/* Custom onFileSelected hook to intercept input changes inside this wizard */}
                    <input 
                      type="file"
                      multiple
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          startAiUploadReceiptParsing(e.target.files);
                        }
                      }}
                      className="hidden"
                      id="custom-ai-file-picker"
                    />

                    <div className="flex items-center gap-2.5 p-4 bg-amber-50 dark:bg-amber-900/10 rounded-xl text-amber-700 dark:text-amber-400 text-xs font-sans">
                      <div className="shrink-0"><Loader2 size={14} className="animate-spin" /></div>
                      <p>Full AI extraction automatically normalizes and splits currencies.</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        vibrate();
                        setAiConstructionModal(null);
                      }}
                      className={cn(
                        "w-full py-2.5 rounded-xl font-bold text-xs tracking-wide cursor-pointer flex items-center justify-center gap-1.5 border transition-all hover:bg-slate-50 dark:hover:bg-zinc-900 mt-2",
                        theme === 'dark'
                          ? "border-zinc-800 text-zinc-400"
                          : "border-slate-200 text-slate-500"
                      )}
                    >
                      Back to Dashboard
                    </button>
                  </motion.div>
                )}

                {/* 3. Real-time Scanning Progress screen (Step 2 details) */}
                {aiWorkflowStep === 'scanning' && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={cn(
                      "rounded-3xl border p-12 shadow-md space-y-8 text-center transition-colors duration-300 relative overflow-hidden",
                      theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-150"
                    )}
                  >
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-pink-500 to-indigo-500 animate-[shimmer_2s_infinite]" />
                    
                    <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                      <div className="absolute inset-0 bg-indigo-500/10 rounded-full animate-ping" />
                      <div className="relative w-16 h-16 bg-indigo-600 rounded-3xl flex items-center justify-center text-white shadow-lg rotate-12 transition-transform duration-700 hover:rotate-0">
                        <Sparkles size={28} className="animate-pulse" />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className={cn(
                        "text-xl font-bold tracking-tight animate-bounce",
                        theme === 'dark' ? "text-white" : "text-black"
                      )}>
                        {aiScanStatus}
                      </h4>

                      {/* 0 to 100% Progressive Loading Design / Line Loading Animation */}
                      <div className="max-w-xs mx-auto space-y-2 pt-1 pb-2">
                        <div className="flex items-center justify-between text-[11px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest leading-none">
                          <span>Scanning progress</span>
                          <span className="font-mono text-xs">{Math.round(aiProgress)}%</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-zinc-900 h-2 rounded-full overflow-hidden border border-slate-200/40 dark:border-zinc-800/40 relative">
                          <motion.div 
                            className="bg-indigo-600 dark:bg-indigo-400 h-full absolute left-0 top-0 rounded-full"
                            style={{ width: `${aiProgress}%` }}
                            transition={{ type: 'spring', damping: 20, stiffness: 80 }}
                          />
                        </div>
                      </div>

                      <p className="text-xs text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
                        TrackBook AI is reading text, classifying merchants, and matching time structures.
                      </p>
                    </div>

                    {/* Professional Processing Timeline */}
                    <div className="max-w-xs mx-auto pt-4 pb-2 border-t border-slate-100 dark:border-zinc-900/60 text-left">
                      <p className="text-[10px] font-black text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-3">Live Processing Timeline</p>
                      <ProcessingTimeline currentStepId={aiCurrentStepId} completedSteps={aiCompletedSteps} theme={theme} />
                    </div>

                    {/* Today's Batch Tracker Component */}
                    <div className="max-w-xs mx-auto p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/40 border border-slate-100 dark:border-zinc-900/20 text-left font-sans space-y-2">
                      <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">Today's Batch Tracker</p>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="space-y-0.5">
                          <p className="text-slate-500 dark:text-slate-400">Uploaded Today</p>
                          <p className="text-sm font-black text-slate-800 dark:text-slate-200">{uploadedCount}</p>
                        </div>
                        <div className="space-y-0.5 border-l border-slate-200/60 dark:border-zinc-800/60 pl-3">
                          <p className="text-slate-500 dark:text-slate-400">Processed Today</p>
                          <p className="text-sm font-black text-indigo-600 dark:text-indigo-400">{processedCount}</p>
                        </div>
                      </div>
                    </div>

                    {/* Background and Cancel Buttons */}
                    <div className="flex items-center gap-3 max-w-xs mx-auto pt-4 border-t border-slate-100 dark:border-zinc-900/60">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setBackgroundScanResult("Your receipts are scanning in the background! Track status in the Download Center.");
                          setTimeout(() => {
                            setBackgroundScanResult(null);
                          }, 8000);
                          // Keep processing but leave immediately
                          setAiConstructionModal(null);
                          setShowDownloadCenter(true);
                          const slug = getBookSlug(activeBook?.name || '', activeBook?.id || '');
                          navigate(`/cashbooks/${slug}/entries`);
                        }}
                        className={cn(
                          "flex-1 py-2 rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all border",
                          theme === 'dark'
                            ? "border-zinc-800 text-zinc-300 bg-zinc-900 hover:bg-zinc-850"
                            : "border-slate-250 text-slate-700 bg-slate-50 hover:bg-slate-100"
                        )}
                      >
                        Back to Dashboard
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          cancelScanRef.current = true;
                          setAiWorkflowStep('group');
                          setIsUploading(false);
                          setAiConstructionModal(null);
                        }}
                        className={cn(
                          "flex-1 py-2 rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all border",
                          "border-rose-250 text-rose-600 bg-rose-50 hover:bg-rose-100 dark:border-rose-950/40 dark:text-rose-400 dark:bg-rose-950/20 dark:hover:bg-rose-950/45"
                        )}
                      >
                        Cancel Scan
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* 4. Confirmation / Field Filling Preview (Step 8 & 9) */}
                {aiWorkflowStep === 'confirmation' && (
                  <motion.div 
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="grid grid-cols-1 md:grid-cols-5 gap-6"
                  >
                    {/* Invoice/bill visual metadata preview card */}
                    <div className="md:col-span-2 space-y-4">
                      <div className={cn(
                        "rounded-3xl border p-5 shadow-sm space-y-4 transition-colors duration-300 text-center",
                        theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-150"
                      )}>
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest text-left">Captured Receipt</h4>
                        
                        {aiFilePreviewUrl ? (
                          <div className="relative rounded-2xl overflow-hidden aspect-[3/4] bg-slate-100 dark:bg-zinc-900 flex items-center justify-center group border border-slate-200 dark:border-zinc-800 shadow-inner">
                            <img 
                              src={aiFilePreviewUrl} 
                              alt="Uploaded Receipt" 
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                              <span className="text-white text-xs px-2 py-1 rounded bg-black/60 font-bold select-none whitespace-normal break-all">
                                {aiFile?.name || 'document.pdf'}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-zinc-800 flex flex-col items-center justify-center p-8 aspect-[3/4] text-slate-400">
                            <FileText size={48} className="stroke-[1.5]" />
                            <span className="text-xs font-semibold mt-2">Document uploaded</span>
                          </div>
                        )}

                        <div className="pt-2 text-left space-y-1 bg-slate-50 dark:bg-zinc-900/40 p-3 rounded-2xl border border-slate-100 dark:border-zinc-900/20 font-sans">
                          <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">AI Classification</p>
                          <p className="text-sm font-black text-indigo-650 dark:text-indigo-400">
                            {aiBillType} Detected{aiMealType ? ` (${aiMealType})` : ''}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium pt-0.5">
                            Group Size: {aiGroupSize} {aiGroupSize === 1 ? 'Member' : 'Members'}
                          </p>
                        </div>

                        {/* OCR Confidence Score and Status */}
                        <div className="pt-2 text-left space-y-1 bg-slate-50 dark:bg-zinc-900/40 p-3 rounded-2xl border border-slate-100 dark:border-zinc-900/20 font-sans">
                          <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">OCR Confidence Score</p>
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "text-sm font-black",
                              aiOcrConfidence >= 90 ? "text-emerald-600 dark:text-emerald-400" :
                              aiOcrConfidence >= 70 ? "text-amber-600 dark:text-amber-400" :
                              "text-rose-600 dark:text-rose-400"
                            )}>
                              {aiOcrConfidence.toFixed(0)}%
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                              {aiOcrConfidence >= 90 ? "High" : aiOcrConfidence >= 70 ? "Moderate" : "Low"}
                            </span>
                          </div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 pt-0.5">
                            {aiOcrConfidence >= 90 && "High (No manual check needed)"}
                            {aiOcrConfidence >= 70 && aiOcrConfidence < 90 && "Moderate (Check values carefully)"}
                            {aiOcrConfidence < 70 && "Low (Verify all fields manually)"}
                          </p>
                          {aiOcrConfidence < 70 && (
                            <div className="mt-1 px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-950 text-[9px] font-bold uppercase tracking-wider">
                              Below 70%: Gemini Fallback Allowed
                            </div>
                          )}
                        </div>

                        {/* Performance Analytics details */}
                        {aiAnalytics && (
                          <div className="pt-2 text-left space-y-1 bg-slate-50 dark:bg-zinc-900/40 p-3 rounded-2xl border border-slate-100 dark:border-zinc-900/20 font-sans">
                            <p className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">Performance Analytics</p>
                            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              <span>Upload:</span>
                              <span className="text-right font-medium">{aiAnalytics.upload_duration_ms ? `${(aiAnalytics.upload_duration_ms / 1000).toFixed(2)}s` : '0.00s'}</span>
                              <span>OCR:</span>
                              <span className="text-right font-medium">{aiAnalytics.ocr_duration_ms ? `${(aiAnalytics.ocr_duration_ms / 1000).toFixed(2)}s` : '0.00s'}</span>
                              <span>AI/Rules:</span>
                              <span className="text-right font-medium">{aiAnalytics.ai_duration_ms ? `${(aiAnalytics.ai_duration_ms / 1000).toFixed(2)}s` : '0.00s'}</span>
                              <span className="font-bold text-indigo-600 dark:text-indigo-400 pt-0.5 border-t border-slate-200/40 dark:border-zinc-800/40 mt-0.5 font-sans">Total:</span>
                              <span className="text-right font-bold text-indigo-600 dark:text-indigo-400 pt-0.5 border-t border-slate-200/40 dark:border-zinc-800/40 mt-0.5">
                                {aiAnalytics.total_duration_ms ? `${(aiAnalytics.total_duration_ms / 1000).toFixed(2)}s` : '0.00s'}
                              </span>
                            </div>
                            {aiAnalytics.total_duration_ms && aiAnalytics.total_duration_ms > 10000 && (
                              <p className="text-[9px] text-rose-500 font-bold pt-1 uppercase tracking-wider flex items-center gap-1 animate-pulse">
                                ⚠️ Slow Receipt (&gt;10s)
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Pre-filled fields editable inputs list */}
                    <div className="md:col-span-3 space-y-4">
                      <div className={cn(
                        "rounded-3xl border p-6 sm:p-8 shadow-sm space-y-6 transition-colors duration-300",
                        theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-150"
                      )}>
                        <div className="flex items-center justify-between pl-1 pb-3 border-b border-slate-100 dark:border-zinc-900/60 font-sans">
                          <h3 className={cn(
                            "text-base font-extrabold",
                            theme === 'dark' ? "text-white" : "text-zinc-900"
                          )}>Verify Ledger Entry</h3>
                          <span className="rounded bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 font-black text-[10px] px-2.5 py-1 uppercase tracking-widest">
                            {handwrittenQueue.length > 1 
                              ? `Receipt ${currentQueueIndex + 1} of ${handwrittenQueue.length}` 
                              : 'Ready to save'
                            }
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4 font-sans text-left">
                          {/* Amount */}
                          <div className="space-y-1.5 col-span-2 sm:col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Amount</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                              <input 
                                type="number"
                                value={aiAmount}
                                onChange={(e) => setAiAmount(e.target.value)}
                                className={cn(
                                  "w-full pl-7 pr-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                  theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                                )}
                              />
                            </div>
                          </div>

                          {/* Merchant / Vendor */}
                          <div className="space-y-1.5 col-span-2 sm:col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Merchant</label>
                            <input 
                              type="text"
                              value={aiMerchant}
                              onChange={(e) => setAiMerchant(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>

                          {/* Date */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Date</label>
                            <input 
                              type="text"
                              value={aiDate}
                              onChange={(e) => setAiDate(e.target.value)}
                              placeholder="DD-MM-YYYY"
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>

                          {/* Time */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Time</label>
                            <input 
                              type="text"
                              value={aiTime}
                              onChange={(e) => setAiTime(e.target.value)}
                              placeholder="e.g., 01:20 PM"
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>

                          {/* Bill Type Category selection */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Bill Type</label>
                            <select 
                              value={aiBillType}
                              onChange={(e) => setAiBillType(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors appearance-none cursor-pointer",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            >
                              {["Restaurant", "Food", "Taxi", "Cab", "Bus", "Train", "Flight", "Fuel", "Groceries", "Medical", "Shopping", "Utilities", "Internet", "Recharge", "Hotel", "Entertainment"].map(t => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                          </div>

                          {/* Ledger Category selection */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Category</label>
                            <select 
                              value={aiCategory}
                              onChange={(e) => setAiCategory(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors appearance-none cursor-pointer",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            >
                              {["Food", "Transport", "Utilities", "Shopping", "Entertainment", "Health", "Education", "Salary", "Other"].map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </div>

                          {/* Description field */}
                          <div className="space-y-1.5 col-span-2">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Generated Description</label>
                            <input 
                              type="text"
                              value={aiDescription}
                              onChange={(e) => setAiDescription(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-zinc-900/60 font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              vibrate();
                              setAiWorkflowStep('upload');
                              setAiFile(null);
                              setAiFilePreviewUrl('');
                            }}
                            className={cn(
                              "flex-1 py-3.5 rounded-2xl font-bold text-xs tracking-wide border cursor-pointer active:scale-95 transition-all text-center flex items-center justify-center gap-1.5",
                              theme === 'dark' 
                                ? "border-zinc-800 text-slate-400 hover:bg-zinc-900" 
                                : "border-slate-200 text-slate-500 hover:bg-slate-50"
                            )}
                            id="btn-cancel-ai"
                          >
                            <Trash2 size={14} />
                            Change Bill
                          </button>
                          
                          <button
                            type="button"
                            onClick={() => {
                              vibrate();
                              handleSaveAiEntry();
                            }}
                            className={cn(
                              "flex-[2] py-3.5 rounded-2xl font-black text-xs tracking-wide shadow-md active:scale-95 text-center flex items-center justify-center gap-1.5 cursor-pointer text-white",
                              theme === 'dark' 
                                ? "bg-indigo-600 md:hover:bg-indigo-500 md:transition-colors shadow-indigo-950/50" 
                                : "bg-indigo-600 md:hover:bg-indigo-700 md:transition-colors shadow-indigo-100"
                            )}
                            id="btn-save-ai"
                          >
                            <Check size={14} />
                            SAVE ENTRY
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* 5. Completion Step */}
                {aiWorkflowStep === 'completion' && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={cn(
                      "rounded-3xl border p-12 shadow-md space-y-8 text-center transition-colors duration-300 max-w-md mx-auto relative overflow-hidden",
                      theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-150"
                    )}
                  >
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl -z-10" />

                    <motion.div 
                      initial={{ scale: 0 }}
                      animate={{ scale: [0, 1.2, 1] }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                      className="w-20 h-20 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-sm"
                    >
                      <Check size={40} strokeWidth={3} className="text-emerald-500" />
                    </motion.div>

                    <div className="space-y-2">
                      <h3 className={cn(
                        "text-xl font-extrabold tracking-tight",
                        theme === 'dark' ? "text-white" : "text-zinc-900"
                      )}>Receipt imported successfully.</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-xs max-w-xs mx-auto leading-relaxed">
                        Your split entry has been successfully verified, parsed, and logged to your cashbook ledger.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 max-w-xs mx-auto pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiWorkflowStep('group');
                          setAiGroupSize(1);
                          setIsUploading(false);
                          setHandwrittenQueue([]);
                          setCurrentQueueIndex(0);
                          setAiConstructionModal(null);
                          const slug = getBookSlug(activeBook?.name || '', activeBook?.id || '');
                          navigate(`/cashbooks/${slug}/entries`);
                        }}
                        className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all shadow-md text-center"
                      >
                        Review Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiWorkflowStep('group');
                          setAiGroupSize(1);
                          setIsUploading(false);
                          setHandwrittenQueue([]);
                          setCurrentQueueIndex(0);
                        }}
                        className={cn(
                          "w-full py-2.5 rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all border text-center",
                          theme === 'dark'
                            ? "border-zinc-800 text-zinc-350 bg-zinc-900/60 hover:bg-zinc-850"
                            : "border-slate-200 text-slate-650 bg-slate-50 hover:bg-slate-100"
                        )}
                      >
                        Upload Another Receipt
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            )}

            {currentTabName === 'reports' && (
              <div className="space-y-6 max-w-4xl mx-auto py-6 px-4 pb-20">
                {/* Summary Cards & Cash Flow Chart */}
                <div data-tour="reports-summary" className="space-y-6">
                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className={cn(
                    "p-6 rounded-3xl border transition-colors duration-300 shadow-sm",
                    theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                  )}>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Cash In</p>
                    <h4 className="text-2xl font-black text-emerald-600 mt-2">{formatCurrency(totals.in)}</h4>
                  </div>
                  <div className={cn(
                    "p-6 rounded-3xl border transition-colors duration-300 shadow-sm",
                    theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                  )}>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Cash Out</p>
                    <h4 className="text-2xl font-black text-rose-600 mt-2">{formatCurrency(totals.out)}</h4>
                  </div>
                  <div className={cn(
                    "p-6 rounded-3xl border transition-colors duration-300 shadow-sm",
                    theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                  )}>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Net Balance</p>
                    <h4 className={cn(
                      "text-2xl font-black mt-2",
                      totals.net >= 0 ? "text-indigo-600 dark:text-indigo-400" : "text-rose-600 dark:text-rose-400"
                    )}>{formatCurrency(totals.net)}</h4>
                  </div>
                </div>

                {/* Cash Flow Distribution */}
                <div className={cn(
                  "p-6 rounded-3xl border transition-colors duration-300 shadow-sm space-y-4",
                  theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                )}>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Cash Flow Balance Chart</h3>
                  {totals.in === 0 && totals.out === 0 ? (
                    <p className="text-slate-500 text-xs py-4 text-center">Add entries to generate visual cash flow distribution.</p>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex h-5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-zinc-900">
                        <div 
                          style={{ width: `${Math.max(5, (totals.in / (totals.in + totals.out || 1)) * 100)}%` }} 
                          className="bg-emerald-500 font-extrabold text-[10px] text-white flex items-center justify-center transition-all duration-550"
                        >
                          In
                        </div>
                        <div 
                          style={{ width: `${Math.max(5, (totals.out / (totals.in + totals.out || 1)) * 100)}%` }} 
                          className="bg-rose-500 font-extrabold text-[10px] text-white flex items-center justify-center transition-all duration-550"
                        >
                          Out
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] font-bold text-slate-500">
                        <span>{((totals.in / (totals.in + totals.out || 1)) * 100).toFixed(1)}% In ({formatCurrency(totals.in)})</span>
                        <span>{((totals.out / (totals.in + totals.out || 1)) * 100).toFixed(1)}% Out ({formatCurrency(totals.out)})</span>
                      </div>
                    </div>
                  )}
                </div>
                </div>

                {/* Quick Export Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div 
                    data-tour="reports-export-excel"
                    onClick={() => {
                      if (activeBook) {
                        backgroundExportManager.enqueueExcelTask(activeBook.id, activeBook.name, filteredTransactions);
                        setShowDownloadCenter(true);
                      }
                    }}
                    className={cn(
                      "p-6 rounded-3xl border transition-all cursor-pointer shadow-sm hover:scale-[1.01] active:scale-[0.99] duration-150 flex items-center gap-4 group",
                      theme === 'dark' ? "bg-zinc-950 hover:bg-emerald-950/10 border-zinc-900" : "bg-white hover:bg-emerald-50/20 border-slate-100"
                    )}
                  >
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-xl">
                      <FileSpreadsheet size={24} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100">Export as Microsoft Excel</h4>
                      <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">Compatible with Excel, Google Sheets, and Numbers.</p>
                    </div>
                  </div>

                  <div 
                    data-tour="reports-export-pdf"
                    onClick={() => {
                      if (activeBook) {
                        vibrate(15);
                        const rawTxs = (filteredTransactions && filteredTransactions.length > 0)
                          ? filteredTransactions
                          : (activeBook.transactions || []);
                        if (!rawTxs || rawTxs.length === 0) {
                          alert('No transactions found to export in this cashbook.');
                          return;
                        }
                        const txs = rawTxs.map((t: any) => {
                          const cached = attachmentCache.get(t.id);
                          const images = (t.images && t.images.length > 0) ? t.images : (cached?.images || []);
                          return {
                            ...t,
                            images: [...images]
                          };
                        });
                        setPdfQualityModalState({
                          isOpen: true,
                          cashbookId: activeBook.id,
                          cashbookName: activeBook.name,
                          transactions: txs
                        });
                      }
                    }}
                    className={cn(
                      "p-6 rounded-3xl border transition-all cursor-pointer shadow-sm hover:scale-[1.01] active:scale-[0.99] duration-150 flex items-center gap-4 group",
                      theme === 'dark' ? "bg-zinc-950 hover:bg-rose-950/10 border-zinc-900" : "bg-white hover:bg-rose-50/20 border-slate-100"
                    )}
                  >
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-xl">
                      <FileText size={24} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100">Export as PDF</h4>
                      <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">Perfect for printing or sharing official business records.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {currentTabName === 'import-export' && (
              <div className="space-y-6 max-w-4xl mx-auto py-6 px-4 pb-20">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Share Panel */}
                  <div className={cn(
                    "p-6 rounded-3xl border transition-colors duration-300 shadow-sm space-y-4 flex flex-col justify-between",
                    theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                  )}>
                    <div className="space-y-2">
                      <h3 className="text-base font-black text-slate-800 dark:text-slate-100">Generate Share Code</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Generate a secure, single-use 5-character share code to transfer selected entries seamlessly to another TrackBook user.
                      </p>
                      
                      {selectedList.length === 0 ? (
                        <div className="p-4 bg-slate-50 dark:bg-zinc-900 rounded-2xl text-center space-y-2">
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">No entries currently selected</p>
                          <button
                            onClick={toggleSelectAll}
                            className="text-xs text-indigo-600 dark:text-indigo-400 font-extrabold hover:underline"
                          >
                            Select All {filteredTransactions.length} Entries
                          </button>
                        </div>
                      ) : (
                        <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-2xl flex items-center justify-between border border-indigo-150/20">
                          <div>
                            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Selected Entries</span>
                            <p className="text-sm font-black text-slate-800 dark:text-slate-200 mt-0.5">{selectedList.length} items</p>
                          </div>
                          <button
                            onClick={() => setSelectedTransactions(new Set())}
                            className="text-xs text-rose-600 hover:underline font-bold"
                          >
                            Clear
                          </button>
                        </div>
                      )}

                      {shareError && (
                        <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2 font-bold antialiased">
                          <AlertCircle size={14} />
                          <span>{shareError}</span>
                        </div>
                      )}

                      {generatedCode && (
                        <div className="mt-4 p-4 border border-indigo-200/50 dark:border-indigo-900/50 bg-indigo-50/10 dark:bg-indigo-950/10 rounded-2xl text-center space-y-3">
                          <div className="text-[10px] uppercase font-black tracking-widest text-slate-400">Share Code</div>
                          <div className="text-2xl font-black font-mono tracking-widest text-indigo-600 dark:text-indigo-400 select-all p-2 bg-white dark:bg-zinc-900 rounded-xl inline-block border dark:border-zinc-800">
                            {generatedCode}
                          </div>
                          {countdownText && (
                            <p className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">{countdownText}</p>
                          )}
                          <div className="pt-2">
                            <span className="text-[10px] text-slate-400 leading-normal block">Give this code to another user to let them import these entries instantly.</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-4">
                      <button
                        onClick={() => setShowSharePreferenceModal(true)}
                        disabled={selectedList.length === 0}
                        className={cn(
                          "w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black tracking-wider text-xs uppercase transition-all shadow-md shadow-indigo-100 dark:shadow-none cursor-pointer",
                          selectedList.length === 0 && "opacity-55 cursor-not-allowed"
                        )}
                      >
                        Generate Share Code
                      </button>
                    </div>
                  </div>

                  {/* Import Panel */}
                  <div className={cn(
                    "p-6 rounded-3xl border transition-colors duration-300 shadow-sm space-y-4 flex flex-col justify-between",
                    theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
                  )}>
                    <div className="space-y-4">
                      <h3 className="text-base font-black text-slate-800 dark:text-slate-100">Import Shared Entries</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Enter a shared 5-character coupon/code code from another user to instantly clone and import their transactions into a new cashbook.
                      </p>

                      {importError && (
                        <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2 font-bold antialiased">
                          <AlertCircle size={14} />
                          <span>{importError}</span>
                        </div>
                      )}

                      {importSuccess ? (
                        <div className="text-center py-4 space-y-3 bg-emerald-500/5 dark:bg-emerald-950/5 p-4 rounded-2xl border border-emerald-500/10">
                          <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                            <CheckSquare size={18} />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-sm text-slate-850 dark:text-slate-100">Entries Imported!</h4>
                            <p className="text-[10px] text-slate-400 mt-1">Creating book and refreshing workspace...</p>
                            {importSummary && (
                              <div className="mt-2.5 p-2.5 bg-indigo-50 dark:bg-indigo-950/20 rounded-xl text-left border border-indigo-100/30 text-[11px] font-semibold text-slate-550 dark:text-slate-400">
                                {importSummary}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label className="text-[10px] uppercase font-black tracking-wider text-slate-400">Share Code</label>
                          <input 
                            type="text"
                            placeholder="e.g. TBK-82KD1"
                            value={importCode}
                            onChange={(e) => setImportCode(e.target.value.toUpperCase())}
                            disabled={isImporting}
                            className={cn(
                              "w-full px-4 py-3 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-center font-bold font-mono text-base tracking-widest",
                              theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-white placeholder-slate-700" : "bg-white border-slate-200 text-black placeholder-slate-350"
                            )}
                            maxLength={10}
                          />
                        </div>
                      )}
                    </div>

                    {!importSuccess && (
                      <div className="pt-4">
                        <button
                          onClick={() => {
                            if (!isImporting && importCode.trim()) {
                              handleImportSharedEntries();
                            }
                          }}
                          disabled={isImporting || !importCode.trim()}
                          className={cn(
                            "w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black tracking-wider text-xs uppercase transition-all shadow-md shadow-emerald-100 dark:shadow-none cursor-pointer flex items-center justify-center gap-2",
                            (isImporting || !importCode.trim()) && "opacity-55 cursor-not-allowed"
                          )}
                        >
                          {isImporting ? (
                            <>
                              <Loader2 size={14} className="animate-spin" />
                              <span>Importing...</span>
                            </>
                          ) : (
                            <span>Import Code</span>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* MODALS */}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className={cn(
            "fixed inset-0 z-[250] flex items-center justify-center p-4 backdrop-blur-md transition-colors duration-300 overflow-y-auto",
            theme === 'dark' ? "bg-black/75" : "bg-slate-900/50"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 15 }}
              className={cn(
                "w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center space-y-4 transition-colors duration-300 border",
                theme === 'dark' ? "bg-zinc-950 border-zinc-800 text-white" : "bg-white border-slate-100 text-slate-800"
              )}
            >
              <div className="relative mx-auto w-16 h-16 rounded-full flex items-center justify-center bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Trash2 size={30} className="animate-pulse" />
                <span className="absolute -top-1 -right-1 p-1 bg-rose-600 text-white rounded-full">
                  <AlertTriangle size={14} />
                </span>
              </div>

              <div className="space-y-2">
                <h3 className={cn(
                  "text-xl font-bold tracking-tight",
                  theme === 'dark' ? "text-slate-100" : "text-slate-900"
                )}>
                  Delete Cashbook?
                </h3>
                <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm leading-relaxed">
                  Are you sure you want to delete <span className="font-bold text-rose-600 dark:text-rose-400">"{books.find(b => b.id === deleteConfirmId)?.name || 'this cashbook'}"</span>?
                </p>
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/50 dark:border-rose-900/30 text-[11px] text-rose-700 dark:text-rose-300 font-medium text-left flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-rose-500" />
                  <span>All entries, transaction records, and attachments within this cashbook will be permanently deleted.</span>
                </div>
                <div className="pt-2 text-left flex justify-center">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs select-none">
                    <input 
                      type="checkbox" 
                      checked={deleteConfirmed} 
                      onChange={(e) => setDeleteConfirmed(e.target.checked)}
                      className="rounded text-rose-600 focus:ring-rose-500 border-slate-300 dark:border-slate-800 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-slate-600 dark:text-slate-400 font-bold">I confirm deleting this cashbook</span>
                  </label>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button 
                  type="button"
                  onClick={() => { setDeleteConfirmId(null); setDeleteConfirmed(false); }}
                  className={cn(
                    "flex-1 py-3 border rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer",
                    theme === 'dark' 
                      ? "border-zinc-800 text-slate-300 hover:bg-zinc-900" 
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  )}
                >
                  Cancel
                </button>
                <button 
                  type="button"
                  onClick={confirmDeleteBook}
                  disabled={!deleteConfirmed}
                  className={cn(
                    "flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs sm:text-sm transition-all shadow-lg shadow-rose-600/20 active:scale-95 cursor-pointer flex items-center justify-center gap-1.5",
                    !deleteConfirmed && "opacity-50 cursor-not-allowed shadow-none"
                  )}
                >
                  <Trash2 size={15} />
                  <span>Yes, Delete</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Transaction Delete Confirmation Modal */}
      <AnimatePresence>
        {transactionToDelete && (
          <div className={cn(
            "fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300 overflow-y-auto",
            theme === 'dark' ? "bg-black/60" : "bg-indigo-900/10"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center space-y-4 transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center mx-auto transition-colors duration-300",
                theme === 'dark' ? "bg-rose-900/20 text-rose-400" : "bg-rose-50 text-rose-600"
              )}>
                <Trash2 size={32} />
              </div>
              <div className="space-y-2">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-slate-100" : "text-slate-800"
                )}>Delete Entry?</h3>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  Are you sure you want to delete this entry? Once deleted, it cannot be recovered.
                </p>
                <div className="pt-2 text-left flex justify-center">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs select-none">
                    <input 
                      type="checkbox" 
                      checked={deleteConfirmed} 
                      onChange={(e) => setDeleteConfirmed(e.target.checked)}
                      className="rounded text-rose-600 focus:ring-rose-500 border-slate-300 dark:border-slate-800 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-slate-500 dark:text-slate-400 font-bold">I confirm this deletion</span>
                  </label>
                </div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => { setTransactionToDelete(null); }}
                  className="flex-1 py-3 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  onClick={confirmDeleteTransaction}
                  disabled={!deleteConfirmed}
                  className={cn(
                    "flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
                    theme === 'dark' ? "shadow-none" : "shadow-lg shadow-rose-100"
                  )}
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* AI Upload Status Popup Modal */}
      <AnimatePresence>
        {showAiWarning && (
          <div 
            onClick={() => setShowAiWarning(false)}
            className={cn(
              "fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-md transition-colors duration-300",
              theme === 'dark' ? "bg-black/70" : "bg-slate-900/40"
            )}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "w-full max-w-md rounded-3xl p-6 sm:p-7 shadow-2xl text-center space-y-5 transition-colors duration-300 border relative overflow-hidden",
                theme === 'dark' 
                  ? "bg-zinc-950 border-zinc-800 text-white" 
                  : "bg-white border-slate-200 text-slate-800"
              )}
            >
              {/* Decorative background glow */}
              <div className="absolute -top-16 -left-16 w-36 h-36 bg-indigo-500/15 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -bottom-16 -right-16 w-36 h-36 bg-purple-500/15 rounded-full blur-2xl pointer-events-none" />

              {/* Icon badge */}
              <div className="flex justify-center">
                <div className={cn(
                  "w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg transition-transform",
                  theme === 'dark'
                    ? "bg-indigo-950/80 border border-indigo-800/60 text-indigo-400 shadow-indigo-950/50"
                    : "bg-indigo-50 border border-indigo-100 text-indigo-600 shadow-indigo-100/50"
                )}>
                  <Sparkles size={32} className="animate-pulse" />
                </div>
              </div>

              {/* Headline */}
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider rounded-full bg-indigo-100/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/40">
                  Coming Soon
                </span>
                <h3 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white uppercase leading-snug">
                  WE ARE WORKING AS SOON AS POSSIBLE IT WILL BE LIVE
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed font-medium max-w-xs mx-auto">
                  Our team is actively upgrading the AI bill scanning model for maximum speed and accuracy. This feature will be live shortly!
                </p>
              </div>

              {/* Dismiss Button */}
              <div className="pt-2">
                <button
                  onClick={() => {
                    vibrate(30);
                    setShowAiWarning(false);
                  }}
                  className={cn(
                    "w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider transition-all active:scale-[0.98] cursor-pointer shadow-md",
                    theme === 'dark'
                      ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-950"
                      : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200"
                  )}
                >
                  Got It
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Dynamic Full-Screen Image Lightbox Preview (Satisfies mobile-preview modal requirement) */}
      <AnimatePresence>
        {showFullScreenPreview && aiFilePreviewUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowFullScreenPreview(false)}
            className="fixed inset-0 z-[500] bg-black/95 flex flex-col items-center justify-center p-4 cursor-zoom-out backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-full max-h-[85vh] flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl bg-zinc-950 border border-zinc-800"
            >
              <img
                src={aiFilePreviewUrl}
                alt="Receipt Fullscreen Layout"
                className="max-w-full max-h-[85vh] object-contain"
                referrerPolicy="no-referrer"
              />
              <button
                onClick={() => setShowFullScreenPreview(false)}
                className="absolute top-4 right-4 p-2.5 rounded-full bg-black/75 text-white hover:bg-black hover:text-indigo-400 transition-colors border border-white/15 cursor-pointer"
                title="Close Preview"
              >
                <X size={20} />
              </button>
            </motion.div>
            <div className="mt-4 text-center select-none pointer-events-none">
              <p className="text-white/80 font-sans text-xs font-bold uppercase tracking-wider">Fullscreen Receipt view</p>
              <p className="text-white/45 font-sans text-[10px] mt-0.5">Click anywhere on the backdrop to exit</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Under Construction / OCR Parser Modal */}
      <AnimatePresence>
        {aiConstructionModal && (
          <div 
            onClick={() => {
              if (aiWorkflowStep !== 'scanning') {
                setAiConstructionModal(null);
              }
            }}
            className={cn(
              "fixed inset-0 z-[400] flex items-center justify-center p-4 backdrop-blur-xl transition-colors duration-300",
              theme === 'dark' ? "bg-slate-950/80" : "bg-slate-900/60"
            )}
          >
            {aiConstructionModal === 'ask' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ type: 'spring', damping: 25, stiffness: 250 }}
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  "relative w-full max-w-sm rounded-[32px] p-6 sm:p-8 shadow-3xl text-center space-y-6 transition-colors duration-300 border overflow-hidden",
                  theme === 'dark' ? "bg-zinc-950 border-zinc-900 shadow-black/80" : "bg-white border-slate-100 shadow-slate-200/50"
                )}
              >
                {/* Background Slowly Rotating Construction Gear */}
                <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none select-none">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 25, ease: "linear" }}
                    className={cn(
                      "opacity-[0.03] dark:opacity-[0.04]",
                      theme === 'dark' ? "text-indigo-400" : "text-indigo-900"
                    )}
                  >
                    <Settings size={280} strokeWidth={1} />
                  </motion.div>
                </div>

                {/* Close Button */}
                <button 
                  onClick={() => { vibrate(); setAiConstructionModal(null); }}
                  className={cn(
                    "absolute top-4 right-4 p-2 rounded-full border transition-all hover:scale-105 active:scale-95 cursor-pointer",
                    theme === 'dark' 
                      ? "border-zinc-800 hover:bg-zinc-900 text-slate-400 hover:text-white" 
                      : "border-slate-100 hover:bg-slate-50 text-slate-500 hover:text-slate-800"
                  )}
                >
                  <X size={16} />
                </button>

                {/* Glowing Dynamic Visual Header */}
                <div className="relative w-24 h-24 mx-auto flex items-center justify-center mt-3">
                  <motion.div 
                    animate={{ scale: [1, 1.4, 1], opacity: [0.6, 0.15, 0.6] }}
                    transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                    className="absolute inset-0 rounded-full bg-indigo-500/10 dark:bg-indigo-500/5"
                  />
                  <motion.div 
                    animate={{ scale: [1, 1.25, 1], opacity: [0.8, 0.3, 0.8] }}
                    transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut", delay: 0.5 }}
                    className="absolute inset-2 rounded-full bg-indigo-500/15 dark:bg-indigo-500/10"
                  />
                  
                  {/* Central Icon Container */}
                  <div className={cn(
                    "w-16 h-16 rounded-[22px] flex items-center justify-center relative shadow-xl",
                    theme === 'dark' ? "bg-gradient-to-tr from-indigo-900/40 to-violet-800/20" : "bg-indigo-50"
                  )}>
                    <motion.div
                      animate={{ scale: [0.95, 1.05, 0.95] }}
                      transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
                      className={theme === 'dark' ? "text-indigo-400" : "text-indigo-600"}
                    >
                      <MessageSquare size={28} strokeWidth={2.2} />
                    </motion.div>
                    
                    <motion.div 
                      animate={{ opacity: [0.4, 1, 0.4], scale: [0.8, 1.1, 0.8] }}
                      transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                      className="absolute bottom-1 right-1 text-amber-400"
                    >
                      <Sparkles size={14} fill="currentColor" />
                    </motion.div>
                  </div>
                </div>

                {/* Title & Subtitle */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-center gap-1.5">
                    <motion.div 
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ repeat: Infinity, duration: 1.5, delay: 0 }}
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                    />
                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500">Under Construction</span>
                  </div>
                  
                  <h3 className={cn(
                    "text-xl font-bold tracking-tight transition-colors duration-300",
                    theme === 'dark' ? "text-white" : "text-slate-900"
                  )}>
                    Ask AI Coming Soon
                  </h3>
                  
                  <p className={cn(
                    "text-sm leading-relaxed px-2 transition-colors duration-300 font-medium",
                    theme === 'dark' ? "text-slate-400" : "text-slate-600"
                    )}>
                    This AI feature is under development and will be released soon.
                  </p>
                </div>

                {/* Progress bar */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
                    <span>Development Progress</span>
                    <span className="text-indigo-500 font-black">78%</span>
                  </div>
                  <div className={cn(
                    "h-2 w-full rounded-full overflow-hidden relative",
                    theme === 'dark' ? "bg-zinc-900" : "bg-slate-100"
                  )}>
                    <motion.div 
                      initial={{ width: "0%" }}
                      animate={{ width: "78%" }}
                      transition={{ duration: 1.2, ease: "easeOut" }}
                      className="h-full bg-gradient-to-r from-indigo-500 to-violet-600 rounded-full relative"
                    >
                      <motion.div 
                        initial={{ left: "-100%" }}
                        animate={{ left: "100%" }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
                        className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-12"
                      />
                    </motion.div>
                  </div>
                </div>

                <button 
                  onClick={() => { vibrate(); setAiConstructionModal(null); }}
                  className={cn(
                    "w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-lg",
                    theme === 'dark' ? "shadow-indigo-950/20" : "shadow-indigo-100"
                  )}
                >
                  Awesome, I'll wait!
                </button>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ type: 'spring', damping: 28, stiffness: 220 }}
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  "relative w-full rounded-[32px] p-4 sm:p-8 shadow-3xl transition-all duration-300 border overflow-hidden",
                  aiWorkflowStep === 'confirmation' ? "max-w-4xl max-h-[92vh] flex flex-col" : "max-w-md",
                  theme === 'dark' ? "bg-zinc-950 border-zinc-900 shadow-black/80" : "bg-white border-slate-150 shadow-slate-200/50"
                )}
              >
                {/* 1. Group Size Selector Step */}
                {aiWorkflowStep === 'group' && (
                  <div className="space-y-6 relative">
                    <button 
                      onClick={() => { vibrate(); setAiConstructionModal(null); }}
                      className={cn(
                        "absolute top-0 right-0 p-2 rounded-full border transition-all hover:scale-105 active:scale-95 cursor-pointer",
                        theme === 'dark' 
                          ? "border-zinc-800 hover:bg-zinc-900 text-slate-400 hover:text-white" 
                          : "border-slate-100 hover:bg-slate-50 text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <X size={16} />
                    </button>

                    <div className="text-center space-y-3 pt-4">
                      <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                        <Users size={24} />
                      </div>
                      <h3 className={cn(
                        "text-xl font-extrabold tracking-tight transition-colors duration-300",
                        theme === 'dark' ? "text-white" : "text-zinc-900"
                      )}>Who was included in this expense?</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-sm">
                        Select group size to automatically divide and classify this bill.
                      </p>
                    </div>

                    <div className="flex flex-col items-center justify-center space-y-4">
                      <div className="flex items-center gap-6">
                        <button 
                          type="button"
                          onClick={() => {
                            vibrate();
                            setAiGroupSize(prev => Math.max(1, prev - 1));
                          }}
                          disabled={aiGroupSize <= 1}
                          className={cn(
                            "w-12 h-12 rounded-2xl border flex items-center justify-center transition-all font-bold hover:scale-105 active:scale-95 text-lg disabled:opacity-40 select-none cursor-pointer",
                            theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-800"
                          )}
                        >
                          -
                        </button>
                        
                        <div className="text-center min-w-[100px]">
                          <span className={cn(
                            "text-4xl font-black tracking-tight block",
                            theme === 'dark' ? "text-white" : "text-zinc-900"
                          )}>
                            {aiGroupSize}
                          </span>
                          <span className="text-xs font-semibold text-slate-400/80 uppercase tracking-widest mt-1 block">
                            {aiGroupSize === 1 ? 'Member' : 'Members'}
                          </span>
                        </div>

                        <button 
                          type="button"
                          onClick={() => {
                            vibrate();
                            setAiGroupSize(prev => Math.min(50, prev + 1));
                          }}
                          disabled={aiGroupSize >= 50}
                          className={cn(
                            "w-12 h-12 rounded-2xl border flex items-center justify-center transition-all font-bold hover:scale-105 active:scale-95 text-lg disabled:opacity-40 select-none cursor-pointer",
                            theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-800"
                          )}
                        >
                          +
                        </button>
                      </div>

                      <div className="text-center py-2 px-4 bg-indigo-50/20 dark:bg-indigo-950/25 rounded-2xl border border-indigo-500/10 text-xs font-bold text-indigo-650 dark:text-indigo-400">
                        {aiGroupSize === 1 ? '1 Member' : `${aiGroupSize} Members`} expense structure will be auto-calculated.
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 w-full">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiWorkflowStep('upload');
                        }}
                        className={cn(
                          "w-full py-4 rounded-2xl font-bold text-sm tracking-wide shadow-lg cursor-pointer flex items-center justify-center gap-2 text-white",
                          theme === 'dark'
                            ? "bg-indigo-600 md:hover:bg-indigo-500 md:hover:translate-y-[-1px] md:transition-all active:scale-95 shadow-indigo-950/40"
                            : "bg-indigo-600 md:hover:bg-indigo-700 md:hover:translate-y-[-1px] md:transition-all active:scale-95 shadow-indigo-100"
                        )}
                      >
                        Continue
                        <ArrowRight size={16} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiConstructionModal(null);
                        }}
                        className={cn(
                          "w-full py-2.5 rounded-xl font-bold text-xs tracking-wide cursor-pointer flex items-center justify-center gap-1.5 border transition-all hover:bg-slate-50 dark:hover:bg-zinc-900",
                          theme === 'dark'
                            ? "border-zinc-800 text-zinc-400"
                            : "border-slate-200 text-slate-500"
                        )}
                      >
                        Back to Dashboard
                      </button>
                    </div>
                  </div>
                )}

                {/* 1.5 File Upload Step */}
                {aiWorkflowStep === 'upload' && (
                  <div className="space-y-6 relative">
                    <button 
                      onClick={() => { vibrate(); setAiConstructionModal(null); }}
                      className={cn(
                        "absolute top-0 right-0 p-2 rounded-full border transition-all hover:scale-105 active:scale-95 cursor-pointer z-10",
                        theme === 'dark' 
                          ? "border-zinc-800 hover:bg-zinc-900 text-slate-400 hover:text-white" 
                          : "border-slate-100 hover:bg-slate-50 text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <X size={16} />
                    </button>

                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-zinc-900/60 font-sans pt-4">
                      <button
                        type="button"
                        onClick={() => setAiWorkflowStep('group')}
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                      >
                        <ArrowLeft size={14} /> Back
                      </button>
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/10 px-3 py-1 rounded-full uppercase tracking-wider">
                        {aiGroupSize} {aiGroupSize === 1 ? 'Member' : 'Members'} Selected
                      </span>
                    </div>

                    <div className="text-center space-y-1.5">
                      <h3 className={cn(
                        "text-lg font-extrabold transition-colors duration-300",
                        theme === 'dark' ? "text-white" : "text-black"
                      )}>Upload Bill or Document</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-xs text-center">
                        Camera snapshots, library photos, or PDF invoices are fully supported.
                      </p>
                    </div>

                    {/* Drag & Drop Zone */}
                    <div 
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                          startAiUploadReceiptParsing(e.dataTransfer.files);
                        }
                      }}
                      onClick={() => {
                        vibrate();
                        const el = document.getElementById('modal-ai-file-picker');
                        if (el) el.click();
                      }}
                      className={cn(
                        "border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer group",
                        theme === 'dark' ? "border-indigo-900/50 bg-indigo-900/5 hover:bg-indigo-900/10" : "border-indigo-200 bg-indigo-50/30 hover:bg-indigo-50/50"
                      )}
                    >
                      <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-xl shadow-sm flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
                        <Upload size={24} />
                      </div>
                      <div className="text-center font-sans">
                        <p className={cn(
                          "font-bold transition-colors text-sm",
                          theme === 'dark' ? "text-white" : "text-black"
                        )}>Drag & Drop bill here</p>
                        <p className={cn(
                          "text-xs transition-colors",
                          theme === 'dark' ? "text-slate-400" : "text-slate-500"
                        )}>or click to browse files</p>
                      </div>
                    </div>

                    {/* Quick Selection Buttons */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          const el = document.getElementById('modal-ai-file-picker');
                          if (el) el.click();
                        }}
                        className={cn(
                          "flex items-center justify-center gap-2 py-3 border rounded-xl text-xs font-bold transition-all cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-900 active:scale-95",
                          theme === 'dark' ? "border-zinc-800 text-slate-300" : "border-slate-200 text-slate-700"
                        )}
                      >
                        <Camera size={14} />
                        Camera / Gallery
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          const el = document.getElementById('modal-ai-file-picker');
                          if (el) el.click();
                        }}
                        className={cn(
                          "flex items-center justify-center gap-2 py-3 border rounded-xl text-xs font-bold transition-all cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-900 active:scale-95",
                          theme === 'dark' ? "border-zinc-800 text-slate-300" : "border-slate-200 text-slate-700"
                        )}
                      >
                        <FileText size={14} />
                        Upload PDF Bill
                      </button>
                    </div>

                    {/* Handwritten Bill Configuration Section */}
                    <div className={cn(
                      "p-3.5 rounded-2xl border transition-all space-y-3 font-sans",
                      isHandwritten 
                        ? (theme === 'dark' ? "bg-amber-950/20 border-amber-900/40 text-amber-300" : "bg-amber-50/50 border-amber-200 text-amber-900")
                        : (theme === 'dark' ? "bg-zinc-900/30 border-zinc-900/60 text-slate-400" : "bg-slate-50 border-slate-150 text-slate-600")
                    )}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileText size={16} className={isHandwritten ? "text-amber-500" : "text-slate-400"} />
                          <div>
                            <span className="text-xs font-bold block">Hand-written Bill?</span>
                            <span className="text-[10px] text-slate-400 dark:text-zinc-500 block">Optimized accuracy for hand-written bills</span>
                          </div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={isHandwritten}
                            onChange={(e) => {
                              vibrate();
                              setIsHandwritten(e.target.checked);
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-slate-200 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                        </label>
                      </div>

                      {isHandwritten && (
                        <div className="space-y-3 pt-2.5 border-t border-amber-200/40 dark:border-amber-900/30">
                          {/* Time Picker/Input */}
                          <div className="space-y-1">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-zinc-500 block">
                              What time was this bill paid?
                            </label>
                            <input 
                              type="text"
                              value={handwrittenTime}
                              onChange={(e) => setHandwrittenTime(e.target.value)}
                              placeholder="e.g., 01:20 PM or 21:30"
                              className={cn(
                                "w-full px-3 py-2 text-xs font-bold rounded-xl border focus:ring-1 focus:ring-amber-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-white text-zinc-900"
                              )}
                            />
                          </div>

                          {/* Food Item Toggle */}
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Is this a Food Item?</span>
                            <div className="flex bg-slate-100 dark:bg-zinc-900 p-0.5 rounded-lg border border-slate-200/50 dark:border-zinc-800">
                              {[
                                { val: true, label: "Yes" },
                                { val: false, label: "No" }
                              ].map((opt) => {
                                const isSel = handwrittenIsFood === opt.val;
                                return (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    onClick={() => {
                                      vibrate();
                                      setHandwrittenIsFood(opt.val);
                                    }}
                                    className={cn(
                                      "px-3 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap",
                                      isSel 
                                        ? "bg-amber-500 text-black shadow-sm" 
                                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                    )}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <input 
                      type="file"
                      multiple
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          startAiUploadReceiptParsing(e.target.files);
                        }
                      }}
                      className="hidden"
                      id="modal-ai-file-picker"
                    />

                    <div className="flex items-center gap-2.5 p-3.5 bg-amber-50 dark:bg-amber-900/10 rounded-xl text-amber-700 dark:text-amber-400 text-xs font-sans">
                      <div className="shrink-0"><Loader2 size={13} className="animate-spin" /></div>
                      <p>Full AI extraction automatically normalizes and splits currencies.</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        vibrate();
                        setAiConstructionModal(null);
                      }}
                      className={cn(
                        "w-full py-2.5 rounded-xl font-bold text-xs tracking-wide cursor-pointer flex items-center justify-center gap-1.5 border transition-all hover:bg-slate-50 dark:hover:bg-zinc-900 mt-2",
                        theme === 'dark'
                          ? "border-zinc-800 text-zinc-400"
                          : "border-slate-200 text-slate-500"
                      )}
                    >
                      Back to Dashboard
                    </button>
                  </div>
                )}

                {/* 2. Scanning Loader Step */}
                {aiWorkflowStep === 'scanning' && (
                  <div className="space-y-6 pt-4 text-center">
                    <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                      <motion.div 
                        animate={{ scale: [1, 1.4, 1], opacity: [0.6, 0.15, 0.6] }}
                        transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                        className="absolute inset-0 rounded-full bg-indigo-500/20 dark:bg-indigo-500/10"
                      />
                      <motion.div 
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                        className="w-16 h-16 rounded-full border-4 border-indigo-300 dark:border-zinc-800 border-t-indigo-600 dark:border-t-indigo-400 flex items-center justify-center"
                      />
                      <Sparkles size={22} className="absolute text-indigo-600 dark:text-indigo-400 animate-pulse" />
                    </div>

                    <div className="space-y-2">
                      <h3 className={cn(
                        "text-xl font-black tracking-tight",
                        theme === 'dark' ? "text-white" : "text-zinc-900"
                      )}>TrackBook AI is scanning your bills...</h3>
                      <p className="text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-widest animate-pulse max-w-xs mx-auto">
                        {aiScanStatus}
                      </p>

                      {/* 0 to 100% Progressive Loading Design / Line Loading Animation */}
                      <div className="max-w-xs mx-auto space-y-2 pt-1 pb-2">
                        <div className="flex items-center justify-between text-[11px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest leading-none">
                          <span>Scanning progress</span>
                          <span className="font-mono text-xs">{Math.round(aiProgress)}%</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-zinc-900 h-2 rounded-full overflow-hidden border border-slate-200/40 dark:border-zinc-800/40 relative">
                          <motion.div 
                            className="bg-indigo-600 dark:bg-indigo-400 h-full absolute left-0 top-0 rounded-full"
                            style={{ width: `${aiProgress}%` }}
                            transition={{ type: 'spring', damping: 20, stiffness: 80 }}
                          />
                        </div>
                        <div className="flex items-center justify-between px-1 text-[10px] font-black text-slate-400 dark:text-zinc-500 uppercase tracking-wider mt-1.5">
                          <span>Est. Time Remaining</span>
                          <span className="font-mono text-indigo-600 dark:text-indigo-400 animate-pulse">{aiTimeRemaining}</span>
                        </div>
                      </div>

                      {/* Professional Processing Timeline */}
                      <div className="max-w-xs mx-auto pt-4 pb-2 border-t border-slate-100 dark:border-zinc-900/60 text-left">
                        <p className="text-[10px] font-black text-slate-400 dark:text-zinc-500 uppercase tracking-widest mb-3">Live Processing Timeline</p>
                        <ProcessingTimeline currentStepId={aiCurrentStepId} completedSteps={aiCompletedSteps} theme={theme} />
                      </div>
                    </div>

                    <div className="text-xs text-slate-400 dark:text-zinc-500 max-w-xs mx-auto leading-relaxed">
                      TrackBook AI is extracting receipt data, mapping categories, and parsing your splits. Please do not close this window.
                    </div>

                    {/* Floating Network Status Badge */}
                    <div className="absolute bottom-16 right-4 md:right-6 z-50">
                      <AnimatePresence>
                        {aiNetworkState === 'good' && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 10 }}
                            className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-2xl p-3 shadow-lg max-w-[200px] text-left flex items-start gap-2 backdrop-blur-md"
                          >
                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping mt-1 shrink-0" />
                            <div>
                              <h4 className="text-[10px] font-black text-emerald-800 dark:text-emerald-400 leading-none">Connection: Good</h4>
                              <p className="text-[9px] text-emerald-600 dark:text-emerald-500 font-medium leading-tight mt-0.5">Uploads are running normally.</p>
                            </div>
                          </motion.div>
                        )}
                        {aiNetworkState === 'slow' && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 10 }}
                            className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-2xl p-3 shadow-lg max-w-[200px] text-left flex items-start gap-2 backdrop-blur-md animate-pulse"
                          >
                            <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse mt-1 shrink-0" />
                            <div>
                              <h4 className="text-[10px] font-black text-amber-800 dark:text-amber-400 leading-none">Connection: Slow</h4>
                              <p className="text-[9px] text-amber-600 dark:text-amber-500 font-medium leading-tight mt-0.5">
                                Internet is slower than usual. Receipt scanning continues automatically.
                              </p>
                            </div>
                          </motion.div>
                        )}
                        {aiNetworkState === 'offline' && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 10 }}
                            className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-3 shadow-lg max-w-[200px] text-left flex items-start gap-2 backdrop-blur-md border-l-4 border-l-rose-500"
                          >
                            <div className="w-2 h-2 rounded-full bg-rose-500 animate-ping mt-1 shrink-0" />
                            <div>
                              <h4 className="text-[10px] font-black text-rose-800 dark:text-rose-400 leading-none">Connection Lost</h4>
                              <p className="text-[9px] text-rose-600 dark:text-rose-500 font-medium leading-tight mt-0.5 animate-pulse">
                                Waiting for connection... Do not close page.
                              </p>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Background and Cancel Buttons */}
                    <div className="flex items-center gap-3 max-w-xs mx-auto pt-4 border-t border-slate-100 dark:border-zinc-900/60">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          // Keep processing but leave immediately
                          setAiConstructionModal(null);
                          const slug = getBookSlug(activeBook?.name || '', activeBook?.id || '');
                          navigate(`/cashbooks/${slug}/entries`);
                        }}
                        className={cn(
                          "flex-1 py-2 rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all border",
                          theme === 'dark'
                            ? "border-zinc-800 text-zinc-300 bg-zinc-900 hover:bg-zinc-850"
                            : "border-slate-250 text-slate-700 bg-slate-50 hover:bg-slate-100"
                        )}
                      >
                        Back to Dashboard
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          cancelScanRef.current = true;
                          setAiWorkflowStep('group');
                          setIsUploading(false);
                          setAiConstructionModal(null);
                        }}
                        className={cn(
                          "flex-1 py-2 rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all border",
                          "border-rose-250 text-rose-600 bg-rose-50 hover:bg-rose-100 dark:border-rose-950/40 dark:text-rose-400 dark:bg-rose-950/20 dark:hover:bg-rose-950/45"
                        )}
                      >
                        Cancel Scan
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. Confirmation Step */}
                {aiWorkflowStep === 'confirmation' && (
                  <div className="space-y-4 text-left flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-zinc-900/60 font-sans shrink-0">
                      <div className="flex items-center gap-2">
                        <Sparkles size={18} className="text-indigo-600 dark:text-indigo-400 animate-pulse" />
                        <h3 className={cn(
                          "text-lg font-extrabold tracking-tight",
                          theme === 'dark' ? "text-white" : "text-zinc-900"
                        )}>Verify Split Entry</h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={cn(
                          "rounded font-black text-[10px] px-2.5 py-1 uppercase tracking-widest",
                          aiOcrConfidence < 80 
                            ? "bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400"
                            : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                        )}>
                          Confidence: {aiOcrConfidence}% {aiOcrConfidence < 80 ? '(Review Required)' : ''}
                        </span>
                        {aiOcrDuration > 0 && (
                          <span className="rounded bg-slate-50 dark:bg-zinc-900 text-slate-400 dark:text-zinc-500 font-mono text-[9px] px-2 py-1 border border-slate-100 dark:border-zinc-850">
                            {(aiOcrDuration / 1000).toFixed(2)}s
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col md:grid md:grid-cols-5 gap-4 overflow-hidden flex-1 min-h-0 w-full">
                      {/* Left Side: Thumbnail Preview */}
                      <div className="md:col-span-2 space-y-3 shrink-0">
                        <div className={cn(
                          "rounded-2xl border p-3 text-center space-y-2.5 shadow-inner",
                          theme === 'dark' ? "bg-zinc-900/40 border-zinc-900" : "bg-slate-50/50 border-slate-150"
                        )}>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Receipt Preview</span>
                            <span className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">
                              {aiGroupSize} {aiGroupSize === 1 ? 'Member' : 'Members'}
                            </span>
                          </div>

                          {aiFilePreviewUrl ? (
                            <div 
                              onClick={() => setShowFullScreenPreview(true)}
                              className="relative rounded-xl overflow-hidden aspect-[16/9] md:aspect-[3/4] bg-slate-100 dark:bg-zinc-950 flex items-center justify-center border border-slate-200 dark:border-zinc-850 shadow-inner cursor-pointer group/preview"
                            >
                              <img 
                                src={aiFilePreviewUrl} 
                                alt="Receipt Thumbnail" 
                                className="w-full h-full object-cover group-hover/preview:scale-105 transition-transform duration-300"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/preview:opacity-100 flex items-center justify-center transition-opacity duration-200">
                                <span className="text-[10px] font-bold text-white bg-indigo-600 px-2 py-1 rounded shadow">Click to Expand</span>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-xl border-2 border-dashed border-slate-200 dark:border-zinc-800 flex flex-col items-center justify-center p-3 md:p-6 aspect-[16/9] md:aspect-[3/4] text-slate-400 bg-slate-100/50 dark:bg-zinc-950">
                              <FileText size={24} className="stroke-[1.5] text-slate-400 dark:text-zinc-600" />
                              <span className="text-[10px] font-bold mt-1">Document processed</span>
                              <span className="text-[9px] text-slate-400 mt-0.5 truncate max-w-full px-2 font-mono">
                                {aiFile?.name}
                              </span>
                            </div>
                          )}
                          <div className="text-[10px] font-black text-emerald-500 flex items-center justify-center gap-1">
                            <Check size={12} strokeWidth={3} />
                            Classified: {aiBillType} Detection
                          </div>
                        </div>
                      </div>

                      {/* Right Side: Form Fields to verify */}
                      <div className="md:col-span-3 space-y-4 overflow-y-auto flex-1 md:h-full min-h-0 pr-1 pb-4">
                        <div className="grid grid-cols-2 gap-4 font-sans">
                          {/* Amount */}
                          <div className="space-y-1.5 col-span-2 sm:col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Amount</label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                              <input 
                                type="number"
                                value={aiAmount}
                                onChange={(e) => setAiAmount(e.target.value)}
                                className={cn(
                                  "w-full pl-7 pr-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                  theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                                )}
                              />
                            </div>
                          </div>

                          {/* Merchant */}
                          <div className="space-y-1.5 col-span-2 sm:col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Merchant</label>
                            <input 
                              type="text"
                              value={aiMerchant}
                              onChange={(e) => setAiMerchant(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>

                          {/* Date */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Date</label>
                            <input 
                              type="text"
                              value={aiDate}
                              onChange={(e) => setAiDate(e.target.value)}
                              placeholder="DD-MM-YYYY"
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>

                          {/* Time */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Time</label>
                            <input 
                              type="text"
                              value={aiTime}
                              onChange={(e) => setAiTime(e.target.value)}
                              placeholder="e.g., 01:20 PM"
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>

                          {/* Bill Type Category selection */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Bill Type</label>
                            <select 
                              value={aiBillType}
                              onChange={(e) => setAiBillType(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors appearance-none cursor-pointer",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            >
                              {["Restaurant", "Food", "Taxi", "Cab", "Bus", "Train", "Flight", "Fuel", "Groceries", "Medical", "Shopping", "Utilities", "Internet", "Recharge", "Hotel", "Entertainment"].map(t => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                          </div>

                          {/* Ledger Category selection */}
                          <div className="space-y-1.5 col-span-1">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Category</label>
                            <select 
                              value={aiCategory}
                              onChange={(e) => setAiCategory(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors appearance-none cursor-pointer",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            >
                              {["Food", "Transport", "Utilities", "Shopping", "Entertainment", "Health", "Education", "Salary", "Other"].map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </div>

                          {/* Description field */}
                          <div className="space-y-1.5 col-span-2">
                            <label className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Generated Description</label>
                            <input 
                              type="text"
                              value={aiDescription}
                              onChange={(e) => setAiDescription(e.target.value)}
                              className={cn(
                                "w-full px-4 py-3 rounded-xl border text-sm font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-colors",
                                theme === 'dark' ? "border-zinc-800 bg-zinc-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                              )}
                            />
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-zinc-900/60 font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              vibrate();
                              setAiWorkflowStep('group');
                              setAiFile(null);
                              setAiFilePreviewUrl('');
                              setAiConstructionModal(null);
                            }}
                            className={cn(
                              "flex-1 py-3 rounded-xl font-bold text-xs tracking-wide border cursor-pointer active:scale-95 transition-all text-center flex items-center justify-center gap-1.5",
                              theme === 'dark' 
                                ? "border-zinc-800 text-slate-400 hover:bg-zinc-900" 
                                : "border-slate-200 text-slate-500 hover:bg-slate-50"
                            )}
                          >
                            <Trash2 size={13} />
                            Discard
                          </button>
                          
                          <button
                            type="button"
                            onClick={async () => {
                              vibrate();
                              await handleSaveAiEntry();
                            }}
                            className={cn(
                              "flex-[2] py-3 rounded-xl font-black text-xs tracking-wide shadow-md active:scale-95 text-center flex items-center justify-center gap-1.5 cursor-pointer text-white",
                              theme === 'dark' 
                                ? "bg-indigo-600 md:hover:bg-indigo-500 md:transition-colors shadow-indigo-950/50" 
                                : "bg-indigo-600 md:hover:bg-indigo-700 md:transition-colors shadow-indigo-100"
                            )}
                          >
                            <Check size={13} />
                            SAVE ENTRY
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. Completion Step */}
                {aiWorkflowStep === 'completion' && (
                  <div className="space-y-6 text-center py-6">
                    <motion.div 
                      initial={{ scale: 0 }}
                      animate={{ scale: [0, 1.2, 1] }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                      className="w-20 h-20 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-sm"
                    >
                      <Check size={40} strokeWidth={3} className="text-emerald-500" />
                    </motion.div>

                    <div className="space-y-2">
                      <h3 className={cn(
                        "text-xl font-extrabold tracking-tight",
                        theme === 'dark' ? "text-white" : "text-zinc-900"
                      )}>Receipt imported successfully.</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-xs max-w-xs mx-auto leading-relaxed">
                        Your split entry has been successfully verified, parsed, and logged to your cashbook ledger.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 max-w-xs mx-auto pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiWorkflowStep('group');
                          setAiGroupSize(1);
                          setIsUploading(false);
                          setHandwrittenQueue([]);
                          setCurrentQueueIndex(0);
                          setAiConstructionModal(null);
                          const slug = getBookSlug(activeBook?.name || '', activeBook?.id || '');
                          navigate(`/cashbooks/${slug}/entries`);
                        }}
                        className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all shadow-md text-center"
                      >
                        Review Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setAiWorkflowStep('group');
                          setAiGroupSize(1);
                          setIsUploading(false);
                          setHandwrittenQueue([]);
                          setCurrentQueueIndex(0);
                        }}
                        className={cn(
                          "w-full py-2.5 rounded-xl font-bold text-xs tracking-wide cursor-pointer transition-all border text-center",
                          theme === 'dark'
                            ? "border-zinc-800 text-zinc-350 bg-zinc-900/60 hover:bg-zinc-850"
                            : "border-slate-200 text-slate-650 bg-slate-50 hover:bg-slate-100"
                        )}
                      >
                        Upload Another Receipt
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        )}
      </AnimatePresence>

      {/* AI Drop Zone Modal */}
      <AnimatePresence>
        {showDropZone && (
          <div className={cn(
            "fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-md transition-colors duration-300",
            theme === 'dark' ? "bg-black/70" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className={cn(
                "w-full max-w-md rounded-3xl p-8 shadow-2xl space-y-6 transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white border border-slate-100"
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>Drop Images</h3>
                <button 
                  onClick={() => setShowDropZone(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                >
                  <X size={20} className="text-slate-400" />
                </button>
              </div>

              <div 
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files) {
                    processFiles(e.dataTransfer.files);
                    setShowDropZone(false);
                  }
                }}
                onClick={() => triggerUploadSelector('ai')}
                className={cn(
                  "border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer group",
                  theme === 'dark' ? "border-indigo-900/50 bg-indigo-900/5 hover:bg-indigo-900/10" : "border-indigo-200 bg-indigo-50/30 hover:bg-indigo-50/50"
                )}
              >
                <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-2xl shadow-sm flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
                  <Upload size={32} />
                </div>
                <div className="text-center">
                  <p className={cn(
                    "font-bold transition-colors duration-300",
                    theme === 'dark' ? "text-white" : "text-black"
                  )}>Drag & Drop images here</p>
                  <p className={cn(
                    "text-sm transition-colors duration-300",
                    theme === 'dark' ? "text-slate-400" : "text-slate-500"
                  )}>or click to browse files</p>
                </div>
              </div>

              <div className="flex items-center gap-2 p-4 bg-amber-50 dark:bg-amber-900/10 rounded-xl text-amber-700 dark:text-amber-400 text-xs">
                <div className="shrink-0"><Loader2 size={14} className="animate-spin" /></div>
                <p>AI will process images one by one. Max 5 images allowed.</p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create Book Modal */}
      <AnimatePresence>
        {isCreatingBook && (
          <div className={cn(
            "fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
            isTourOpen && "pt-14 sm:pt-4",
            theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "w-full max-w-md rounded-3xl p-6 shadow-2xl transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>Create New Book</h3>
                {!(isTourOpen && isTourMandatory) && (
                  <button
                    onClick={() => {
                      setIsCreatingBook(false);
                      setBookCreateError(null);
                    }}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                  >
                    <X size={20} className="text-slate-400" />
                  </button>
                )}
              </div>
              <form onSubmit={handleCreateBook} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Book Name</label>
                  <input
                    autoFocus={!isTourOpen}
                    type="text"
                    placeholder="e.g., Personal, Business"
                    value={newBookName}
                    onChange={(e) => {
                      setNewBookName(e.target.value);
                      if (bookCreateError) setBookCreateError(null);
                    }}
                    className={cn(
                      "w-full px-4 py-3 rounded-xl border focus:ring-2 outline-none transition-all",
                      bookCreateError
                        ? "border-rose-500 focus:ring-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20 text-rose-900 dark:text-rose-100"
                        : theme === 'dark' ? "bg-slate-800 border-slate-800 text-white focus:ring-indigo-500" : "bg-slate-50 border-slate-200 text-black focus:ring-indigo-500"
                    )}
                  />
                  {bookCreateError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 pt-1">
                      <AlertCircle size={13} className="shrink-0" />
                      <span>{bookCreateError}</span>
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Creation Date</label>
                  <input
                    type="text"
                    disabled
                    value={safeFormatDate(new Date())}
                    className={cn(
                      "w-full px-4 py-3 rounded-xl border outline-none cursor-not-allowed",
                      theme === 'dark' ? "bg-slate-800/50 border-slate-800 text-slate-500" : "bg-slate-100 border-slate-200 text-slate-400"
                    )}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!newBookName.trim() || isSubmitting}
                  className={cn(
                    "w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all cursor-pointer",
                    (!newBookName.trim() || isSubmitting) && "opacity-60 cursor-not-allowed",
                    theme === 'dark' ? "shadow-none" : "shadow-lg shadow-indigo-100"
                  )}
                >
                  Create Book
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Book Modal */}
      <AnimatePresence>
        {isEditingBook && (
          <div className={cn(
            "fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
            theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "w-full max-w-md rounded-3xl p-6 shadow-2xl transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>Edit Book Name</h3>
                <button
                  onClick={() => {
                    setIsEditingBook(null);
                    setBookEditError(null);
                  }}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                >
                  <X size={20} className="text-slate-400" />
                </button>
              </div>
              <form onSubmit={handleUpdateBook} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Book Name</label>
                  <input
                    autoFocus
                    type="text"
                    value={editBookName}
                    onChange={(e) => {
                      setEditBookName(e.target.value);
                      if (bookEditError) setBookEditError(null);
                    }}
                    className={cn(
                      "w-full px-4 py-3 rounded-xl border focus:ring-2 outline-none transition-all",
                      bookEditError
                        ? "border-rose-500 focus:ring-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20 text-rose-900 dark:text-rose-100"
                        : theme === 'dark' ? "bg-slate-800 border-slate-800 text-white focus:ring-indigo-500" : "bg-slate-50 border-slate-200 text-black focus:ring-indigo-500"
                    )}
                  />
                  {bookEditError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 pt-1">
                      <AlertCircle size={13} className="shrink-0" />
                      <span>{bookEditError}</span>
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={!editBookName.trim()}
                  className={cn(
                    "w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all cursor-pointer",
                    !editBookName.trim() && "opacity-60 cursor-not-allowed",
                    theme === 'dark' ? "shadow-none" : "shadow-lg shadow-indigo-100"
                  )}
                >
                  Save Changes
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Profile Settings Modal */}
      {(() => {
        const handleSendLinkingOtp = async () => {
          if (!supabase || !session?.user) return;
          if (!phoneNumberToLink) {
            setProfileError('Please enter a valid phone number.');
            return;
          }
          
          setProfileLoading(true);
          setProfileError(null);
          setProfileSuccess(null);
          
          // Disable phone linking and trigger coming soon flow
          setShowPhoneLinkingComingSoon(true);
          setProfileLoading(false);
          return;
        };

        const handleVerifyLinkingOtp = async () => {
          setProfileError('Phone number linking is currently under development.');
          return;
        };

        const handleSaveProfileName = async () => {
          if (!supabase || !session?.user) return;
          const trimmed = userName.trim();
          if (!trimmed) {
            setProfileError('Username cannot be empty.');
            return;
          }
          setProfileLoading(true);
          setProfileError(null);
          setProfileSuccess(null);
          
          try {
            const { error: authErr } = await supabase.auth.updateUser({
              data: { 
                full_name: trimmed,
                name: trimmed,
                username: trimmed,
                user_name: trimmed
              }
            });
            if (authErr) throw authErr;
            
            try {
              await supabase.from('profiles').upsert({
                id: session.user.id,
                email: session.user.email || null,
                full_name: trimmed,
                phone: session.user.phone || null,
                phone_verified: session.user.phone_confirmed_at ? true : false,
              }, { onConflict: 'id' });
            } catch (dbErr) {
              console.warn('Profiles table sync failed:', dbErr);
            }
            
            setUserName(trimmed);
            setProfileSuccess('Profile name updated successfully!');
            setTimeout(() => {
              setIsEditingName(false);
              setProfileSuccess(null);
            }, 1500);
          } catch (err: any) {
            console.error('Error saving profile name:', err);
            setProfileError(err.message || 'Failed to save changes.');
          } finally {
            setProfileLoading(false);
          }
        };

        const handleCloseProfileModal = () => {
          setIsEditingName(false);
          setLinkingMode('view');
          setPhoneNumberToLink('');
          setLinkingOtp('');
          setLinkingOtpSent(false);
          setProfileError(null);
          setProfileSuccess(null);
        };

        return (
          <AnimatePresence>
            {isEditingName && (
              <div className={cn(
                "fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
                theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
              )}>
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className={cn(
                    "w-full max-w-md rounded-3xl p-6 shadow-2xl transition-colors duration-300",
                    theme === 'dark' ? "bg-slate-900 border border-slate-800" : "bg-white border border-slate-100"
                  )}
                >
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                      {linkingMode !== 'view' && (
                        <button 
                          onClick={() => {
                            setLinkingMode('view');
                            setLinkingOtpSent(false);
                            setProfileError(null);
                            setProfileSuccess(null);
                          }}
                          className={cn(
                            "p-1.5 rounded-lg transition-colors cursor-pointer",
                            theme === 'dark' ? "hover:bg-slate-800 text-slate-300" : "hover:bg-slate-100 text-slate-600"
                          )}
                        >
                          <ArrowLeft size={16} />
                        </button>
                      )}
                      <h3 className={cn(
                        "text-lg font-extrabold transition-colors duration-300",
                        theme === 'dark' ? "text-white" : "text-slate-900"
                      )}>
                        {linkingMode === 'view' ? 'Profile Settings' :
                         linkingMode === 'link' ? 'Link Phone Number' : 'Change Phone Number'}
                      </h3>
                    </div>
                    <button onClick={handleCloseProfileModal} className={cn(
                      "p-2 rounded-full transition-colors cursor-pointer",
                      theme === 'dark' ? "hover:bg-slate-800" : "hover:bg-slate-100"
                    )}>
                      <X size={20} className="text-slate-400" />
                    </button>
                  </div>

                  {/* Errors / Success Status lines */}
                  <AnimatePresence mode="wait">
                    {profileError && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 flex items-start gap-2.5"
                      >
                        <AlertCircle className="text-rose-500 shrink-0 mt-0.5" size={14} />
                        <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 leading-normal">
                          {profileError}
                        </span>
                      </motion.div>
                    )}
                    {profileSuccess && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mb-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 flex items-start gap-2.5"
                      >
                        <CheckCircle2 className="text-emerald-500 shrink-0 mt-0.5" size={14} />
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 leading-normal">
                          {profileSuccess}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {linkingMode === 'view' ? (
                    <div className="space-y-4">
                      {/* Name input */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block ml-1">Your Name</label>
                        <input
                          type="text"
                          value={userName}
                          onChange={(e) => setUserName(e.target.value)}
                          placeholder="Your full name"
                          className={cn(
                            "w-full px-4 py-3 rounded-2xl border outline-none text-xs font-semibold focus:ring-4 transition-all",
                            theme === 'dark' 
                              ? "border-slate-800 bg-slate-900 text-white focus:border-indigo-500 focus:ring-indigo-950/40" 
                              : "border-slate-200 bg-slate-50 text-slate-800 focus:border-indigo-500 focus:ring-indigo-100"
                          )}
                        />
                      </div>

                      {/* Email (Read Only) */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block ml-1">Email Address</label>
                        <div className="relative">
                          <Mail size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            readOnly
                            disabled
                            value={session?.user?.email || 'No email registered (Phone Auth)'}
                            className={cn(
                              "w-full pl-10 pr-4 py-3 rounded-2xl border outline-none text-xs font-semibold select-all cursor-not-allowed opacity-75",
                              theme === 'dark' 
                                ? "border-slate-800/80 bg-slate-950/40 text-slate-400" 
                                : "border-slate-150 bg-slate-100/50 text-slate-500"
                            )}
                          />
                        </div>
                        <span className="text-[8.5px] font-bold text-slate-400 dark:text-slate-500 block ml-1">
                          Email cannot be modified
                        </span>
                      </div>

                      {/* Phone linking status section */}
                      <div className="p-4 rounded-2xl border border-dashed flex flex-col gap-3 transition-colors duration-300 mt-2 bg-slate-50/50 dark:bg-slate-950/20 border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Phone size={14} className="text-slate-400" />
                            <span className={cn(
                              "text-xs font-extrabold uppercase tracking-wider",
                              theme === 'dark' ? "text-slate-300" : "text-slate-700"
                            )}>Phone Authentication</span>
                          </div>
                          {userPhoneVerified ? (
                            <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/30">
                              ✓ Verified Mobile Number
                            </span>
                          ) : userPhone ? (
                            <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider bg-yellow-100 text-yellow-850 dark:bg-yellow-950/30 dark:text-yellow-400 border border-yellow-200">
                              Unverified
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                              Unlinked
                            </span>
                          )}
                        </div>

                        {userPhone ? (
                          <div className="flex flex-col gap-2 mt-1">
                            <div className="flex items-center justify-between gap-3 bg-slate-100/30 dark:bg-zinc-900/30 p-2.5 rounded-xl border border-slate-150/50 dark:border-zinc-800/50">
                              <div className="flex items-center gap-2">
                                <Lock size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                                <span className="text-xs font-mono font-black tracking-wider text-slate-800 dark:text-slate-200">
                                  {userPhone}
                                </span>
                              </div>
                            </div>
                            <p className="text-[9.5px] font-bold text-rose-500 dark:text-rose-400 bg-rose-500/5 p-2.5 rounded-xl border border-rose-500/10 leading-normal mt-1">
                              ⚠️ This mobile number is permanently linked to your account. For security reasons it cannot be changed without administrator verification.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 mt-1">
                            <p className="text-[10.5px] font-bold text-slate-400 dark:text-slate-500 leading-normal">
                              Link your phone number to sign in instantly with dynamic SMS OTP.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setShowPhoneLinkingComingSoon(true);
                              }}
                              className="text-[10.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 hover:underline text-left cursor-pointer self-start"
                            >
                              Link Phone Number
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Primary Actions */}
                      <div className="pt-2 space-y-2.5">
                        <button
                          disabled={profileLoading}
                          onClick={handleSaveProfileName}
                          className={cn(
                            "w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-indigo-500/10",
                            theme === 'dark' ? "shadow-none" : ""
                          )}
                        >
                          {profileLoading ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            'Save Settings'
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleReplayTour}
                          className={cn(
                            "w-full py-3 rounded-2xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer border",
                            theme === 'dark'
                              ? "bg-slate-950/60 border-slate-800 text-indigo-400 hover:bg-slate-800"
                              : "bg-indigo-50/60 border-indigo-100 text-indigo-700 hover:bg-indigo-100/70"
                          )}
                        >
                          <Compass size={15} />
                          Replay App Tutorial
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* OTP flow UI for Link/Change phone number */
                    <div className="space-y-4">
                      {!linkingOtpSent ? (
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block ml-1">Phone Number</label>
                            <CountryCodePicker
                              selectedCountry={linkingSelectedCountry}
                              onSelectCountry={setLinkingSelectedCountry}
                              phoneNumber={phoneNumberToLink}
                              onPhoneNumberChange={setPhoneNumberToLink}
                              theme={theme === 'dark' ? 'dark' : 'light'}
                              isDesktop={false}
                            />
                            <span className="text-[8.5px] font-bold text-slate-400 dark:text-slate-500 block ml-1 leading-normal">
                              Select your country code and enter your mobile number.
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={profileLoading}
                            onClick={handleSendLinkingOtp}
                            className={cn(
                              "w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-indigo-500/10",
                              theme === 'dark' ? "shadow-none" : ""
                            )}
                          >
                            {profileLoading ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              'Send Verification OTP'
                            )}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block ml-1">6-Digit SMS Verification OTP</label>
                            <div className="relative">
                              <Key size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                autoFocus
                                maxLength={6}
                                value={linkingOtp}
                                onChange={(e) => setLinkingOtp(e.target.value)}
                                placeholder="Enter 6-digit code"
                                className={cn(
                                  "w-full pl-10 pr-4 py-3 rounded-2xl border outline-none text-xs font-semibold focus:ring-4 transition-all text-center tracking-widest font-mono",
                                  theme === 'dark' 
                                    ? "border-slate-800 bg-slate-900 text-white focus:border-indigo-500 focus:ring-indigo-950/40" 
                                    : "border-slate-200 bg-slate-50 text-slate-800 focus:border-indigo-500 focus:ring-indigo-100"
                                )}
                              />
                            </div>
                            <div className="flex justify-between items-center px-1 pt-1">
                              <button
                                type="button"
                                onClick={() => setLinkingOtpSent(false)}
                                className="text-[9.5px] font-bold text-blue-600 hover:underline cursor-pointer"
                              >
                                Edit Phone Number
                              </button>
                              <button
                                type="button"
                                onClick={handleSendLinkingOtp}
                                className="text-[9.5px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:underline cursor-pointer"
                              >
                                Resend SMS OTP
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={profileLoading}
                            onClick={handleVerifyLinkingOtp}
                            className={cn(
                              "w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-emerald-500/10",
                              theme === 'dark' ? "shadow-none" : ""
                            )}
                          >
                            {profileLoading ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              'Verify & Link'
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>

                {/* Security Confirmation Modal */}
                <AnimatePresence>
                  {showPhoneSecurityModal && (
                    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className={cn(
                          "w-full max-w-sm rounded-3xl p-6 shadow-2xl border",
                          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-150 text-slate-900"
                        )}
                      >
                        <h4 className="text-sm font-extrabold uppercase tracking-wider mb-2 flex items-center gap-2">
                          <Lock size={15} className="text-indigo-500" />
                          Link Mobile Number
                        </h4>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
                          After verification this mobile number will become part of your account authentication methods. Ensure you are using your permanent mobile number.
                        </p>
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => setShowPhoneSecurityModal(false)}
                            className={cn(
                              "flex-1 py-3 rounded-2xl font-bold text-xs cursor-pointer transition-all border",
                              theme === 'dark' 
                                ? "bg-transparent border-slate-800 hover:bg-slate-800 text-slate-300" 
                                : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600"
                            )}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowPhoneSecurityModal(false);
                              setLinkingMode('link');
                              setPhoneNumberToLink('');
                              setLinkingOtp('');
                              setLinkingOtpSent(false);
                              setProfileError(null);
                              setProfileSuccess(null);
                            }}
                            className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs cursor-pointer transition-all shadow-md shadow-indigo-500/15"
                          >
                            Continue
                          </button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </AnimatePresence>
        );
      })()}

      {/* Mobile Linking Coming Soon Modal */}
      <AnimatePresence>
        {showPhoneLinkingComingSoon && (
          <PhoneComingSoonModal
            isOpen={showPhoneLinkingComingSoon}
            onClose={() => setShowPhoneLinkingComingSoon(false)}
            type="link"
            theme={theme === 'dark' ? 'dark' : 'light'}
          />
        )}
      </AnimatePresence>

      {/* Transaction Form Modal */}
      <AnimatePresence>
        {showForm && (
          <div className={cn(
            "fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
            theme === 'dark' ? "bg-black/60" : "bg-indigo-900/10"
          )}>
            <motion.div
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              className={cn(
                "relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              {/* Modal Header */}
              <div className={cn(
                "flex items-center justify-between p-4 sm:p-6 border-b transition-colors duration-300",
                theme === 'dark' ? "border-slate-800" : "border-slate-100"
              )}>
                <div className="flex flex-col gap-1">
                  <h3 className={cn(
                    "text-xl sm:text-2xl font-bold transition-colors duration-300",
                    theme === 'dark' ? "text-white" : "text-slate-800"
                  )}>
                    {editingTransaction 
                      ? (showForm === 'in' ? 'Edit Cash In' : 'Edit Cash Out') 
                      : (showForm === 'in' ? 'Add Cash In' : 'Add Cash Out')}
                  </h3>
                  {editingTransaction && getTransactionSource(editingTransaction) === 'Imported' && (
                    <span className="text-[9px] sm:text-[10px] font-extrabold text-sky-600 dark:text-sky-400 mt-1 uppercase tracking-widest flex items-center gap-1 bg-sky-50 dark:bg-sky-950/30 px-2.5 py-1 rounded-lg border border-sky-100 dark:border-sky-900/30 w-max select-none">
                      ✓ Imported Entry
                    </span>
                  )}
                  {editingTransaction && getTransactionSource(editingTransaction) === 'AI' && (
                    <span className="text-[9px] sm:text-[10px] font-extrabold text-amber-600 dark:text-amber-400 mt-1 uppercase tracking-widest flex items-center gap-1 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 rounded-lg border border-amber-100 dark:border-amber-900/30 w-max select-none">
                      <Sparkles size={11} /> AI Generated Entry
                    </span>
                  )}
                </div>
                <button onClick={resetForm} className={cn(
                  "p-2 rounded-full transition-colors",
                  theme === 'dark' ? "hover:bg-slate-800" : "hover:bg-slate-100"
                )}>
                  <X size={24} className="text-slate-400" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 max-h-[80vh] overflow-y-auto no-scrollbar">
                {/* Type Tabs */}
                <div data-tour="form-type-tabs" className="flex flex-col gap-4">
                  <div className={cn(
                    "p-1 rounded-xl flex gap-1 transition-colors duration-300",
                    theme === 'dark' ? "bg-slate-800" : "bg-slate-100"
                  )}>
                    <button
                      type="button"
                      onClick={() => setShowForm('in')}
                      className={cn(
                        "flex-1 py-2 sm:py-3 rounded-lg font-bold transition-all text-xs sm:text-sm",
                        showForm === 'in' 
                          ? (theme === 'dark' ? "bg-slate-700 text-emerald-400 shadow-sm" : "bg-white text-emerald-600 shadow-sm")
                          : (theme === 'dark' ? "text-slate-400 hover:bg-slate-700/50" : "text-slate-500 hover:bg-slate-200/50")
                      )}
                    >
                      CASH IN
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowForm('out')}
                      className={cn(
                        "flex-1 py-2 sm:py-3 rounded-lg font-bold transition-all text-xs sm:text-sm",
                        showForm === 'out' 
                          ? (theme === 'dark' ? "bg-slate-700 text-rose-400 shadow-sm" : "bg-white text-rose-600 shadow-sm")
                          : (theme === 'dark' ? "text-slate-400 hover:bg-slate-700/50" : "text-slate-500 hover:bg-slate-200/50")
                      )}
                    >
                      CASH OUT
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAddTransaction} className="space-y-4 sm:space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Date & Time</label>
                      <div className="relative group">
                        <div
                          className={cn(
                            "w-full h-[52px] px-4 py-3 rounded-xl border-none text-sm font-medium transition-colors duration-300 flex items-center justify-between select-none pointer-events-none group-focus-within:ring-2 group-focus-within:ring-indigo-500",
                            theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-50 text-black"
                          )}
                        >
                          <span className="font-semibold">{formatDisplayDateTime(transactionDate)}</span>
                          <ChevronDown size={16} className="text-slate-400 group-hover:text-indigo-500 transition-colors shrink-0" />
                        </div>
                        <input
                          type="datetime-local"
                          value={transactionDate}
                          onChange={(e) => setTransactionDate(e.target.value)}
                          onClick={(e) => {
                            try {
                              const inputEl = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
                              if (typeof inputEl.showPicker === 'function') {
                                inputEl.showPicker();
                                e.preventDefault();
                              }
                            } catch {
                              // In cross-origin iframes where showPicker() is blocked, stretched ::-webkit-calendar-picker-indicator opens the native picker
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                              e.preventDefault();
                              try {
                                (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                              } catch {
                                // Ignore if unsupported or restricted in iframe
                              }
                            }
                          }}
                          aria-label="Date & Time"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:p-0 [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                        />
                      </div>
                    </div>

                    <div data-tour="form-amount" className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1 text-slate-400">
                          Amount (₹) <span className="text-rose-500 font-bold">*</span>
                        </label>
                        {formErrors.amount && (
                          <span className="text-[10px] font-bold text-rose-500">Required</span>
                        )}
                      </div>
                      <input
                        ref={amountInputRef}
                        type="number"
                        step="any"
                        min="0"
                        value={amount}
                        onChange={(e) => {
                          setAmount(e.target.value);
                          if (formErrors.amount && e.target.value && parseFloat(e.target.value) > 0) {
                            setFormErrors(prev => ({ ...prev, amount: undefined }));
                          }
                        }}
                        onKeyDown={(e) => {
                          const k = e.key.toUpperCase();
                          if (k === 'C') {
                            formKeySeq.current = { key: 'C', time: Date.now() };
                          } else if (formKeySeq.current?.key === 'C' && (Date.now() - formKeySeq.current.time) < 1500) {
                            if (k === 'O') {
                              e.preventDefault();
                              setShowForm('out');
                              formKeySeq.current = null;
                              vibrate(20);
                              return;
                            } else if (k === 'I') {
                              e.preventDefault();
                              setShowForm('in');
                              formKeySeq.current = null;
                              vibrate(20);
                              return;
                            } else {
                              formKeySeq.current = null;
                            }
                          } else {
                            formKeySeq.current = null;
                          }
                        }}
                        placeholder="0.00"
                        className={cn(
                          "w-full h-[52px] px-4 py-3 rounded-xl outline-none text-sm font-medium transition-all duration-200",
                          formErrors.amount
                            ? "border-2 border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-100"
                            : cn(
                                "border-none focus:ring-2 focus:ring-indigo-500",
                                theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-50 text-black"
                              )
                        )}
                      />
                      {formErrors.amount && (
                        <p className="text-[11px] font-semibold text-rose-500 mt-1 flex items-center gap-1">
                          <AlertCircle size={12} className="shrink-0" /> {formErrors.amount}
                        </p>
                      )}
                    </div>
                  </div>

                  <div data-tour="form-details" className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1 text-slate-400">
                        Details <span className="text-rose-500 font-bold">*</span>
                      </label>
                      {formErrors.description && (
                        <span className="text-[10px] font-bold text-rose-500">Required</span>
                      )}
                    </div>
                    <input
                      ref={descriptionInputRef}
                      type="text"
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value.replace(/[\r\n]+/g, ' '));
                        if (formErrors.description && e.target.value.trim().length > 0) {
                          setFormErrors(prev => ({ ...prev, description: undefined }));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTransaction(e);
                        }
                      }}
                      placeholder="Enter transaction details"
                      className={cn(
                        "w-full h-[52px] px-4 py-3 rounded-xl outline-none text-sm font-medium transition-all duration-200",
                        formErrors.description
                          ? "border-2 border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-100"
                          : cn(
                              "border-none focus:ring-2 focus:ring-indigo-500",
                              theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-50 text-black"
                            )
                      )}
                    />
                    {formErrors.description && (
                      <p className="text-[11px] font-semibold text-rose-500 mt-1 flex items-center gap-1">
                        <AlertCircle size={12} className="shrink-0" /> {formErrors.description}
                      </p>
                    )}
                  </div>

                  <div data-tour="form-category-mode" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Category</label>
                      <div className="space-y-2">
                        <div className="relative">
                          <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            className={cn(
                              "w-full h-[52px] px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-medium appearance-none transition-colors duration-300",
                              theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-50 text-black"
                            )}
                          >
                            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                        </div>
                        {category === 'Custom' && (
                          <input
                            type="text"
                            placeholder="Enter custom category"
                            value={customCategory}
                            onChange={(e) => setCustomCategory(e.target.value)}
                            className={cn(
                              "w-full h-[52px] px-4 py-3 rounded-xl border focus:ring-2 focus:ring-indigo-500 outline-none text-sm transition-all",
                              theme === 'dark' ? "bg-slate-800 border-indigo-900/30 text-white" : "bg-slate-50 border-indigo-100 text-black"
                            )}
                          />
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mode</label>
                      <div className="space-y-2">
                        <div className="relative">
                          <select
                            value={mode}
                            onChange={(e) => setMode(e.target.value)}
                            className={cn(
                              "w-full h-[52px] px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-medium appearance-none transition-colors duration-300",
                              theme === 'dark' ? "bg-slate-800 text-white" : "bg-slate-50 text-black"
                            )}
                          >
                            {MODES.map(m => <option key={m} value={m}>{m}</option>)}
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                        </div>
                        {mode === 'Custom' && (
                          <input
                            type="text"
                            placeholder="Enter custom mode"
                            value={customMode}
                            onChange={(e) => setCustomMode(e.target.value)}
                            className={cn(
                              "w-full h-[52px] px-4 py-3 rounded-xl border focus:ring-2 focus:ring-indigo-500 outline-none text-sm transition-all",
                              theme === 'dark' ? "bg-slate-800 border-indigo-900/30 text-white" : "bg-slate-50 border-indigo-100 text-black"
                            )}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Image Layout Selection */}
                  <div data-tour="form-image-layout" className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Image Layout in PDF</label>
                    <div className={cn(
                      "p-1 rounded-xl flex gap-1 transition-colors duration-300",
                      theme === 'dark' ? "bg-slate-800" : "bg-slate-100"
                    )}>
                      <button
                        type="button"
                        data-tour="form-merge-btn"
                        disabled={selectedImages.length < 2}
                        onClick={() => {
                          setImageLayout('merge');
                          setImageLayoutConfirmed(true);
                        }}
                        className={cn(
                          "flex-1 py-2 rounded-lg font-bold transition-all text-[10px] flex items-center justify-center gap-2",
                          selectedImages.length < 2
                            ? "opacity-40 cursor-not-allowed text-slate-400 dark:text-slate-500 bg-slate-100/30 dark:bg-slate-800/20"
                            : imageLayout === 'merge' 
                              ? (theme === 'dark' ? "bg-slate-700 text-indigo-400 shadow-sm" : "bg-white text-indigo-600 shadow-sm")
                              : (theme === 'dark' ? "text-slate-400 hover:bg-slate-700/50" : "text-slate-500 hover:bg-slate-200/50")
                        )}
                        title={selectedImages.length < 2 ? "Upload at least 2 images to enable MERGE layout" : ""}
                      >
                        <LayoutGrid size={14} />
                        MERGE (Side by Side)
                      </button>
                      <button
                        type="button"
                        data-tour="form-split-btn"
                        onClick={() => setImageLayout('split')}
                        className={cn(
                          "flex-1 py-2 rounded-lg font-bold transition-all text-[10px] flex items-center justify-center gap-2",
                          imageLayout === 'split' 
                            ? (theme === 'dark' ? "bg-slate-700 text-indigo-400 shadow-sm" : "bg-white text-indigo-600 shadow-sm")
                            : (theme === 'dark' ? "text-slate-400 hover:bg-slate-700/50" : "text-slate-500 hover:bg-slate-200/50")
                        )}
                      >
                        <List size={14} />
                        SPLIT (Page by Page)
                      </button>
                    </div>
                  </div>

                  <div data-tour="form-bill-upload" className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Bills / Attachments (Max 6)</label>
                    <div className="space-y-3">
                      {selectedImages.length > 0 && (
                        <div className="space-y-4">
                          {/* Merge Preview if selected */}
                          {imageLayout === 'merge' && selectedImages.length > 1 && (
                            <div className={cn(
                              "p-3 rounded-2xl border border-dashed transition-colors duration-300",
                              theme === 'dark' ? "bg-indigo-950/20 border-indigo-900/50" : "bg-indigo-50/50 border-indigo-200"
                            )}>
                              <p className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 mb-2 flex items-center gap-1">
                                <Sparkles size={10} />
                                PDF MERGE PREVIEW
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                {selectedImages.map((img, i) => (
                                  <div key={i} className="relative aspect-[3/4] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                    <OptimizedImage src={img} alt="preview" className="w-full h-full object-cover" type="preview" />
                                    <div className="absolute bottom-1 right-1 bg-black/50 text-[6px] text-white px-1 rounded">P.{Math.floor(i/2) + 1}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2">
                            {selectedImages.map((img, i) => (
                              <div key={i} className="relative group w-20 h-20 sm:w-24 sm:h-24">
                                <OptimizedImage 
                                  src={img} 
                                  alt="preview" 
                                  type="preview"
                                  className="w-full h-full object-cover rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer" 
                                  onClick={() => {
                                    setPreviewImages(selectedImages);
                                    setPreviewIndex(i);
                                    setPreviewRotation(0);
                                    setPreviewZoom(1);
                                  }}
                                />
                                
                                {/* Reorder Controls - Always Visible on Hover, but semi-visible always */}
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between px-1 pointer-events-none">
                                  <button 
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveImage(i, 'up'); }}
                                    disabled={i === 0}
                                    className={cn(
                                      "p-1 bg-black/40 hover:bg-black/70 text-white rounded-full transition-all pointer-events-auto",
                                      i === 0 ? "opacity-0" : "opacity-60 group-hover:opacity-100"
                                    )}
                                  >
                                    <ChevronLeft size={14} />
                                  </button>
                                  <button 
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveImage(i, 'down'); }}
                                    disabled={i === selectedImages.length - 1}
                                    className={cn(
                                      "p-1 bg-black/40 hover:bg-black/70 text-white rounded-full transition-all pointer-events-auto",
                                      i === selectedImages.length - 1 ? "opacity-0" : "opacity-60 group-hover:opacity-100"
                                    )}
                                  >
                                    <ChevronRight size={14} />
                                  </button>
                                </div>

                                <button 
                                  type="button"
                                  onClick={() => removeImage(i)}
                                  className={cn(
                                    "absolute -top-2 -right-2 p-1.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-full transition-all z-20 shadow-md border-2 border-white dark:border-zinc-900 flex items-center justify-center cursor-pointer"
                                  )}
                                  title="Remove image"
                                >
                                  <X size={12} className="stroke-[3]" />
                                </button>
                                
                                <div className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-black/50 text-[8px] text-white px-1.5 rounded-full">
                                  {i + 1}
                                </div>
                              </div>
                            ))}
                            {selectedImages.length < 6 && (
                              <button 
                                type="button"
                                onClick={() => triggerUploadSelector('transaction')}
                                className={cn(
                                  "w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center border-2 border-dashed rounded-xl text-slate-400 hover:border-indigo-500 hover:text-indigo-500 transition-all",
                                  theme === 'dark' ? "border-slate-800" : "border-slate-200"
                                )}
                              >
                                <Plus size={24} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                      
                      {selectedImages.length === 0 && (
                        <div 
                          onClick={() => triggerUploadSelector('transaction')}
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingBill(true); }}
                          onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingBill(true); }}
                          onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingBill(false); }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsDraggingBill(false);
                            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                              handleBillFiles(e.dataTransfer.files);
                            }
                          }}
                          className={cn(
                            "border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center gap-2 hover:border-indigo-400 transition-all cursor-pointer group",
                            isDraggingBill
                              ? "border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/40 scale-[1.01]"
                              : (theme === 'dark' ? "border-slate-800 hover:border-indigo-500" : "border-slate-200")
                          )}
                        >
                          <div className={cn(
                            "p-2.5 rounded-full text-slate-400 group-hover:text-indigo-500 transition-colors flex items-center justify-center",
                            theme === 'dark' ? "bg-slate-800" : "bg-slate-50"
                          )}>
                            <Upload size={22} />
                          </div>
                          <div className="text-center space-y-0.5">
                            <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 group-hover:text-indigo-500 transition-colors">
                              Click or Drag & Drop bills, images or PDF
                            </p>
                            <p className="text-[10px] text-slate-400">
                              PDF import supported (even up to 500 MB) • Choose which pages to add
                            </p>
                          </div>
                        </div>
                      )}

                      {selectedImages.length > 0 && selectedImages.length < 6 && (
                        <div
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingBill(true); }}
                          onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingBill(true); }}
                          onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingBill(false); }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsDraggingBill(false);
                            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                              handleBillFiles(e.dataTransfer.files);
                            }
                          }}
                          onClick={() => triggerUploadSelector('transaction')}
                          className={cn(
                            "mt-2 text-center py-2 px-3 rounded-xl border border-dashed text-[10px] font-medium transition-colors cursor-pointer",
                            isDraggingBill 
                              ? "border-indigo-500 bg-indigo-50/20 text-indigo-600 font-bold" 
                              : "border-slate-200 dark:border-zinc-800 text-slate-400 hover:border-indigo-400 hover:text-indigo-500"
                          )}
                        >
                          Drop more images or a PDF here (or click to browse)
                        </div>
                      )}

                      <input 
                        type="file"
                        multiple
                        accept="image/*,application/pdf,.pdf"
                        ref={multiFileInputRef}
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="flex-1 py-3 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      data-tour="form-save-btn"
                      type="submit"
                      onClick={() => { vibrate(30); }}
                      className={cn(
                        "flex-1 py-3 rounded-xl font-bold text-white transition-all active:scale-95 text-xs sm:text-sm",
                        showForm === 'in' 
                          ? (theme === 'dark' ? "bg-emerald-600 hover:bg-emerald-700 shadow-none" : "bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-100")
                          : (theme === 'dark' ? "bg-rose-600 hover:bg-rose-700 shadow-none" : "bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-100")
                      )}
                    >
                      {editingTransaction ? 'Save Changes' : 'Save'}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Duplicate Entry Warning Modal */}
      <AnimatePresence>
        {duplicateWarning && duplicateWarning.isOpen && duplicateWarning.existingTransaction && duplicateWarning.newTransactionData && (
          <div 
            onClick={() => setDuplicateWarning(null)}
            className={cn(
              "fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-md transition-colors duration-300",
              theme === 'dark' ? "bg-black/75" : "bg-slate-900/40"
            )}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 14 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 transition-colors duration-300 border relative overflow-hidden",
                theme === 'dark' 
                  ? "bg-zinc-950 border-zinc-800 text-white" 
                  : "bg-white border-slate-200 text-slate-800"
              )}
            >
              {/* Header Badge & Title */}
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/30">
                  <AlertTriangle size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      Possible Duplicate
                    </span>
                    <button 
                      onClick={() => setDuplicateWarning(null)}
                      className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <h3 className="text-base font-black tracking-tight mt-1 text-slate-900 dark:text-white">
                    Duplicate Entry Detected
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    An entry with the same Date, Amount, and Details already exists in this cashbook.
                  </p>
                </div>
              </div>

              {/* Comparison Cards */}
              <div className="space-y-2.5">
                {/* Existing Entry */}
                <div className={cn(
                  "p-3.5 rounded-2xl border text-xs space-y-1.5 transition-colors",
                  theme === 'dark' 
                    ? "bg-zinc-900/60 border-zinc-800" 
                    : "bg-slate-50 border-slate-200/80"
                )}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Existing Record in Cashbook
                    </span>
                    <span className={cn(
                      "font-black text-xs px-2 py-0.5 rounded-md",
                      duplicateWarning.existingTransaction.type === 'in' 
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" 
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    )}>
                      {duplicateWarning.existingTransaction.type === 'in' ? '+₹' : '-₹'}
                      {Number(duplicateWarning.existingTransaction.amount).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">
                    {duplicateWarning.existingTransaction.description}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                    <span>{formatDateTime12h(duplicateWarning.existingTransaction.date)}</span>
                    <span className="font-medium">{duplicateWarning.existingTransaction.category} • {duplicateWarning.existingTransaction.mode}</span>
                  </div>
                </div>

                {/* New Entry */}
                <div className={cn(
                  "p-3.5 rounded-2xl border text-xs space-y-1.5 transition-colors",
                  theme === 'dark' 
                    ? "bg-indigo-950/20 border-indigo-900/40" 
                    : "bg-indigo-50/40 border-indigo-200/60"
                )}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-500">
                      New Entry You Are Adding
                    </span>
                    <span className={cn(
                      "font-black text-xs px-2 py-0.5 rounded-md",
                      duplicateWarning.newTransactionData.type === 'in' 
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" 
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    )}>
                      {duplicateWarning.newTransactionData.type === 'in' ? '+₹' : '-₹'}
                      {Number(duplicateWarning.newTransactionData.amount).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">
                    {duplicateWarning.newTransactionData.description}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                    <span>{formatDateTime12h(duplicateWarning.newTransactionData.date)}</span>
                    <span className="font-medium">{duplicateWarning.newTransactionData.category} • {duplicateWarning.newTransactionData.mode}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    vibrate(20);
                    setDuplicateWarning(null);
                  }}
                  className={cn(
                    "flex-1 py-3 px-4 rounded-xl border font-bold text-xs sm:text-sm transition-all cursor-pointer text-center",
                    theme === 'dark'
                      ? "border-zinc-800 text-slate-300 hover:bg-zinc-900"
                      : "border-slate-200 text-slate-600 hover:bg-slate-100"
                  )}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    vibrate(40);
                    setDuplicateWarning(null);
                    handleAddTransaction(undefined, true);
                  }}
                  className="flex-1 py-3 px-4 rounded-xl font-black text-xs sm:text-sm text-white bg-indigo-600 hover:bg-indigo-700 transition-all active:scale-95 cursor-pointer text-center shadow-lg shadow-indigo-500/20"
                >
                  Add Anyway
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Premium Transaction Processing Modal */}
      <TransactionProcessingModal
        isOpen={txProgressModal.isOpen}
        mode={txProgressModal.mode}
        progress={txProgressModal.progress}
        currentStepMessage={txProgressModal.currentStepMessage}
        steps={txProgressModal.steps}
        status={txProgressModal.status}
        errorMessage={txProgressModal.errorMessage}
        onRetry={() => {
          if (txProgressModal.retryAction) {
            txProgressModal.retryAction();
          }
        }}
        onCancel={() => {
          setTxProgressModal(prev => ({ ...prev, isOpen: false }));
        }}
      />

      {/* Processing Overlay */}
      <AnimatePresence mode="wait">
        {isUploading && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-xl text-white"
          >
            <div className="text-center space-y-6 px-6">
              <div className="relative flex items-center justify-center">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                  className="w-16 h-16 border-4 border-white/20 border-t-white rounded-full"
                />
              </div>
              <div className="space-y-2">
                <AnimatePresence mode="wait">
                  <motion.h3 
                    key={uploadingMessage}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="text-2xl font-bold tracking-tight"
                  >
                    {uploadingMessage}
                  </motion.h3>
                </AnimatePresence>
                <p className="text-indigo-100/80 text-sm max-w-[280px] mx-auto">
                  AI is reading your receipt and extracting details
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Image Gallery Preview Modal */}
      <AnimatePresence>
        {previewImages && (
          <div className="fixed inset-0 z-[200] bg-slate-950/95 backdrop-blur-xl flex flex-col">
            {/* Gallery Header */}
            <div className="flex items-center justify-between p-4 text-white">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setPreviewImages(null)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                >
                  <X size={24} />
                </button>
                <div>
                  <p className="font-bold">Attachment Preview</p>
                  <p className="text-xs text-slate-400">{previewIndex + 1} of {previewImages.length}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setPreviewZoom(prev => Math.max(0.5, prev - 0.25))}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut size={20} />
                </button>
                <button 
                  onClick={() => setPreviewZoom(prev => Math.min(3, prev + 0.25))}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  title="Zoom In"
                >
                  <ZoomIn size={20} />
                </button>
                <button 
                  onClick={() => setPreviewRotation(prev => (prev + 90) % 360)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  title="Rotate"
                >
                  <RotateCw size={20} />
                </button>
                <a 
                  href={previewImages[previewIndex]} 
                  download={`attachment-${previewIndex + 1}.png`}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  title="Download"
                >
                  <Download size={20} />
                </a>
              </div>
            </div>

            {/* Main Preview Area — instant zero-wait switching */}
            <div className="flex-1 relative w-full h-full flex items-center justify-center overflow-hidden p-2">
              <div
                key={previewIndex}
                style={{
                  transform: `scale(${previewZoom}) rotate(${previewRotation}deg)`
                }}
                className="relative w-full h-full max-w-full max-h-full p-2 sm:p-4 flex items-center justify-center m-auto transition-transform duration-150 ease-out"
              >
                <OptimizedImage 
                  src={previewImages[previewIndex]} 
                  alt="preview" 
                  type="fullscreen"
                  className="max-w-full max-h-[80vh] object-contain shadow-2xl rounded-lg"
                  referrerPolicy="no-referrer"
                />
              </div>

              {/* Navigation Arrows */}
              {previewImages.length > 1 && (
                <>
                  <button 
                    onClick={() => {
                      setPreviewIndex(prev => (prev - 1 + previewImages.length) % previewImages.length);
                      setPreviewRotation(0);
                      setPreviewZoom(1);
                    }}
                    className="absolute left-4 p-4 bg-white/5 hover:bg-white/10 rounded-full text-white backdrop-blur-md transition-all"
                  >
                    <ChevronLeft size={32} />
                  </button>
                  <button 
                    onClick={() => {
                      setPreviewIndex(prev => (prev + 1) % previewImages.length);
                      setPreviewRotation(0);
                      setPreviewZoom(1);
                    }}
                    className="absolute right-4 p-4 bg-white/5 hover:bg-white/10 rounded-full text-white backdrop-blur-md transition-all"
                  >
                    <ChevronRight size={32} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnails Strip */}
            {previewImages.length > 1 && (
              <div className="p-6 flex justify-center gap-2 overflow-x-auto no-scrollbar">
                {previewImages.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setPreviewIndex(i);
                      setPreviewRotation(0);
                      setPreviewZoom(1);
                    }}
                    className={cn(
                      "w-16 h-16 rounded-lg overflow-hidden border-2 transition-all shrink-0",
                      previewIndex === i 
                        ? (theme === 'dark' ? "border-indigo-500 scale-110 shadow-none" : "border-indigo-500 scale-110 shadow-lg shadow-indigo-500/20") 
                        : "border-transparent opacity-50 hover:opacity-100"
                    )}
                  >
                    <OptimizedImage src={img} alt="thumb" className="w-full h-full object-cover" type="preview" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </AnimatePresence>
      {/* Report Generation Overlay */}
      <AnimatePresence>
        {reportLoading && (
          <div className={cn(
            "fixed inset-0 z-[300] flex items-center justify-center backdrop-blur-xl transition-colors duration-300",
            theme === 'dark' ? "bg-slate-950/80" : "bg-slate-900/60"
          )}>
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className={cn(
                "rounded-3xl shadow-2xl p-6 sm:p-8 max-w-sm w-full mx-4 border flex flex-col items-center text-center",
                theme === 'dark' ? "bg-zinc-950 border-zinc-900 shadow-black/80" : "bg-white border-slate-100 shadow-slate-200/50"
              )}
            >
              {/* Animated 3D-style Spreadsheet Graphic (for Excel) */}
              {reportLoading.type === 'excel' && (
                <div className="w-48 h-36 relative flex items-center justify-center mb-2 overflow-hidden">
                  <motion.div 
                    initial={{ rotateX: 12, rotateY: -12, scale: 0.85 }}
                    animate={{ rotateX: [12, 8, 12], rotateY: [-12, -16, -12], scale: [0.85, 0.88, 0.85] }}
                    transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                    style={{ transformStyle: "preserve-3d" }}
                    className="w-36 h-26 bg-emerald-950/20 border-2 border-emerald-500/30 rounded-2xl relative p-3 shadow-2xl shadow-emerald-500/5 flex flex-col justify-between overflow-hidden"
                  >
                    {/* Shiny/glow effect scanning across sheet */}
                    <motion.div 
                      initial={{ left: "-150%" }}
                      animate={{ left: "150%" }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-emerald-400/20 to-transparent -skew-x-12 z-10"
                    />

                    {/* Spreadsheet headers */}
                    <div className="grid grid-cols-4 gap-1.5 border-b border-emerald-500/20 pb-2">
                      <div className="h-1.5 rounded bg-emerald-500/40 col-span-1" />
                      <div className="h-1.5 rounded bg-emerald-500/20 col-span-2" />
                      <div className="h-1.5 rounded bg-emerald-500/30 col-span-1" />
                    </div>

                    {/* Spreadsheet Rows flying/entering */}
                    <div className="flex-1 flex flex-col justify-center gap-2 pt-2">
                      {[
                        { delay: 0, width: "w-24", color: "bg-emerald-500/40" },
                        { delay: 0.2, width: "w-16", color: "bg-emerald-500/25" },
                        { delay: 0.4, width: "w-20", color: "bg-emerald-400/30" }
                      ].map((row, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ x: -45, opacity: 0 }}
                          animate={{ x: 0, opacity: 1 }}
                          transition={{
                            delay: row.delay,
                            duration: 0.8,
                            repeat: Infinity,
                            repeatDelay: 1,
                            ease: "easeOut"
                          }}
                          className={`h-2 rounded-full ${row.color} ${row.width}`}
                        />
                      ))}
                    </div>

                    {/* 3D floating Excel tag */}
                    <motion.div
                      animate={{ y: [-1, 2, -1], rotate: [0, 4, 0] }}
                      transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute -right-1 -bottom-1 w-9 h-9 bg-emerald-600 text-white rounded-xl shadow-lg flex items-center justify-center border border-emerald-400/20 z-20"
                    >
                      <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
                        <path d="M10 3v18M4 10h17" />
                      </svg>
                    </motion.div>
                  </motion.div>
                </div>
              )}

              {/* Animated 3D-style Document Stack Graphic (for PDF) */}
              {reportLoading.type === 'pdf' && (
                <div className="w-48 h-36 relative flex items-center justify-center mb-2 overflow-hidden">
                  <div style={{ perspective: "800px" }} className="relative w-36 h-26">
                    {/* Page 3 (Deepest) */}
                    <motion.div 
                      animate={{ rotate: [-6, -4, -6], y: [1, 0, 1] }}
                      transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 bg-indigo-950/5 border border-indigo-500/10 rounded-2xl transform translate-x-2 -translate-y-2 select-none pointer-events-none"
                    />
                    {/* Page 2 (Middle) */}
                    <motion.div 
                      animate={{ rotate: [-3, -1, -3], y: [-1, 0, -1] }}
                      transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 bg-indigo-950/10 border border-indigo-500/20 rounded-2xl transform translate-x-1 -translate-y-1 select-none pointer-events-none"
                    />
                    {/* Page 1 (Top Active Page) */}
                    <motion.div 
                      initial={{ rotate: 0, scale: 0.95 }}
                      animate={{ rotate: [0, 1, 0], scale: [0.95, 0.97, 0.95] }}
                      transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 bg-indigo-950/15 border border-indigo-500/30 rounded-2xl p-2.5 flex flex-col gap-1.5 overflow-hidden shadow-2xl"
                    >
                      {/* Scan gradient sweep */}
                      <motion.div 
                        initial={{ top: "-150%" }}
                        animate={{ top: "150%" }}
                        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                        className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-indigo-400/15 to-transparent -skew-y-3 z-10"
                      />

                      {/* Header layout */}
                      <div className="flex gap-1.5 items-center">
                        <div className="w-2.5 h-2.5 rounded bg-indigo-500/40 flex-shrink-0" />
                        <div className="w-16 h-1.5 rounded bg-indigo-500/20" />
                      </div>

                      {/* Moving entries landing inside */}
                      <div className="flex flex-col gap-1.5 mt-1">
                        {[
                          { delay: 0, iconColor: "bg-emerald-500/30", textWidth: "w-20" },
                          { delay: 0.25, iconColor: "bg-rose-500/30", textWidth: "w-24" },
                          { delay: 0.5, iconColor: "bg-indigo-500/30", textWidth: "w-14" }
                        ].map((item, idx) => (
                          <motion.div 
                            key={idx}
                            initial={{ y: -20, opacity: 0, scale: 0.85 }}
                            animate={{ y: 0, opacity: 1, scale: 1 }}
                            transition={{
                              delay: item.delay,
                              duration: 0.5,
                              repeat: Infinity,
                              repeatDelay: 1,
                              type: "spring",
                              stiffness: 90
                            }}
                            className="flex gap-1.5 items-center"
                          >
                            <div className={`w-2 h-2 rounded-full ${item.iconColor}`} />
                            <div className={`h-1 rounded ${item.textWidth} bg-indigo-300/15`} />
                          </motion.div>
                        ))}
                      </div>

                      {/* Photo attachments simulation in document bottom */}
                      <div className="absolute right-2.5 bottom-2.5 flex gap-1 items-end">
                        <div className="w-4 h-4 rounded border border-dashed border-indigo-500/30 bg-indigo-500/5 flex items-center justify-center">
                          <svg className="w-2.5 h-2.5 text-indigo-400/40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="3" width="18" height="18" rx="2" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <path d="M21 15l-5-5L5 21" />
                          </svg>
                        </div>
                        <div className="w-8 h-1 rounded bg-indigo-500/20" />
                      </div>
                    </motion.div>

                    {/* Floating PDF badge */}
                    <motion.div
                      animate={{ y: [-1, 2, -1], rotate: [0, -4, 0] }}
                      transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute -right-2 -bottom-2 w-9 h-9 bg-indigo-600 text-white rounded-xl shadow-lg flex items-center justify-center border border-indigo-400/20 z-20"
                    >
                      <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                      </svg>
                    </motion.div>
                  </div>
                </div>
              )}

              {/* Progress Dial Widget */}
              <div className="relative inline-block mt-4">
                <svg className="w-24 h-24 transform -rotate-90">
                  <circle
                    cx="48"
                    cy="48"
                    r="40"
                    stroke="currentColor"
                    strokeWidth="6"
                    fill="transparent"
                    className={theme === 'dark' ? "text-zinc-800" : "text-slate-150"}
                  />
                  <motion.circle
                    cx="48"
                    cy="48"
                    r="40"
                    stroke="currentColor"
                    strokeWidth="6"
                    fill="transparent"
                    strokeDasharray={251.2}
                    initial={{ strokeDashoffset: 251.2 }}
                    animate={{ strokeDashoffset: 251.2 - (251.2 * reportLoading.progress) / 100 }}
                    className={reportLoading.type === 'excel' ? "text-emerald-500" : "text-indigo-500"}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className={cn(
                    "text-xl font-black transition-colors duration-300",
                    theme === 'dark' ? "text-white" : "text-slate-900"
                  )}>{reportLoading.progress}%</span>
                </div>
              </div>

              {/* Dynamic Status Display details */}
              <div className="space-y-1.5 mt-4">
                <h3 className={cn(
                  "text-lg font-black transition-colors duration-300 tracking-tight",
                  theme === 'dark' ? "text-white" : "text-slate-900"
                )}>
                  {reportLoading.type === 'excel' ? (
                    reportLoading.progress <= 30 ? "Preparing entries..." : 
                    reportLoading.progress <= 75 ? "Generating Excel sheet..." : 
                    "Exporting file..."
                  ) : (
                    reportLoading.progress <= 30 ? "Preparing report pages..." : 
                    reportLoading.progress <= 60 ? "Rendering PDF..." : 
                    reportLoading.progress <= 90 ? "Adding entries into document..." : 
                    "Almost ready..."
                  )}
                </h3>
                <p className={cn(
                  "text-xs font-semibold px-4 transition-colors duration-300 max-w-xs leading-relaxed",
                  theme === 'dark' ? "text-zinc-400" : "text-slate-500"
                )}>
                  Please keep this page open. We are constructing your beautiful report dynamically.
                </p>
                {reportLoading.message && (
                  <p className="text-xs font-mono font-black text-rose-500 dark:text-rose-400 mt-2 px-4 select-none">
                    {reportLoading.message}
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Help & Support Dialog */}
      <AnimatePresence>
        {isHelpOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className={cn(
                "rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border transition-colors duration-300",
                theme === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"
              )}
            >
              <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-indigo-600 text-white">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white/20 rounded-xl">
                    <HelpCircle size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black tracking-tight">Help & Support</h3>
                    <p className="text-xs text-indigo-100 font-medium uppercase tracking-widest">AI Assistant</p>
                  </div>
                </div>
                <button 
                  onClick={() => { setIsHelpOpen(false); setHelpQuery(''); setHelpResponse(''); }}
                  className="p-2 hover:bg-white/20 rounded-full transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
                <div className="space-y-4">
                  <label className={cn(
                    "text-sm font-black uppercase tracking-widest transition-colors duration-300",
                    theme === 'dark' ? "text-slate-500" : "text-black"
                  )}>Ask anything about the app</label>
                  <div className="relative">
                    <textarea
                      value={helpQuery}
                      onChange={(e) => setHelpQuery(e.target.value)}
                      placeholder="How do I add a transaction? How to export reports?"
                      className={cn(
                        "w-full border-2 rounded-2xl p-4 outline-none focus:border-indigo-500 transition-all resize-none h-32",
                        theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-white" : "bg-slate-50 border-slate-100 text-black"
                      )}
                    />
                    <button
                      onClick={() => { vibrate(); setAiConstructionModal('ask'); }}
                      className="absolute bottom-3 right-3 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-xl font-bold transition-all flex items-center gap-2 shadow-lg shadow-indigo-200 dark:shadow-none"
                    >
                      <MessageSquare size={18} />
                      Ask AI
                    </button>
                  </div>
                </div>

                {helpResponse && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-indigo-50 dark:bg-indigo-900/20 rounded-2xl p-5 border border-indigo-100 dark:border-indigo-800/50"
                  >
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse" />
                      <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">AI Response</span>
                    </div>
                    <div className={cn(
                      "text-sm leading-relaxed prose prose-slate dark:prose-invert max-w-none transition-colors duration-300",
                      theme === 'dark' ? "text-slate-300" : "text-black"
                    )}>
                      <Suspense fallback={<p className="text-xs text-slate-400">Loading response...</p>}>
                        <ReactMarkdown>{helpResponse}</ReactMarkdown>
                      </Suspense>
                    </div>
                  </motion.div>
                )}

                <div className={cn(
                  "p-4 rounded-2xl border transition-colors duration-300 flex items-center justify-between gap-3 text-left-side",
                  theme === 'dark' ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-100"
                )}>
                  <div>
                    <h4 className={cn("text-xs font-black uppercase tracking-wider", theme === 'dark' ? "text-slate-200" : "text-slate-800")}>
                      AI Engine Configuration
                    </h4>
                    <p className="text-[10px] text-emerald-500 dark:text-emerald-400 mt-0.5 font-bold">
                      ● Active & Integrated
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
                  <p className="text-slate-400 text-xs font-medium mb-2">Need more help?</p>
                  <a 
                    href="mailto:triptraccker@gmail.com"
                    className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-black hover:underline transition-all"
                  >
                    mail to triptraccker@gmail.com
                    <ArrowRight size={14} />
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isSubmitting && (
          <div className={cn(
            "fixed inset-0 z-[200] flex items-center justify-center p-4 backdrop-blur-md transition-colors duration-300",
            theme === 'dark' ? "bg-black/80" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "rounded-3xl p-8 shadow-2xl text-center space-y-6 max-w-xs w-full border transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950 border-zinc-900" : "bg-white border-slate-100"
              )}
            >
              <div className="relative w-20 h-20 mx-auto">
                <div className={cn(
                  "absolute inset-0 border-4 rounded-full transition-colors duration-300",
                  theme === 'dark' ? "border-indigo-900/30" : "border-indigo-100"
                )} />
                <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                  className="absolute inset-0 border-4 border-indigo-600 border-t-transparent rounded-full"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Sparkles className="text-indigo-600 animate-pulse" size={32} />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className={cn(
                  "text-xl font-black transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>{submittingMessage}</h3>
                <p className={cn(
                  "text-sm font-medium transition-colors duration-300",
                  theme === 'dark' ? "text-slate-400" : "text-slate-600"
                )}>Please wait a moment...</p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      {/* Bulk Transaction Delete Confirmation Modal */}
      <AnimatePresence>
        {showBulkTransactionDeleteConfirm && (
          <div className={cn(
            "fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300 overflow-y-auto",
            theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center space-y-4 transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={32} />
              </div>
              <div className="space-y-2">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>Delete Selected Entries?</h3>
                <p className={cn(
                  "text-sm transition-colors duration-300",
                  theme === 'dark' ? "text-slate-400" : "text-black"
                )}>
                  Are you sure you want to delete <span className="font-bold text-rose-600">{selectedTransactions.size}</span> entries? This action cannot be undone.
                </p>
                <div className="pt-2 text-left flex justify-center">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs select-none">
                    <input 
                      type="checkbox" 
                      checked={deleteConfirmed} 
                      onChange={(e) => setDeleteConfirmed(e.target.checked)}
                      className="rounded text-rose-600 focus:ring-rose-500 border-slate-300 dark:border-slate-800 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-slate-500 dark:text-slate-400 font-bold">I confirm this deletion</span>
                  </label>
                </div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => { setShowBulkTransactionDeleteConfirm(false); }}
                  className={cn(
                    "flex-1 py-3 border rounded-xl font-bold transition-all cursor-pointer",
                    theme === 'dark' ? "border-slate-800 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleBulkDelete}
                  disabled={!deleteConfirmed}
                  className={cn(
                    "flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-lg shadow-rose-100 dark:shadow-none transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  )}
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Delete Confirmation Modal */}
      <AnimatePresence>
        {showBulkDeleteConfirm && (
          <div className={cn(
            "fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300 overflow-y-auto",
            theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center space-y-4 transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={32} />
              </div>
              <div className="space-y-2">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>Delete Selected Books?</h3>
                <p className={cn(
                  "text-sm transition-colors duration-300",
                  theme === 'dark' ? "text-slate-400" : "text-black"
                )}>
                  Are you sure you want to delete <span className="font-bold text-rose-600">{selectedBooks.size}</span> cashbooks? This action cannot be undone.
                </p>
                <div className="pt-2 text-left flex justify-center">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs select-none">
                    <input 
                      type="checkbox" 
                      checked={deleteConfirmed} 
                      onChange={(e) => setDeleteConfirmed(e.target.checked)}
                      className="rounded text-rose-600 focus:ring-rose-500 border-slate-300 dark:border-slate-800 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-slate-500 dark:text-slate-400 font-bold">I confirm this deletion</span>
                  </label>
                </div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => { setShowBulkDeleteConfirm(false); }}
                  className={cn(
                    "flex-1 py-3 border rounded-xl font-bold transition-all cursor-pointer",
                    theme === 'dark' ? "border-slate-800 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleBulkDeleteBooks}
                  disabled={!deleteConfirmed}
                  className={cn(
                    "flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-lg shadow-rose-100 dark:shadow-none transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  )}
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Exit App Confirmation Modal */}
      <AnimatePresence>
        {showExitConfirm && (
          <div className={cn(
            "fixed inset-0 z-[200] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
            theme === 'dark' ? "bg-black/60" : "bg-indigo-900/10"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center space-y-4 transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950" : "bg-white"
              )}
            >
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center mx-auto",
                theme === 'dark' ? "bg-indigo-900/20 text-indigo-400" : "bg-indigo-50 text-indigo-600"
              )}>
                <LogOut size={32} />
              </div>
              <div className="space-y-2">
                <h3 className={cn(
                  "text-xl font-bold transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>Exit App?</h3>
                <p className={cn(
                  "text-sm transition-colors duration-300",
                  theme === 'dark' ? "text-slate-400" : "text-black"
                )}>
                  Do you want to exit the application?
                </p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowExitConfirm(false)}
                  className={cn(
                    "flex-1 py-3 border rounded-xl font-bold transition-all",
                    theme === 'dark' ? "border-slate-800 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Cancel
                </button>
                <button 
                  onClick={() => {
                    // In a real app, this might close the window or navigate away
                    // Here we'll just sign out or similar, or just close the modal
                    // The user specifically asked for "Exit" button
                    window.close(); 
                    // Fallback if window.close() is blocked
                    setShowExitConfirm(false);
                  }}
                  className={cn(
                    "flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all",
                    theme === 'dark' ? "shadow-none" : "shadow-lg shadow-indigo-100"
                  )}
                >
                  Exit
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Entries Modal */}
      <AnimatePresence>
        {showShareModal && (
          <div className={cn(
            "fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
            theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={cn(
                "w-full max-w-md rounded-3xl p-6 shadow-2xl relative space-y-6 transition-colors duration-300",
                theme === 'dark' ? "bg-zinc-950 border border-zinc-900" : "bg-white"
              )}
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-900 pb-3">
                <h3 className={cn(
                  "text-xl font-black transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-slate-800"
                )}>
                  {generatedCode ? "Share Code Available" : "Share Selected Entries"}
                </h3>
                <button
                  onClick={() => { setShowShareModal(false); setGeneratedCode(''); setShareExpiryTime(null); setCountdownText(''); }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition-all cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {shareError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2 font-bold antialiased">
                  <AlertCircle size={16} />
                  <span>{shareError}</span>
                </div>
              )}

              {!generatedCode ? (
                <>
                  <p className={cn(
                    "text-sm transition-colors duration-300 leading-relaxed",
                    theme === 'dark' ? "text-slate-400" : "text-slate-600"
                  )}>
                    You are generating a secure share code to import these entries into another TrackBook cashbook.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
                    <div className={cn(
                      "p-4 rounded-2xl text-center transition-colors duration-300 border flex flex-col justify-center items-center",
                      theme === 'dark' ? "bg-zinc-900/40 border-zinc-900" : "bg-slate-50 border-slate-100"
                    )}>
                      <div className="text-[10px] uppercase font-black tracking-wider text-slate-400">Entries</div>
                      <div className={cn("text-lg font-black mt-1", theme === 'dark' ? "text-indigo-400" : "text-indigo-600")}>
                        {selectedList.length}
                      </div>
                    </div>
                    <div className={cn(
                      "p-4 rounded-2xl text-center transition-colors duration-300 border flex flex-col justify-center items-center",
                      theme === 'dark' ? "bg-zinc-900/40 border-zinc-900" : "bg-emerald-50/40 border-emerald-100/50"
                    )}>
                      <div className="text-[10px] uppercase font-black tracking-wider text-emerald-500">Cash In</div>
                      <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-1">
                        {formatCurrency(selectedTotals.in)}
                      </div>
                    </div>
                    <div className={cn(
                      "p-4 rounded-2xl text-center transition-colors duration-300 border flex flex-col justify-center items-center",
                      theme === 'dark' ? "bg-zinc-900/40 border-zinc-900" : "bg-rose-50/40 border-rose-100/50"
                    )}>
                      <div className="text-[10px] uppercase font-black tracking-wider text-rose-500">Cash Out</div>
                      <div className="text-lg font-black text-rose-600 dark:text-rose-450 mt-1 break-all">
                        {formatCurrency(selectedTotals.out)}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => setShowShareModal(false)}
                      className={cn(
                        "flex-1 py-3 border rounded-xl font-bold transition-all cursor-pointer text-xs sm:text-sm text-center",
                        theme === 'dark' ? "border-slate-800 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => setShowSharePreferenceModal(true)}
                      disabled={isGenerating}
                      className={cn(
                        "flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm",
                        isGenerating && "opacity-55 cursor-not-allowed"
                      )}
                    >
                      {isGenerating ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Generating...
                        </>
                      ) : (
                        "Generate Share Code"
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-6 text-center">
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">Share Code</div>
                      <div className={cn(
                        "text-3xl sm:text-4xl font-extrabold tracking-widest font-mono p-4 rounded-2xl transition-all select-all flex items-center justify-center gap-3 border border-indigo-100 relative",
                        theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-indigo-400" : "bg-indigo-50/50 border-indigo-100 text-indigo-600"
                      )}>
                        {generatedCode}
                      </div>
                    </div>
                    {countdownText && (
                      <div className={cn(
                        "text-xs font-black px-3.5 py-1.5 rounded-full inline-block animate-pulse font-mono tracking-wider transition-colors duration-300 border",
                        countdownText.includes('expired')
                          ? "bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400 border-rose-200/50"
                          : "bg-amber-100/80 dark:bg-amber-950/45 text-[#1f2937] dark:text-amber-300 border-amber-300 dark:border-amber-900/60"
                      )}>
                        {countdownText}
                      </div>
                    )}
                  </div>

                  <p className={cn(
                    "text-xs leading-relaxed max-w-sm mx-auto",
                    theme === 'dark' ? "text-slate-400" : "text-slate-500"
                  )}>
                    Give this code to anyone you want to share these entries with. They can import it instantly inside TrackBook under <span className="font-bold">Import Shared Entries</span>.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <button
                      onClick={handleCopy}
                      disabled={countdownText.includes('expired')}
                      className={cn(
                        "flex-1 py-3 border rounded-xl font-bold transition-all flex items-center justify-center gap-2 text-xs sm:text-sm",
                        countdownText.includes('expired')
                          ? "opacity-50 cursor-not-allowed border-slate-200 text-slate-400 dark:border-zinc-850 dark:text-zinc-600"
                          : theme === 'dark'
                            ? "border-slate-800 text-slate-300 hover:bg-slate-850 cursor-pointer"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      )}
                    >
                      {copied ? (
                        <>
                          <Check className="text-indigo-600 dark:text-indigo-400" size={16} />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy size={16} />
                          Copy Code
                        </>
                      )}
                    </button>
                    {countdownText.includes('expired') ? (
                      <button
                        disabled
                        className="flex-1 py-3 bg-slate-100 dark:bg-zinc-900 border border-slate-250/10 text-slate-400 dark:text-zinc-650 rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-not-allowed text-xs sm:text-sm text-center"
                      >
                        Expired
                      </button>
                    ) : (
                      <a
                        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Import my TrackBook entries using this code:

${generatedCode}

Open TrackBook → Import Shared Entries`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-3 bg-[#25D366] hover:bg-[#20ba59] active:scale-95 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm text-center shadow-lg shadow-emerald-500/10"
                      >
                        <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.457L0 24zm11.951-21.734c-5.382 0-9.761 4.377-9.765 9.761-.001 2.059.537 4.07 1.558 5.839l.24.417-1.033 3.774 3.861-1.013.407.242c1.71 1.015 3.693 1.55 5.733 1.552h.005c5.381 0 9.761-4.377 9.765-9.762.002-2.61-1.013-5.063-2.87-6.921-1.856-1.857-4.31-2.871-6.932-2.872zm4.721 13.43c-.259-.13-1.533-.757-1.77-.843-.238-.087-.41-.13-.582.13-.172.26-.665.843-.815 1.016-.15.174-.3.195-.559.066-.259-.13-1.096-.404-2.088-1.291-.772-.69-1.293-1.543-1.444-1.803-.15-.26-.016-.401.114-.53.117-.116.259-.303.39-.453.13-.15.172-.259.259-.433.086-.174.043-.324-.022-.454-.064-.13-.581-1.402-.796-1.921-.21-.506-.44-.437-.582-.444-.137-.007-.294-.008-.452-.008-.158 0-.417.06-.635.297-.218.238-.832.813-.832 1.984s.854 2.302.973 2.459c.119.157 1.68 2.565 4.07 3.593.57.245 1.014.391 1.359.502.571.181 1.09.155 1.5.094.457-.068 1.533-.626 1.748-1.23.216-.604.216-1.124.152-1.23-.065-.107-.238-.172-.497-.303z" />
                        </svg>
                        Share via WhatsApp
                      </a>
                    )}
                  </div>

                  <button
                    onClick={() => { setShowShareModal(false); setGeneratedCode(''); setShareExpiryTime(null); setCountdownText(''); }}
                    className={cn(
                      "w-full py-2.5 border rounded-xl font-bold transition-all text-xs cursor-pointer",
                      theme === 'dark' ? "border-slate-800 hover:bg-slate-900 text-slate-400" : "border-slate-200 text-slate-500 hover:bg-slate-50"
                    )}
                  >
                    Close Action Window
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sticky Mobile/Tablet Action Bar */}
      <AnimatePresence>
        {selectedTransactions.size > 0 && activeBookId && (
          <motion.div
            initial={{ y: "150%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "150%", opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            className={cn(
              "lg:hidden fixed bottom-6 left-4 right-4 max-w-sm mx-auto rounded-[24px] p-4.5 pb-5 backdrop-blur-xl border z-[100] transition-colors duration-300 shadow-[0_16px_50px_rgba(0,0,0,0.3)]",
              theme === 'dark' 
                ? "bg-zinc-950/85 border-zinc-800/80 text-white" 
                : "bg-white/90 border-slate-200/60 text-slate-900"
            )}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100/80 dark:border-zinc-900/60 mb-3">
              <span className={cn(
                "text-[10px] font-extrabold tracking-widest uppercase",
                theme === 'dark' ? "text-zinc-400" : "text-slate-500"
              )}>
                Selected ({selectedTransactions.size})
              </span>
              <div className="flex items-center gap-1.5 font-bold font-mono text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                  +{formatCurrency(selectedTotals.in)}
                </span>
                <span className="text-slate-300 dark:text-zinc-800">/</span>
                <span className="text-rose-600 dark:text-rose-450 font-extrabold">
                  -{formatCurrency(selectedTotals.out)}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              <button
                onClick={toggleSelectAll}
                className={cn(
                  "flex flex-col items-center justify-center h-16 rounded-[18px] transition-all font-bold font-sans text-[10px] tracking-wider uppercase gap-1.5 duration-150 active:scale-95 cursor-pointer border",
                  selectedTransactions.size === filteredTransactions.length
                    ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-600/20"
                    : theme === 'dark'
                      ? "border-zinc-800 text-slate-200 bg-zinc-900/60 hover:bg-zinc-850"
                      : "border-slate-150 text-slate-700 bg-slate-50/50 hover:bg-slate-100/50"
                )}
              >
                <CheckSquare size={16} />
                <span>All</span>
              </button>
              <button
                onClick={() => setSelectedTransactions(new Set())}
                className={cn(
                  "flex flex-col items-center justify-center h-16 rounded-[18px] transition-all font-bold font-sans text-[10px] tracking-wider uppercase gap-1.5 duration-150 active:scale-95 cursor-pointer border",
                  theme === 'dark'
                    ? "border-zinc-800 text-slate-200 bg-zinc-900/60 hover:bg-zinc-850"
                    : "border-slate-150 text-slate-700 bg-slate-50/50 hover:bg-slate-100/50"
                )}
              >
                <Square size={16} />
                <span>None</span>
              </button>
              <button
                onClick={() => { setGeneratedCode(''); setShareExpiryTime(null); setCountdownText(''); setShowShareModal(true); }}
                className="flex flex-col items-center justify-center h-16 rounded-[18px] transition-all font-bold font-sans text-[10px] tracking-wider uppercase gap-1.5 bg-indigo-600 border border-indigo-650 text-white cursor-pointer hover:bg-indigo-700 active:scale-95 duration-150 shadow-lg shadow-indigo-600/20"
              >
                <Share size={16} />
                <span>Share</span>
              </button>
              <button
                onClick={() => { setShowBulkTransactionDeleteConfirm(true); setDeleteConfirmed(false); }}
                className="flex flex-col items-center justify-center h-16 rounded-[18px] transition-all font-bold font-sans text-[10px] tracking-wider uppercase gap-1.5 bg-rose-600 border border-rose-650 text-white cursor-pointer hover:bg-rose-700 active:scale-95 duration-150 shadow-lg shadow-rose-600/20"
              >
                <Trash size={16} />
                <span>Delete</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Import Shared Entries Modal */}
      <AnimatePresence>
        {showImportModal && (
          <div className={cn(
            "fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-sm transition-colors duration-300",
            isTourOpen && "pt-16 sm:pt-4",
            theme === 'dark' ? "bg-black/60" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={cn(
                "w-full max-w-sm rounded-3xl p-6 shadow-2xl space-y-4 transition-colors duration-300 relative",
                theme === 'dark' ? "bg-zinc-950 border border-zinc-900" : "bg-white"
              )}
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-900 pb-3">
                <h3 className={cn(
                  "text-lg font-black transition-colors duration-300",
                  theme === 'dark' ? "text-white" : "text-black"
                )}>
                  Import Shared Entries
                </h3>
                <button
                  onClick={() => setShowImportModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition-all cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {importError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2 font-bold antialiased">
                  <AlertCircle size={16} />
                  <span>{importError}</span>
                </div>
              )}

              {importSuccess ? (
                <div className="text-center py-6 space-y-4">
                  <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                    <CheckSquare size={24} className="text-emerald-600 dark:text-emerald-450" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-slate-850 dark:text-slate-100">Entries Imported!</h4>
                    <p className="text-xs text-slate-400 mt-1">Creating book and refreshing workspace...</p>
                    {importSummary && (
                      <div className="mt-3 p-3 bg-indigo-50 dark:bg-indigo-950/20 rounded-2xl text-left border border-indigo-100/30">
                        <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {importSummary.split(' | ')[0]}
                        </div>
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">
                          {importSummary.split(' | ')[1]}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!isImporting && importCode.trim()) {
                      handleImportSharedEntries();
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className={cn(
                        "text-[10px] uppercase font-black tracking-wider transition-colors duration-300",
                        theme === 'dark' ? "text-slate-400" : "text-slate-500"
                      )}>
                        Enter 5-Character Share Code
                      </label>
                      <input 
                        type="text"
                        placeholder="e.g. TBK-82KD1"
                        value={importCode}
                        onChange={(e) => setImportCode(e.target.value.toUpperCase())}
                        disabled={isImporting}
                        className={cn(
                          "w-full px-4 py-3 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-center font-bold font-mono text-lg tracking-widest",
                          theme === 'dark' ? "bg-zinc-900 border-zinc-800 text-white placeholder-slate-700" : "bg-white border-slate-200 text-black placeholder-slate-300"
                        )}
                        maxLength={10}
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button 
                      type="button"
                      onClick={() => setShowImportModal(false)}
                      disabled={isImporting}
                      className={cn(
                        "flex-1 py-3 border rounded-xl font-bold transition-all cursor-pointer text-xs sm:text-sm",
                        theme === 'dark' ? "border-slate-800 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      disabled={isImporting || !importCode.trim()}
                      className={cn(
                        "flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-100 dark:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm",
                        (isImporting || !importCode.trim()) && "opacity-55 cursor-not-allowed"
                      )}
                    >
                      {isImporting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Importing...
                        </>
                      ) : (
                        "Import Entries"
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Import Entries by Excel Modal */}
      <AnimatePresence>
        {showExcelImportModal && (
          <div className={cn(
            "fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm transition-colors duration-300",
            isTourOpen && "pt-16 sm:pt-4",
            theme === 'dark' ? "bg-black/70" : "bg-slate-900/40"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={cn(
                "w-full max-w-3xl rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col max-h-[90vh] transition-colors duration-300 relative",
                theme === 'dark' ? "bg-zinc-950 border border-zinc-800 text-white" : "bg-white border-slate-100 text-slate-900"
              )}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800/80 pb-3.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileSpreadsheet size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black tracking-tight">Import by Excel</h3>
                    <p className="text-[11px] text-slate-400 font-medium">Upload .xlsx, .xls or .csv spreadsheet to import entries</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowExcelImportModal(false);
                    setExcelPreviewRows([]);
                    setExcelDetectedColumns([]);
                    setExcelError(null);
                    setExcelSuccessCount(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Error Banner */}
              {excelError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-2xl text-xs flex items-center gap-2 font-bold shrink-0">
                  <AlertCircle size={16} className="shrink-0" />
                  <span className="flex-1">{excelError}</span>
                  <button 
                    type="button" 
                    onClick={() => setExcelError(null)} 
                    className="p-1 hover:bg-rose-100 dark:hover:bg-rose-900/30 rounded-lg text-rose-500"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Success Notification */}
              {excelSuccessCount !== null ? (
                <div className="text-center py-10 space-y-3">
                  <div className="w-14 h-14 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 size={32} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white">Entries Imported Successfully!</h4>
                    <p className="text-xs text-slate-400 mt-1">
                      Added {excelSuccessCount} transaction{excelSuccessCount === 1 ? '' : 's'} into <span className="font-bold text-slate-700 dark:text-slate-300">"{activeBook?.name}"</span>
                    </p>
                  </div>
                </div>
              ) : excelPreviewRows.length === 0 ? (
                /* Step 1: Upload Box & Mandatory Column Specifications */
                <div className="space-y-4 py-2 overflow-y-auto">
                  {/* Mandatory Columns Guidance Box */}
                  <div className={cn(
                    "p-3.5 sm:p-4 rounded-2xl border space-y-2 text-xs",
                    theme === 'dark' ? "bg-zinc-900/40 border-zinc-800/80" : "bg-slate-50/80 border-slate-200/80"
                  )}>
                    <div className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Required Spreadsheet Columns:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold uppercase text-[9px]">Mandatory</span>
                        <span>Date & Time</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold uppercase text-[9px]">Mandatory</span>
                        <span>Details</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold uppercase text-[9px]">Mandatory</span>
                        <span>Category</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                        <span className="px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-500 font-bold uppercase text-[9px]">Optional</span>
                        <span>Mode (Defaults to Cash)</span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium pt-1 border-t border-slate-200/60 dark:border-zinc-800/60">
                      Note: You can include separate <span className="font-bold">Cash In</span> and <span className="font-bold">Cash Out</span> columns, or an <span className="font-bold">Amount</span> column.
                    </p>
                  </div>

                  {/* Dropzone */}
                  <div
                    onClick={() => excelFileInputRef.current?.click()}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsExcelDragging(true);
                      setIsGlobalDragging(false);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsExcelDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setIsExcelDragging(false);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      dragCounterRef.current = 0;
                      setIsExcelDragging(false);
                      setIsGlobalDragging(false);
                      const files = e.dataTransfer?.files;
                      if (!files || files.length === 0) return;
                      const spreadsheetFile = Array.from(files).find(isSpreadsheetFile);
                      if (spreadsheetFile) {
                        parseExcelFile(spreadsheetFile);
                      } else {
                        setExcelError('Please drop a valid Excel or CSV file (.xlsx, .xls, or .csv).');
                      }
                    }}
                    className={cn(
                      "border-2 border-dashed rounded-3xl p-8 sm:p-10 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer group text-center",
                      isExcelDragging
                        ? "border-emerald-500 bg-emerald-500/10 scale-[1.01] shadow-lg shadow-emerald-500/10"
                        : theme === 'dark'
                          ? "border-zinc-800 hover:border-emerald-500/60 hover:bg-zinc-900/30"
                          : "border-slate-200 hover:border-emerald-500/60 hover:bg-emerald-50/20"
                    )}
                  >
                    <input
                      type="file"
                      ref={excelFileInputRef}
                      accept=".xlsx,.xls,.csv"
                      onChange={handleExcelFileSelect}
                      className="hidden"
                    />

                    <div className={cn(
                      "p-3 rounded-2xl transition-all duration-300",
                      isExcelDragging ? "scale-110 bg-emerald-500 text-white" : "group-hover:scale-110",
                      !isExcelDragging && (theme === 'dark' ? "bg-zinc-900 text-emerald-400 group-hover:bg-emerald-950/40" : "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100")
                    )}>
                      {isParsingExcel ? (
                        <Loader2 size={28} className="animate-spin" />
                      ) : (
                        <Upload size={28} />
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                        {isParsingExcel
                          ? "Scanning & detecting columns..."
                          : isExcelDragging
                            ? "Release to import Excel / CSV file"
                            : "Click to select or drag & drop Excel / CSV file"}
                      </p>
                      <p className="text-xs text-slate-400">
                        Supported formats: .xlsx, .xls, .csv
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* Step 2: Detected Columns & Chronological Preview Table */
                <div className="space-y-3.5 flex-1 overflow-hidden flex flex-col min-h-0">
                  {/* Column Detection Status Badges */}
                  <div className={cn(
                    "p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 shrink-0",
                    theme === 'dark' ? "bg-zinc-900/50 border-zinc-800 text-slate-200" : "bg-slate-50 border-slate-200 text-slate-800"
                  )}>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-[11px] text-slate-400 uppercase tracking-wider">Detected Columns:</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] flex items-center gap-1">
                        ✓ Date & Time
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] flex items-center gap-1">
                        ✓ Details
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] flex items-center gap-1">
                        ✓ Category
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold text-[11px] flex items-center gap-1">
                        ✓ Mode
                      </span>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-extrabold text-[11px] shadow-sm">
                      {excelPreviewRows.length} Entries Ready
                    </span>
                  </div>

                  {/* Chronological Sorting Note */}
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 px-1 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>Chronological Order: Entries are sorted by Date & Time (earliest added first: e.g. 8:58 AM then 9:00 AM)</span>
                  </div>

                  {/* Scrollable Preview Table */}
                  <div className={cn(
                    "flex-1 overflow-y-auto rounded-2xl border divide-y transition-colors",
                    theme === 'dark' ? "border-zinc-800/80 divide-zinc-850 bg-zinc-950/40" : "border-slate-200 divide-slate-100 bg-white"
                  )}>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className={cn(
                        "sticky top-0 z-10 font-bold text-[10px] uppercase tracking-wider",
                        theme === 'dark' ? "bg-zinc-900 text-slate-300" : "bg-slate-100 text-slate-600"
                      )}>
                        <tr>
                          <th className="px-3.5 py-2.5">#</th>
                          <th className="px-3.5 py-2.5">Date & Time</th>
                          <th className="px-3.5 py-2.5">Details</th>
                          <th className="px-3.5 py-2.5">Category</th>
                          <th className="px-3.5 py-2.5">Mode</th>
                          <th className="px-3.5 py-2.5">Type</th>
                          <th className="px-3.5 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-900">
                        {excelPreviewRows.map((row, idx) => (
                          <tr 
                            key={row.id || idx}
                            className={cn(
                              "transition-colors",
                              theme === 'dark' ? "hover:bg-zinc-900/40" : "hover:bg-slate-50"
                            )}
                          >
                            <td className="px-3.5 py-2 text-slate-400 font-mono text-[10px]">{idx + 1}</td>
                            <td className="px-3.5 py-2 font-mono text-[11px] whitespace-nowrap text-slate-600 dark:text-slate-300">
                              {row.date instanceof Date && !isNaN(row.date.getTime())
                                ? formatISTDateTime(row.date, {
                                    day: '2-digit',
                                    month: '2-digit',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true
                                  })
                                : '--'}
                            </td>
                            <td className="px-3.5 py-2 font-bold max-w-[180px] truncate whitespace-nowrap text-slate-800 dark:text-slate-200" title={row.details}>
                              {row.details}
                            </td>
                            <td className="px-3.5 py-2 whitespace-nowrap">
                              <span className={cn(
                                "px-2 py-0.5 rounded-md font-semibold text-[10px]",
                                theme === 'dark' ? "bg-zinc-800 text-slate-300" : "bg-slate-100 text-slate-700"
                              )}>
                                {row.category}
                              </span>
                            </td>
                            <td className="px-3.5 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px]">
                              {row.mode}
                            </td>
                            <td className="px-3.5 py-2 whitespace-nowrap">
                              <span className={cn(
                                "px-2 py-0.5 rounded-full font-black text-[9px] uppercase tracking-wider",
                                row.type === 'in' 
                                  ? (theme === 'dark' ? "bg-emerald-950/40 text-emerald-400 border border-emerald-800/40" : "bg-emerald-50 text-emerald-700 border border-emerald-200")
                                  : (theme === 'dark' ? "bg-rose-950/40 text-rose-400 border border-rose-800/40" : "bg-rose-50 text-rose-700 border border-rose-200")
                              )}>
                                {row.type === 'in' ? 'Cash In' : 'Cash Out'}
                              </span>
                            </td>
                            <td className={cn(
                              "px-3.5 py-2 text-right font-black whitespace-nowrap font-mono",
                              row.type === 'in' ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                            )}>
                              {formatCurrency(row.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 shrink-0 border-t border-slate-100 dark:border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => {
                        setExcelPreviewRows([]);
                        setExcelDetectedColumns([]);
                        setExcelError(null);
                      }}
                      className={cn(
                        "py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border",
                        theme === 'dark' ? "border-zinc-800 text-slate-300 hover:bg-zinc-800" : "border-slate-200 text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      Upload Different File
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowExcelImportModal(false);
                          setExcelPreviewRows([]);
                          setExcelDetectedColumns([]);
                          setExcelError(null);
                        }}
                        className={cn(
                          "py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border",
                          theme === 'dark' ? "border-zinc-800 text-slate-400 hover:bg-zinc-800" : "border-slate-200 text-slate-500 hover:bg-slate-100"
                        )}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmExcelImport}
                        disabled={isImportingExcel}
                        className={cn(
                          "py-2.5 px-5 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-2 cursor-pointer shadow-md",
                          "bg-emerald-600 hover:bg-emerald-700 active:scale-95 shadow-emerald-500/20",
                          isImportingExcel && "opacity-60 cursor-not-allowed"
                        )}
                      >
                        {isImportingExcel ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>Importing {excelPreviewRows.length} Entries...</span>
                          </>
                        ) : (
                          <>
                            <CheckSquare size={14} />
                            <span>Confirm & Import {excelPreviewRows.length} Entries</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Hidden AI File Input */}
      <input 
        type="file"
        multiple
        accept="image/*"
        ref={fileInputRef}
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Hidden AI OCR File Input */}
      <input 
        type="file"
        accept="image/*,application/pdf"
        ref={aiOcrFileInputRef}
        onChange={handleAiOcrFileSelected}
        className="hidden"
      />

      {/* Floating Download Manager Portal */}
      <DownloadCenter theme={theme} isOpen={showDownloadCenter} setIsOpen={setShowDownloadCenter} />

      {/* PDF Export Quality Selection Modal */}
      <PdfExportQualityModal
        isOpen={Boolean(pdfQualityModalState?.isOpen)}
        onClose={() => setPdfQualityModalState(null)}
        cashbookId={pdfQualityModalState?.cashbookId || ''}
        cashbookName={pdfQualityModalState?.cashbookName || ''}
        transactions={pdfQualityModalState?.transactions || []}
        theme={theme}
      />

      {/* PDF Page Selector Modal for Bill / Receipt Attachment (lazy-loaded on demand so pdfjs-dist never slows initial load) */}
      {isPdfSelectorOpen && (
        <Suspense fallback={null}>
          <PdfPageSelectorModal
            isOpen={isPdfSelectorOpen}
            file={pdfForPageSelector}
            onClose={() => {
              setIsPdfSelectorOpen(false);
              setPdfForPageSelector(null);
            }}
            onPagesSelected={(pageFiles: File[]) => {
              const newImages: string[] = [...selectedImages];
              const availableSlots = Math.max(0, 6 - newImages.length);
              const filesToAdd = pageFiles.slice(0, availableSlots);
              filesToAdd.forEach(file => {
                pdfExtractedFilesRef.current.add(file);
                const blobUrl = URL.createObjectURL(file);
                imageFilesRef.current[blobUrl] = file;
                newImages.push(blobUrl);
                startEagerPreUpload(blobUrl, file, true);
              });
              setSelectedImages(newImages);
              setIsPdfSelectorOpen(false);
              setPdfForPageSelector(null);
            }}
            maxAllowed={Math.max(1, 6 - selectedImages.length)}
            theme={theme}
          />
        </Suspense>
      )}

      {/* Premium Media Picker Action Sheet */}
      <MediaPickerSheet
        isOpen={isMediaPickerOpen}
        onClose={() => setIsMediaPickerOpen(false)}
        theme={theme}
        onSelectPhoto={() => {
          if (activeUploadTarget === 'ai') {
            fileInputRef.current?.click();
          } else if (activeUploadTarget === 'transaction') {
            multiFileInputRef.current?.click();
          }
        }}
        onCaptureCamera={(e) => {
          if (activeUploadTarget === 'ai') {
            handleFileUpload(e);
          } else if (activeUploadTarget === 'transaction') {
            handleImageUpload(e);
          }
        }}
      />

      {/* Premium Undo Toast Overlay */}
      <AnimatePresence>
        {showUndoToast && undoAction && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] w-[calc(100%-2rem)] max-w-sm"
          >
            <div className={cn(
              "rounded-2xl border p-4.5 shadow-2xl flex flex-col gap-3 relative overflow-hidden transition-all duration-300",
              theme === 'dark' 
                ? "bg-zinc-950/95 border-zinc-800 text-white backdrop-blur-md" 
                : "bg-white/95 border-slate-200 text-slate-800 backdrop-blur-md shadow-indigo-150"
            )}>
              {/* Top border animated indicator */}
              <div className="absolute top-0 left-0 h-[3px] bg-indigo-600 transition-all duration-1000" style={{ width: `${(undoTimeLeft / 6) * 100}%` }} />
              
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "p-2.5 rounded-xl shrink-0 flex items-center justify-center",
                    theme === 'dark' ? "bg-red-950/40 text-rose-400" : "bg-rose-50 text-rose-600"
                  )}>
                    <Trash2 size={18} className="animate-pulse" />
                  </div>
                  <div className="space-y-0.5 text-left">
                    <p className="text-xs font-black tracking-wider uppercase text-zinc-400 dark:text-zinc-500">
                      Deleted {undoAction.type.includes('bulk') ? 'Items' : (undoAction.type === 'book' ? 'Cashbook' : 'Entry')}
                    </p>
                    <p className="text-sm font-bold truncate max-w-[180px]">
                      {undoAction.type === 'book' 
                        ? (undoAction.data.book?.name || undoAction.data.name) 
                        : undoAction.type === 'bulk_books' 
                          ? `${undoAction.data.length} Cashbooks`
                          : undoAction.type === 'bulk_transactions'
                            ? `${undoAction.data.length} Entries`
                            : (undoAction.data.description || 'Untitled Entry')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      vibrate(40);
                      try {
                        if (undoAction.type === 'book') {
                          const bookId = undoAction.data.book?.id || undoAction.data.id;
                          const bookObj = undoAction.data.book || undoAction.data;

                          // 1. Cancel pending backend deletion immediately
                          pendingActionRef.current = null;
                          pendingDeletedBookIdsRef.current.delete(bookId);

                          // 2. Restore cashbook metadata immediately at original index
                          setBooks(prevBooks => {
                            if (prevBooks.some(b => b.id === bookId)) return prevBooks;
                            const next = [...prevBooks];
                            const insertIdx = undoAction.originalIndex !== undefined 
                              ? Math.min(undoAction.originalIndex, next.length) 
                              : next.length;
                            next.splice(insertIdx, 0, bookObj);
                            return next;
                          });

                          // 3. Restore in memory cache
                          if (cachedCashbooks && !cachedCashbooks.some((b: any) => b.id === bookId)) {
                            const insertIdx = undoAction.originalIndex !== undefined 
                              ? Math.min(undoAction.originalIndex, cachedCashbooks.length) 
                              : cachedCashbooks.length;
                            cachedCashbooks.splice(insertIdx, 0, bookObj);
                          }

                          // 4. Restore in localStorage
                          try {
                            if (session) {
                              const savedBooks = localStorage.getItem(`cashbooks_${session.user.id}`);
                              if (savedBooks) {
                                const parsed = JSON.parse(savedBooks);
                                if (Array.isArray(parsed) && !parsed.some((b: any) => b.id === bookId)) {
                                  const insertIdx = undoAction.originalIndex !== undefined 
                                    ? Math.min(undoAction.originalIndex, parsed.length) 
                                    : parsed.length;
                                  parsed.splice(insertIdx, 0, bookObj);
                                  localStorage.setItem(`cashbooks_${session.user.id}`, JSON.stringify(parsed));
                                }
                              }
                            }
                          } catch (e) {
                            console.warn('Failed to update localStorage on undo:', e);
                          }

                          // 5. Restore entries cache
                          if (undoAction.data.cachedEntries) {
                            entriesCache.set(bookId, undoAction.data.cachedEntries);
                          }

                        } else if (undoAction.type === 'bulk_books') {
                          undoAction.data.forEach((item: any) => {
                            if (item?.book?.id) {
                              pendingDeletedBookIdsRef.current.delete(item.book.id);
                            }
                          });
                          pendingActionRef.current = null;

                          setBooks(prevBooks => {
                            const next = [...prevBooks];
                            const items = undoAction.data;
                            const sortedPairs = items.map((item: any, i: number) => ({
                              item,
                              index: undoAction.originalIndexes?.[i] ?? next.length
                            })).sort((a: any, b: any) => a.index - b.index);

                            sortedPairs.forEach((pair: any) => {
                              if (!next.some(b => b.id === pair.item.book.id)) {
                                next.splice(pair.index, 0, pair.item.book);
                              }
                              if (pair.item.cachedEntries) {
                                entriesCache.set(pair.item.book.id, pair.item.cachedEntries);
                              }
                            });
                            return next;
                          });

                        } else if (undoAction.type === 'transaction') {
                          // Put back in active book transactions
                          setBooks(prevBooks => prevBooks.map(b => {
                            if (b.id === undoAction.parentBookId) {
                              const nextTx = [...b.transactions];
                              const insertIdx = undoAction.originalIndex !== undefined ? undoAction.originalIndex : 0;
                              nextTx.splice(insertIdx, 0, undoAction.data);
                              return { ...b, transactions: nextTx };
                            }
                            return b;
                          }));

                          // Update entries cache
                          const cached = entriesCache.get(undoAction.parentBookId || '');
                          if (cached) {
                            const nextCached = [...cached];
                            const entryForCache = {
                              id: undoAction.data.id,
                              amount: undoAction.data.amount,
                              type: undoAction.data.type,
                              description: undoAction.data.description,
                              category: undoAction.data.category,
                              mode: undoAction.data.mode,
                              date: undoAction.data.date,
                              cashbook_id: undoAction.parentBookId,
                              user_id: session?.user?.id
                            };
                            const insertIdx = undoAction.originalIndex !== undefined ? undoAction.originalIndex : 0;
                            nextCached.splice(insertIdx, 0, entryForCache);
                            entriesCache.set(undoAction.parentBookId || '', nextCached);
                          }

                        } else if (undoAction.type === 'bulk_transactions') {
                          // Put back in active book transactions
                          setBooks(prevBooks => prevBooks.map(b => {
                            if (b.id === undoAction.parentBookId) {
                              const nextTx = [...b.transactions];
                              const sortedPairs = undoAction.data.map((tx: any, i: number) => ({
                                tx,
                                index: undoAction.originalIndexes?.[i] ?? 0
                              })).sort((a: any, b: any) => a.index - b.index);

                              sortedPairs.forEach((pair: any) => {
                                nextTx.splice(pair.index, 0, pair.tx);
                              });
                              return { ...b, transactions: nextTx };
                            }
                            return b;
                          }));

                          // Update main entries cache
                          const cached = entriesCache.get(undoAction.parentBookId || '');
                          if (cached) {
                            const nextCached = [...cached];
                            const sortedPairs = undoAction.data.map((tx: any, i: number) => ({
                              tx,
                              index: undoAction.originalIndexes?.[i] ?? 0
                            })).sort((a: any, b: any) => a.index - b.index);

                            sortedPairs.forEach((pair: any) => {
                              nextCached.splice(pair.index, 0, pair.tx);
                            });
                            entriesCache.set(undoAction.parentBookId || '', nextCached);
                          }
                        }
                      } catch (err) {
                        console.error('Error undoing deletion:', err);
                      } finally {
                        setShowUndoToast(false);
                        setUndoAction(null);
                        pendingActionRef.current = null;
                      }
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-black tracking-wider uppercase transition-all duration-200 shadow-sm grow-0 shrink-0 cursor-pointer",
                      theme === 'dark' 
                        ? "bg-indigo-600 hover:bg-indigo-500 text-white" 
                        : "bg-indigo-600 hover:bg-indigo-700 text-white"
                    )}
                  >
                    UNDO
                  </button>
                  <button
                    onClick={() => {
                      if (undoAction) {
                        commitPendingDeletion(undoAction);
                      }
                      setShowUndoToast(false);
                      setUndoAction(null);
                      pendingActionRef.current = null;
                    }}
                    className={cn(
                      "p-1.5 rounded-lg transition-colors duration-200 shrink-0 cursor-pointer",
                      theme === 'dark' ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-100 text-slate-500"
                    )}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Background Scanning Success Toast */}
      <AnimatePresence>
        {backgroundScanResult && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-[200] w-[calc(100%-2rem)] max-w-sm"
          >
            <div className={cn(
              "rounded-2xl border p-4 shadow-2xl flex items-center justify-between gap-3 relative overflow-hidden transition-all duration-300",
              theme === 'dark' 
                ? "bg-zinc-950/95 border-zinc-800 text-white backdrop-blur-md" 
                : "bg-white/95 border-slate-200 text-slate-800 backdrop-blur-md shadow-indigo-150"
            )}>
              <div className="flex items-center gap-3">
                <div className={cn(
                  "p-2.5 rounded-xl shrink-0 flex items-center justify-center",
                  theme === 'dark' ? "bg-emerald-950/40 text-emerald-400" : "bg-emerald-50 text-emerald-600"
                )}>
                  <CheckCircle2 size={18} className="animate-pulse" />
                </div>
                <div className="space-y-0.5 text-left">
                  <p className="text-xs font-black tracking-wider uppercase text-emerald-600 dark:text-emerald-400">
                    TrackBook AI
                  </p>
                  <p className="text-sm font-bold">
                    {backgroundScanResult}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBackgroundScanResult(null)}
                className={cn(
                  "p-1.5 rounded-lg transition-colors duration-200 shrink-0 cursor-pointer",
                  theme === 'dark' ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-100 text-slate-500"
                )}
              >
                <X size={15} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Entry Addition / Edit Success Toast */}
      <AnimatePresence>
        {entrySuccessToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-[200] w-[calc(100%-2rem)] max-w-sm"
          >
            <div className={cn(
              "rounded-2xl border p-4 shadow-2xl flex items-center justify-between gap-3 relative overflow-hidden transition-all duration-300",
              theme === 'dark' 
                ? "bg-zinc-950/95 border-emerald-800/50 text-white backdrop-blur-md shadow-emerald-950/20" 
                : "bg-white/95 border-emerald-200 text-slate-800 backdrop-blur-md shadow-emerald-100/50"
            )}>
              <div className="flex items-center gap-3">
                <div className={cn(
                  "p-2.5 rounded-xl shrink-0 flex items-center justify-center",
                  entrySuccessToast.type === 'in'
                    ? (theme === 'dark' ? "bg-emerald-950/60 text-emerald-400" : "bg-emerald-50 text-emerald-600")
                    : (theme === 'dark' ? "bg-rose-950/60 text-rose-400" : "bg-rose-50 text-rose-600")
                )}>
                  <CheckCircle2 size={18} />
                </div>
                <div className="space-y-0.5 text-left">
                  <p className="text-xs font-black tracking-wider uppercase text-emerald-600 dark:text-emerald-400">
                    {entrySuccessToast.message}
                  </p>
                  {entrySuccessToast.amount !== undefined && (
                    <p className={cn(
                      "text-sm font-black",
                      entrySuccessToast.type === 'in' ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-450"
                    )}>
                      {entrySuccessToast.type === 'in' ? '+' : '-'}{formatCurrency(entrySuccessToast.amount)}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setEntrySuccessToast(null)}
                className={cn(
                  "p-1.5 rounded-lg transition-colors duration-200 shrink-0 cursor-pointer",
                  theme === 'dark' ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-100 text-slate-500"
                )}
              >
                <X size={15} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Existing-User Reminder Popup (Starts Tour ONLY when user taps Yes) */}
      <TourUpdateBanner
        visible={tourBannerScope !== null && !isTourOpen}
        theme={theme}
        title={
          tourBannerScope === 'cashbook'
            ? "Want a quick tour of this Cashbook?"
            : "Welcome back! Want a quick TrackBook tour?"
        }
        message={
          tourBannerScope === 'cashbook'
            ? "See how to use Cash In/Out, Bill Photo Uploads, Edit & Delete, AI Upload, Import by Code/Excel, and PDF/Excel Reports."
            : "We’ve added an interactive walkthrough covering Cash In/Out, Bill Photo Uploads, Edit & Delete, Import by Code & Excel, and Reports. Start the tour now?"
        }
        onAccept={handleStartTourFromBanner}
        onDismiss={handleDismissTourBanner}
      />

      {/* Real-Time Interactive Spotlight App Tour Overlay */}
      <SpotlightTour
        isOpen={isTourOpen}
        steps={tourSteps}
        theme={theme}
        activeStepId={tourStepId}
        onActiveStepIdChange={setTourStepId}
        modalCoach={tourModalCoach}
        feedbackMessage={tourFeedback}
        finishLabel={
          activeBookId && showForm === 'in'
            ? 'Next: Cash Out'
            : activeBookId && showForm === 'out'
            ? 'Next: Net Balance'
            : activeBookId && showImportDropdown && !showImportModal && !showExcelImportModal
            ? 'Next: Book Menu'
            : undefined
        }
        allowSkip={!isTourMandatory}
        onFinish={handleFinishTour}
        onSkip={handleSkipTour}
      />

      {/* 2+ Images Warning Modal (Split vs Merge) */}
      {showImageWarningModal && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 backdrop-blur-md bg-black/60">
          <div className={cn("w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-6 text-center border", theme === 'dark' ? "bg-zinc-950 border-zinc-900 text-white" : "bg-white border-slate-100 text-zinc-900")}>
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/40">
              <ImageIcon size={28} />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-black tracking-tight">Multiple Images Detected ({selectedImages.length})</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Meru morethan 1 images add chesaru, meru split lo unchudam anukuntunnara ledha merge cheddam anukuntunnara?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setImageLayout('split');
                  setImageLayoutConfirmed(true);
                  setShowImageWarningModal(false);
                  handleAddTransaction(undefined, true, 'split');
                }}
                className="py-3 px-4 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 font-bold text-xs hover:bg-indigo-100 transition-all cursor-pointer"
              >
                Split Layout
              </button>
              <button
                type="button"
                onClick={() => {
                  setImageLayout('merge');
                  setImageLayoutConfirmed(true);
                  setShowImageWarningModal(false);
                  handleAddTransaction(undefined, true, 'merge');
                }}
                className="py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all cursor-pointer shadow-md shadow-indigo-500/20"
              >
                Merge Layout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Preference Modal (With Name vs Anonymous) */}
      {showSharePreferenceModal && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 backdrop-blur-md bg-black/60">
          <div className={cn("w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-6 text-center border", theme === 'dark' ? "bg-zinc-950 border-zinc-900 text-white" : "bg-white border-slate-100 text-zinc-900")}>
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/40">
              <Share size={26} />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-black tracking-tight">Share Entries Preference</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Would you like to share with your name or anonymously (without name)?
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowSharePreferenceModal(false);
                  handleGenerateShareCode(false);
                }}
                className="py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 transition-all cursor-pointer"
              >
                Without Name
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSharePreferenceModal(false);
                  handleGenerateShareCode(true);
                }}
                className="py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all cursor-pointer shadow-md shadow-indigo-500/20"
              >
                With Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Drag & Drop Transparent Overlay */}
      <AnimatePresence>
        {isGlobalDragging && !showExcelImportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-slate-900/20 dark:bg-black/35 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center select-none pointer-events-none"
          >
            <div className="fixed inset-3 sm:inset-5 rounded-3xl border-2 border-dashed border-indigo-500/80 dark:border-indigo-400/80 pointer-events-none" />
            <motion.div
              initial={{ scale: 0.92, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 8 }}
              className="px-8 py-6 rounded-3xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md border border-indigo-200/80 dark:border-indigo-800/70 shadow-2xl flex flex-col items-center max-w-md"
            >
              <div className="w-16 h-16 rounded-2xl bg-indigo-600/15 border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3 animate-bounce">
                <Upload size={32} />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                Drop Bill or Receipt Here
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                Release to attach multiple images or PDFs directly to Bills / Attachments ({selectedImages.length}/6 attached).
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Flying Attachment Animation */}
      <AnimatePresence>
        {showFlyingAttachmentAnim && (
          <motion.div
            initial={{ opacity: 1, scale: 0.85, x: '-50%', y: '-50%', top: '50%', left: '50%' }}
            animate={{ opacity: [1, 1, 0], scale: [0.85, 1.15, 0.35], top: ['50%', '62%', '72%'], left: ['50%', '50%', '48%'] }}
            transition={{ duration: 0.85, ease: "easeInOut" }}
            className="fixed z-[9999] px-4 py-3 bg-indigo-600/95 backdrop-blur-md text-white rounded-2xl shadow-2xl flex items-center gap-2 border border-white/40 pointer-events-none"
          >
            <Paperclip size={18} className="animate-bounce" />
            <span className="text-xs font-black tracking-wide">Added to Bills / Attachments!</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
