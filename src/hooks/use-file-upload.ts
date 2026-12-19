"use client";

import { useState, useCallback, useRef } from "react";
import imageCompression from "browser-image-compression";

export type UploadStatus =
  | "idle"
  | "compressing"
  | "uploading"
  | "confirming"
  | "done"
  | "error";

export interface UploadState {
  status: UploadStatus;
  progress: number; // 0-100, hanya relevan saat status="uploading"
  error: string | null;
  canRetry: boolean;
}

interface UseFileUploadOptions {
  sessionId: string;
  type: "photo" | "document";
  maxRetries?: number;
}

interface UploadPhotoOptions {
  file: File;
  caption?: string;
  onSuccess?: () => void | Promise<void>;
}

interface UploadDocumentOptions {
  file: File;
  displayName?: string;
  onSuccess?: () => void | Promise<void>;
}

type SignResponse =
  | { mode: "proxy" }
  | { mode?: "signed"; signedUrl: string; key: string; publicUrl: string };

// ─── Kompresi gambar di browser via library ────────────────────────────────

async function compressImageClient(file: File): Promise<File> {
  const options = {
    maxSizeMB: 0.3,
    maxWidthOrHeight: 1280,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.7,
  };

  try {
    const compressedBlob = await imageCompression(file, options);

    let newExtension = ".webp";
    if (compressedBlob.type === "image/jpeg") newExtension = ".jpg";
    else if (compressedBlob.type === "image/png") newExtension = ".png";

    return new File(
      [compressedBlob],
      file.name.replace(/\.[^.]+$/, newExtension),
      { type: compressedBlob.type }
    );
  } catch {
    throw new Error("Gagal mengompresi gambar dengan library.");
  }
}

// ─── XHR upload dengan progress ────────────────────────────────────────────

