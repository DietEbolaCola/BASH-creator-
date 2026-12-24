import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export type DeliverResult = "shared" | "downloaded" | "cancelled";

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fileBlob(options: { mime: string; text?: string; bytes?: Uint8Array }): Blob {
  return options.bytes
    ? new Blob([options.bytes as BlobPart], { type: options.mime })
    : new Blob([options.text ?? ""], { type: options.mime });
}

export function canShareFiles(mime = "application/json", filename = "character.json"): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    const file = new File(["{}"], filename, { type: mime });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function downloadFile(options: {
  filename: string;
  mime: string;
  text?: string;
  bytes?: Uint8Array;
  copyText?: boolean;
}): Promise<"downloaded"> {
  if (Capacitor.isNativePlatform()) {
    const path = options.filename.replace(/[^\w.\-]+/g, "-");
    if (options.bytes) {
      await Filesystem.writeFile({
        path,
        data: bytesToBase64(options.bytes),
        directory: Directory.Cache,
      });
    } else {
      await Filesystem.writeFile({
        path,
        data: options.text ?? "",
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
    }
  }
  const blob = fileBlob(options);
  download(options.filename, blob);
  if (options.copyText !== false && options.text && navigator.clipboard) {
    await navigator.clipboard.writeText(options.text).catch(() => undefined);
  }
  return "downloaded";
}

export async function shareFile(options: {
  filename: string;
  title: string;
  mime: string;
  text?: string;
  bytes?: Uint8Array;
}): Promise<"shared" | "cancelled" | "unavailable"> {
  if (Capacitor.isNativePlatform()) {
    const path = options.filename.replace(/[^\w.\-]+/g, "-");
    if (options.bytes) {
      await Filesystem.writeFile({
        path,
        data: bytesToBase64(options.bytes),
        directory: Directory.Cache,
      });
    } else {
      await Filesystem.writeFile({
        path,
        data: options.text ?? "",
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
    }
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
    try {
      await Share.share({
        title: options.title,
        text: options.text,
        files: [uri],
        dialogTitle: options.title,
      });
      return "shared";
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return "cancelled";
      throw error;
    }
  }
  const blob = fileBlob(options);
  const shared = await shareInBrowser(blob, options);
  return shared;
}

export async function deliverFile(options: {
  filename: string;
  title: string;
  mime: string;
  text?: string;
  bytes?: Uint8Array;
}): Promise<DeliverResult> {
  if (Capacitor.isNativePlatform()) {
    const result = await shareFile(options);
    if (result === "unavailable") {
      await downloadFile(options);
      return "downloaded";
    }
    return result;
  }
  const blob = fileBlob(options);
  const shared = await shareInBrowser(blob, options);
  if (shared === "shared") return "shared";
  download(options.filename, blob);
  if (options.text && navigator.clipboard) {
    await navigator.clipboard.writeText(options.text).catch(() => undefined);
  }
  return "downloaded";
}

/**
 * iPhone Safari, including a home-screen app, hands files to the share sheet.
 * A download link there often replaces the page. Desktop browsers keep the download.
 */
async function shareInBrowser(
  blob: Blob,
  options: { filename: string; title: string; mime: string; text?: string },
): Promise<"shared" | "cancelled" | "unavailable"> {
  if (typeof navigator.share !== "function") return "unavailable";
  const file = new File([blob], options.filename, { type: options.mime });
  const withFile: ShareData = { title: options.title, files: [file] };
  if (options.text) withFile.text = options.text;
  const canShare = typeof navigator.canShare === "function" ? navigator.canShare.bind(navigator) : null;
  try {
    if (canShare?.(withFile)) {
      await navigator.share(withFile);
      return "shared";
    }
    if (options.text && (!canShare || canShare({ title: options.title, text: options.text }))) {
      await navigator.share({ title: options.title, text: options.text });
      return "shared";
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
  }
  return "unavailable";
}
