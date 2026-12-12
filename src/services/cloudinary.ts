import { supabase } from '../lib/supabase';

/**
 * Cloudinary Upload Service for Expense/Cashbook Images
 */

export async function getUserCloudinaryFolder(user?: { email?: string | null; id: string } | null): Promise<string> {
  let resolvedUser = user;
  if (!resolvedUser && supabase) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) {
      resolvedUser = data.session.user;
    }
  }

  if (resolvedUser) {
    const identifier = resolvedUser.email || resolvedUser.id;
    return `trackbook/${identifier}`;
  }

  throw new Error("No authenticated user found for Cloudinary folder generation.");
}

// Limit simultaneous Cloudinary uploads to 2 so multiple large original-quality images
// get full uplink throughput instead of saturating the connection and timing out together.
const MAX_CONCURRENT_UPLOADS = 2;
let activeUploadCount = 0;
const uploadWaitQueue: Array<() => void> = [];

function acquireUploadSlot(): Promise<void> {
  if (activeUploadCount < MAX_CONCURRENT_UPLOADS) {
    activeUploadCount++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    uploadWaitQueue.push(() => {
      activeUploadCount++;
      resolve();
    });
  });
}

function releaseUploadSlot(): void {
  activeUploadCount = Math.max(0, activeUploadCount - 1);
  const next = uploadWaitQueue.shift();
  if (next) next();
}

function performSingleCloudinaryUpload(
  fileDataUriOrFile: string | File,
  folder: string | undefined,
  cloudName: string,
  uploadPreset: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const formData = new FormData();
  formData.append('file', fileDataUriOrFile);
  formData.append('upload_preset', uploadPreset);
  if (folder) {
    formData.append('folder', folder);
  }

  const url = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

  if (typeof XMLHttpRequest !== 'undefined') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      // 120s per active file upload (timeout starts ONLY after entering an active upload slot)
      xhr.timeout = 120000;

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            if (data.secure_url) {
              if (onProgress) onProgress(100);
              resolve(data.secure_url);
            } else {
              reject(new Error('Cloudinary response did not contain a valid secure_url field'));
            }
          } catch (e: any) {
            reject(new Error('Failed to parse Cloudinary response: ' + e.message));
          }
        } else {
          const err: any = new Error(`Cloudinary upload failed with status ${xhr.status}: ${xhr.responseText}`);
          err.status = xhr.status;
          reject(err);
        }
      };

      xhr.onerror = () => {
        const err: any = new Error('Network error during upload to TrackBook Cloud. Please check your connection.');
        err.isNetworkError = true;
        reject(err);
      };

      xhr.ontimeout = () => {
        const err: any = new Error('Upload to TrackBook Cloud timed out. Please try again.');
        err.isTimeout = true;
        reject(err);
      };

      xhr.send(formData);
    });
  }

  return fetch(url, {
    method: 'POST',
    body: formData,
  }).then(async (response) => {
    if (!response.ok) {
      const errorText = await response.text();
      const err: any = new Error(`Cloudinary upload failed with status ${response.status}: ${errorText}`);
      err.status = response.status;
      throw err;
    }
    const data = await response.json();
    if (!data.secure_url) {
      throw new Error('Cloudinary response did not contain a valid secure_url field');
    }
    if (onProgress) onProgress(100);
    return data.secure_url as string;
  });
}

export async function uploadToCloudinary(
  fileDataUriOrFile: string | File,
  folder?: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'dd2kcpetc';
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'trackbook_preset';

  const maxAttempts = 3;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await acquireUploadSlot();
    let slotReleased = false;
    const releaseOnce = () => {
      if (!slotReleased) {
        slotReleased = true;
        releaseUploadSlot();
      }
    };
    try {
      const secureUrl = await performSingleCloudinaryUpload(
        fileDataUriOrFile,
        folder,
        cloudName,
        uploadPreset,
        onProgress
      );
      releaseOnce();
      return secureUrl;
    } catch (err: any) {
      releaseOnce();
      lastError = err;
      const status = err?.status;
      const isRetryable =
        Boolean(err?.isNetworkError || err?.isTimeout) ||
        status === 408 ||
        status === 429 ||
        (typeof status === 'number' && status >= 500) ||
        String(err?.message || '').toLowerCase().includes('network') ||
        String(err?.message || '').toLowerCase().includes('timeout') ||
        String(err?.message || '').toLowerCase().includes('failed to fetch');

      if (!isRetryable || attempt >= maxAttempts) {
        console.error('[Cloudinary] Upload failed after attempts:', attempt, err);
        throw err;
      }

      const backoffMs = attempt === 1 ? 1000 : 2500;
      console.warn(`[Cloudinary] Attempt ${attempt} failed (${err?.message || 'error'}), retrying in ${backoffMs}ms...`);
      await new Promise((r) => setTimeout(r, backoffMs));
    } finally {
      releaseOnce();
    }
  }

  throw lastError || new Error('Upload failed');
}