function xhrPutUpload(
  signedUrl: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload gagal: HTTP ${xhr.status}`));
      }
    });

    xhr.addEventListener("error", () =>
      reject(new Error("Network error saat upload"))
    );
    xhr.addEventListener("abort", () =>
      reject(new Error("Upload dibatalkan"))
    );

    const onAbort = () => xhr.abort();
    signal?.addEventListener("abort", onAbort, { once: true });

    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.send(file);
  });
}

function xhrProxyUpload(
  endpoint: string,
  formData: FormData,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.error) {
            reject(new Error(String(parsed.error)));
            return;
          }
        } catch {
          // ignore JSON parse failure
        }
        reject(new Error(`Upload gagal: HTTP ${xhr.status}`));
      }
    });

    xhr.addEventListener("error", () =>
      reject(new Error("Network error saat upload"))
    );
    xhr.addEventListener("abort", () =>
      reject(new Error("Upload dibatalkan"))
    );

    signal?.addEventListener("abort", () => xhr.abort(), { once: true });

    xhr.open("POST", endpoint);
    xhr.send(formData);
  });
}

// ─── Mapping error ke pesan yang informatif untuk user ─────────────────────

function toUserMessage(
  err: unknown,
  context: "compress" | "sign" | "upload" | "confirm",
  type: "photo" | "document"
): string {
  const raw = err instanceof Error ? err.message : "";
  const label = type === "photo" ? "foto" : "dokumen";

  if (
    raw &&
    !raw.startsWith("HTTP") &&
    !raw.startsWith("Upload gagal: HTTP") &&
    !raw.includes("Network") &&
    !raw.includes("fetch")
  ) {
    return raw;
  }

  switch (context) {
    case "compress":
      if (raw.includes("Canvas")) {
        return "Perangkat tidak mendukung kompresi gambar. Coba gunakan browser lain.";
      }
      return "Gagal memproses gambar. Pastikan file tidak rusak dan coba lagi.";

    case "sign":
      if (raw.includes("HTTP 401") || raw.includes("Unauthorized")) {
        return "Sesi login habis. Silakan muat ulang halaman.";
      }
      if (raw.includes("HTTP 403")) {
        return `Anda tidak memiliki akses untuk mengupload ${label} ini.`;
      }
      if (raw.includes("HTTP 400")) return raw;
      if (raw.includes("HTTP 5")) {
        return "Server sedang bermasalah. Coba lagi dalam beberapa saat.";
      }
      if (raw.includes("Network") || raw.includes("fetch")) {
        return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.";
      }
      return `Gagal mempersiapkan upload ${label}. Coba lagi.`;

    case "upload":
      if (raw.includes("HTTP 403")) {
        return "Akses ke storage ditolak. Hubungi administrator.";
      }
      if (raw.includes("HTTP 5")) {
        return "Storage sedang bermasalah. Coba lagi dalam beberapa saat.";
      }
      if (raw.includes("Network") || raw.includes("abort")) {
        return "Koneksi terputus saat mengupload. Periksa internet dan coba lagi.";
      }
      return `Gagal mengupload ${label} ke server. Periksa koneksi dan coba lagi.`;

    case "confirm":
      if (raw.includes("HTTP 401")) {
        return "Sesi login habis. Silakan muat ulang halaman.";
      }
      if (raw.includes("HTTP 5")) {
        return `${label.charAt(0).toUpperCase() + label.slice(1)} sudah terupload tapi gagal disimpan. Coba lagi.`;
      }
      if (raw.includes("Network") || raw.includes("fetch")) {
        return `${label.charAt(0).toUpperCase() + label.slice(1)} sudah terupload tapi koneksi terputus saat menyimpan. Coba lagi.`;
      }
      return `Gagal menyimpan data ${label}. Coba lagi.`;
  }
}

function isRetriableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("Network error") ||
    error.message.includes("HTTP 5") ||
    error.message.includes("fetch")
  );
}

async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number,
  onRetry?: (attempt: number) => void
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      if (attempt < maxRetries && isRetriableError(err)) {
        const delay = Math.pow(2, attempt) * 1000;
        onRetry?.(attempt + 1);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }

      throw err;
    }
  }

  throw lastError;
}

// ─── Hook ──────────────────────────────────────────────────────────────────

export function useFileUpload({
  sessionId,
  type,
  maxRetries = 3,
}: UseFileUploadOptions) {
  const [state, setState] = useState<UploadState>({
    status: "idle",
    progress: 0,
    error: null,
    canRetry: false,
  });

  const lastPhotoOptions = useRef<UploadPhotoOptions | null>(null);
  const lastDocumentOptions = useRef<UploadDocumentOptions | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    setState({ status: "idle", progress: 0, error: null, canRetry: false });
  }, []);

  const uploadPhoto = useCallback(
    async ({ file, caption, onSuccess }: UploadPhotoOptions): Promise<boolean> => {
      lastPhotoOptions.current = { file, caption, onSuccess };
      abortRef.current = new AbortController();
      const signal = abortRef.current.signal;

      try {
        setState({ status: "compressing", progress: 0, error: null, canRetry: false });
        let fileToUpload = file;
        if (file.type.startsWith("image/")) {
          try {
            fileToUpload = await compressImageClient(file);
          } catch (err) {
            throw new Error(toUserMessage(err, "compress", "photo"));
          }
        }

        if (signal.aborted) return false;

        setState({ status: "uploading", progress: 0, error: null, canRetry: false });

        let signRes: SignResponse;
        try {
          signRes = await withRetry(
            () =>
              fetch(`/api/sessions/${sessionId}/photos/sign`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  fileName: fileToUpload.name,
                  contentType: fileToUpload.type || "image/jpeg",
                  fileSize: fileToUpload.size,
                }),
                signal,
              }).then(async (r) => {
                if (!r.ok) {
                  const err = await r.json().catch(() => ({}));
                  throw new Error(err.error || `HTTP ${r.status}`);
                }
                return r.json() as Promise<SignResponse>;
              }),
            maxRetries
          );
        } catch (err) {
          throw new Error(toUserMessage(err, "sign", "photo"));
        }

        if (signal.aborted) return false;

        if (signRes.mode === "proxy") {
          const formData = new FormData();
          formData.append("file", fileToUpload);
          if (caption?.trim()) {
            formData.append("caption", caption.trim());
          }

          try {
            await withRetry(
              () =>
                xhrProxyUpload(
                  `/api/sessions/${sessionId}/photos`,
                  formData,
                  (percent) =>
                    setState((s) => ({
                      ...s,
                      status: "uploading",
                      progress: percent,
                    })),
                  signal
                ),
              maxRetries
            );
          } catch (err) {
            throw new Error(toUserMessage(err, "upload", "photo"));
          }
        } else {
          try {
            await withRetry(
              () =>
                xhrPutUpload(
                  signRes.signedUrl,
                  fileToUpload,
                  fileToUpload.type || "image/jpeg",
                  (percent) =>
                    setState((s) => ({
                      ...s,
                      status: "uploading",
                      progress: percent,
                    })),
                  signal
                ),
              maxRetries
            );
          } catch (err) {
            throw new Error(toUserMessage(err, "upload", "photo"));
          }

          if (signal.aborted) return false;

          setState((s) => ({ ...s, status: "confirming", progress: 100 }));

          try {
            await withRetry(
              () =>
                fetch(`/api/sessions/${sessionId}/photos/confirm`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    key: signRes.key,
                    publicUrl: signRes.publicUrl,
                    caption,
                  }),
                  signal,
                }).then(async (r) => {
                  if (!r.ok) {
                    const err = await r.json().catch(() => ({}));
                    throw new Error(err.error || `HTTP ${r.status}`);
                  }
                  return r.json();
                }),
              maxRetries
            );
          } catch (err) {
            throw new Error(toUserMessage(err, "confirm", "photo"));
          }
        }

        setState({ status: "done", progress: 100, error: null, canRetry: false });
        await onSuccess?.();
        return true;
      } catch (err) {
        if ((err as Error).message === "Upload dibatalkan") return false;
        const message =
          err instanceof Error ? err.message : "Gagal upload foto. Coba lagi.";
        setState({ status: "error", progress: 0, error: message, canRetry: true });
        return false;
      }
    },
    [sessionId, maxRetries]
  );

  const uploadDocument = useCallback(
    async ({
      file,
      displayName,
      onSuccess,
    }: UploadDocumentOptions): Promise<boolean> => {
      lastDocumentOptions.current = { file, displayName, onSuccess };
      abortRef.current = new AbortController();
      const signal = abortRef.current.signal;

      try {
        setState({ status: "uploading", progress: 0, error: null, canRetry: false });

        let signRes: SignResponse;
        try {
          signRes = await withRetry(
            () =>
              fetch(`/api/sessions/${sessionId}/documents/sign`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  fileName: file.name,
                  contentType: file.type || "application/octet-stream",
                  fileSize: file.size,
                }),
                signal,
              }).then(async (r) => {
                if (!r.ok) {
                  const err = await r.json().catch(() => ({}));
                  throw new Error(err.error || `HTTP ${r.status}`);
                }
                return r.json() as Promise<SignResponse>;
              }),
            maxRetries
          );
        } catch (err) {
          throw new Error(toUserMessage(err, "sign", "document"));
        }

        if (signal.aborted) return false;

        if (signRes.mode === "proxy") {
          const formData = new FormData();
          formData.append("file", file);
          if (displayName?.trim()) {
            formData.append("name", displayName.trim());
          }

          try {
            await withRetry(
              () =>
                xhrProxyUpload(
                  `/api/sessions/${sessionId}/documents`,
                  formData,
                  (percent) =>
                    setState((s) => ({
                      ...s,
                      status: "uploading",
                      progress: percent,
                    })),
                  signal
                ),
              maxRetries
            );
          } catch (err) {
            throw new Error(toUserMessage(err, "upload", "document"));
          }
        } else {
          try {
            await withRetry(
              () =>
                xhrPutUpload(
                  signRes.signedUrl,
                  file,
                  file.type || "application/octet-stream",
                  (percent) =>
                    setState((s) => ({
                      ...s,
                      status: "uploading",
                      progress: percent,
                    })),
                  signal
                ),
              maxRetries
            );
          } catch (err) {
            throw new Error(toUserMessage(err, "upload", "document"));
          }

          if (signal.aborted) return false;

          setState((s) => ({ ...s, status: "confirming", progress: 100 }));

          try {
            await withRetry(
              () =>
                fetch(`/api/sessions/${sessionId}/documents/confirm`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    key: signRes.key,
                    publicUrl: signRes.publicUrl,
                    displayName: displayName || file.name,
                  }),
                  signal,
                }).then(async (r) => {
                  if (!r.ok) {
                    const err = await r.json().catch(() => ({}));
                    throw new Error(err.error || `HTTP ${r.status}`);
                  }
                  return r.json();
                }),
              maxRetries
            );
          } catch (err) {
            throw new Error(toUserMessage(err, "confirm", "document"));
          }
        }

        setState({ status: "done", progress: 100, error: null, canRetry: false });
        await onSuccess?.();
        return true;
      } catch (err) {
        if ((err as Error).message === "Upload dibatalkan") return false;
        const message =
          err instanceof Error ? err.message : "Gagal upload dokumen. Coba lagi.";
        setState({ status: "error", progress: 0, error: message, canRetry: true });
        return false;
      }
    },
    [sessionId, maxRetries]
  );

  const retry = useCallback(() => {
    if (type === "photo" && lastPhotoOptions.current) {
      return uploadPhoto(lastPhotoOptions.current);
    }
    if (type === "document" && lastDocumentOptions.current) {
      return uploadDocument(lastDocumentOptions.current);
    }
    return Promise.resolve(false);
  }, [type, uploadPhoto, uploadDocument]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    reset();
  }, [reset]);

  return {
    state,
    uploadPhoto,
    uploadDocument,
    retry,
    cancel,
    reset,
  };
}
