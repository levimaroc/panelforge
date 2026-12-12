import type { Asset, Page, Project } from '../types/comic';

const DB_NAME = 'panelforge-db';
const DB_VERSION = 1;
const STORE_PROJECT = 'projects';
const STORE_ASSETS = 'assets';
const ACTIVE_PROJECT_KEY = 'active-project';

interface StoredProject {
  id: string;
  name: string;
  pages: Page[];
  readingDirection: Project['readingDirection'];
  updatedAt: number;
  assetIds: string[];
}

interface StoredAsset {
  id: string;
  name: string;
  mimeType: string;
  width: number;
  height: number;
  blob: Blob;
  thumbnailDataUrl: string;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECT)) {
        db.createObjectStore(STORE_PROJECT, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToDb(project: Project): Promise<void> {
  const db = await openDb();

  // Save/update all assets first in a transaction
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECT, STORE_ASSETS], 'readwrite');
    const projectStore = tx.objectStore(STORE_PROJECT);
    const assetStore = tx.objectStore(STORE_ASSETS);

    const activeAssetIds = new Set(project.assets.map((a) => a.id));

    // Clean orphaned assets not in current project
    const keysReq = assetStore.getAllKeys();
    keysReq.onsuccess = () => {
      for (const key of keysReq.result) {
        if (typeof key === 'string' && !activeAssetIds.has(key)) {
          assetStore.delete(key);
        }
      }
    };

    for (const asset of project.assets) {
      const storedAsset: StoredAsset = {
        id: asset.id,
        name: asset.name,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
        blob: asset.blob,
        thumbnailDataUrl: asset.thumbnailDataUrl,
        createdAt: asset.createdAt,
      };
      assetStore.put(storedAsset);
    }

    const storedProject: StoredProject = {
      id: ACTIVE_PROJECT_KEY,
      name: project.name,
      pages: project.pages,
      readingDirection: project.readingDirection,
      updatedAt: project.updatedAt,
      assetIds: project.assets.map((a) => a.id),
    };
    projectStore.put(storedProject);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.close();
}

export async function loadProjectFromDb(): Promise<Project | null> {
  const db = await openDb();

  const result = await new Promise<Project | null>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECT, STORE_ASSETS], 'readonly');
    const projectStore = tx.objectStore(STORE_PROJECT);
    const assetStore = tx.objectStore(STORE_ASSETS);

    const projReq = projectStore.get(ACTIVE_PROJECT_KEY);
    projReq.onsuccess = () => {
      const storedProj = projReq.result as StoredProject | undefined;
      if (!storedProj || !storedProj.pages || storedProj.pages.length === 0) {
        resolve(null);
        return;
      }

      const assetsReq = assetStore.getAll();
      assetsReq.onsuccess = () => {
        const allAssets = (assetsReq.result as StoredAsset[]) || [];
        const assetMap = new Map(allAssets.map((a) => [a.id, a]));
        const assets: Asset[] = [];
        for (const id of storedProj.assetIds ?? []) {
          const found = assetMap.get(id);
          if (found) assets.push(found);
        }
        // Include any extra assets present
        for (const a of allAssets) {
          if (!storedProj.assetIds?.includes(a.id)) {
            assets.push(a);
          }
        }
        resolve({
          id: storedProj.id,
          name: storedProj.name,
          pages: storedProj.pages,
          assets,
          readingDirection: storedProj.readingDirection ?? 'ltr',
          updatedAt: storedProj.updatedAt ?? Date.now(),
        });
      };
      assetsReq.onerror = () => reject(assetsReq.error);
    };
    projReq.onerror = () => reject(projReq.error);
  });

  db.close();
  return result;
}

/**
 * Decodes an image blob, extracts natural dimensions, and generates a
 * downscaled thumbnail DataURL for fast interactive canvas editing.
 */
export async function createAssetFromFile(file: File | Blob, name?: string): Promise<Asset> {
  const id = `asset-${crypto.randomUUID()}`;
  const url = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = url;
    });

    const width = img.naturalWidth || 800;
    const height = img.naturalHeight || 600;

    // Generate downscaled thumbnail (max 640px) for fast interactive viewport
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const tw = Math.max(1, Math.round(width * scale));
    const th = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, tw, th);
    }

    const mime = file.type && file.type.startsWith('image/') ? file.type : 'image/png';
    const thumbMime = mime === 'image/png' || mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const thumbnailDataUrl = canvas.toDataURL(thumbMime, 0.84);

    return {
      id,
      name: name ?? (file instanceof File ? file.name : `Image ${new Date().toLocaleTimeString()}`),
      mimeType: mime,
      width,
      height,
      blob: file,
      thumbnailDataUrl,
      createdAt: Date.now(),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