/**
 * Returns true ONLY if a URL path segment is a Cloudinary transformation block
 * (e.g. "f_auto,q_auto,w_300" or "f_jpg,q_84,w_1200,c_limit"), and NEVER matches
 * version segments (v123456), folder names, or filenames.
 */
function stripExistingTransformSegments(segments: string[]): string[] {
  const result: string[] = [];
  let passedTransformZone = false;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) continue;
    // Never strip the final segment (always the filename/public_id)
    if (i === segments.length - 1) {
      result.push(seg);
      continue;
    }
    // Once we encounter version (v12345) or folder name, everything after is public_id path
    if (/^v\d+$/.test(seg) || seg === 'trackbook') {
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
}

/**
 * Returns crisp thumbnails for 'preview' and 100% original untouched quality for 'fullscreen'
 */
export function getOptimizedCloudinaryUrl(url: string, type: 'preview' | 'fullscreen'): string {
  if (!url || typeof url !== 'string') return '';
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'dd2kcpetc';

  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  // Fullscreen attachment preview: ALWAYS return the original full-quality image without compression or resizing
  if (type === 'fullscreen') {
    if (url.includes('cloudinary.com') && url.includes('/image/upload/')) {
      const parts = url.split('/image/upload/');
      const remaining = parts[1];
      if (!remaining) return url;
      const cleanSegments = stripExistingTransformSegments(remaining.split('/'));
      return `${parts[0]}/image/upload/${cleanSegments.join('/')}`;
    }
    return url;
  }

  const transformation = 'f_auto,q_auto:good,w_400,c_limit';

  if (!url.includes('cloudinary.com')) {
    return `https://res.cloudinary.com/${cloudName}/image/fetch/${transformation}/${encodeURIComponent(url)}`;
  }

  if (url.includes('/image/upload/')) {
    const parts = url.split('/image/upload/');
    const remaining = parts[1];
    if (!remaining) return url;
    
    const folderAndFile = remaining.split('/');
    const cleanSegments = stripExistingTransformSegments(folderAndFile);
    
    return `${parts[0]}/image/upload/${transformation}/${cleanSegments.join('/')}`;
  }
  
  return url;
}

/**
 * Pre-generate export URLs: compressed mode uses compact CDN delivery; original mode preserves crisp original clarity
 */
export function getExportOptimizedCloudinaryUrl(url: string, isCompressed: boolean, isHuge: boolean): string {
  if (!url || typeof url !== 'string') return '';
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'dd2kcpetc';

  let transformation = '';
  if (isCompressed) {
    if (isHuge) {
      transformation = 'f_jpg,q_42,w_750,c_limit';
    } else {
      transformation = 'f_jpg,q_50,w_850,c_limit';
    }
  } else {
    // Original quality mode: preserve full receipt clarity without downscaling typical screenshots/photos
    transformation = 'f_jpg,q_95,w_2400,c_limit';
  }

  if (!url.includes('cloudinary.com')) {
    if (url.startsWith('data:') || url.startsWith('blob:')) {
      return url;
    }
    // Egress protection: proxy non-Cloudinary images through Cloudinary image/fetch API
    return `https://res.cloudinary.com/${cloudName}/image/fetch/${transformation}/${encodeURIComponent(url)}`;
  }

  // Support both /image/upload/ and /upload/ formats
  const splitter = url.includes('/image/upload/') ? '/image/upload/' : '/upload/';
  const parts = url.split(splitter);
  const remaining = parts[1];
  if (!remaining) return url;
  
  const folderAndFile = remaining.split('/');
  const cleanSegments = stripExistingTransformSegments(folderAndFile);
  
  return `${parts[0]}${splitter}${transformation}/${cleanSegments.join('/')}`;
}
