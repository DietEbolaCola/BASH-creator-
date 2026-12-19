import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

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

export async function deliverFile(options: {
  filename: string;
  title: string;
  mime: string;
  text?: string;
  bytes?: Uint8Array;
}): Promise<"shared" | "downloaded"> {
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
    await Share.share({
      title: options.title,
      text: options.text,
      files: [uri],
      dialogTitle: options.title,
    });
    return "shared";
  }
  const blob = options.bytes
    ? new Blob([options.bytes as BlobPart], { type: options.mime })
    : new Blob([options.text ?? ""], { type: options.mime });
  const shared = await shareInBrowser(blob, options);
  if (shared) return "shared";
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
): Promise<boolean> {
  if (typeof navigator.share !== "function") return false;
  const file = new File([blob], options.filename, { type: options.mime });
  const withFile: ShareData = { title: options.title, files: [file] };
  if (options.text) withFile.text = options.text;
  const canShare = typeof navigator.canShare === "function" ? navigator.canShare.bind(navigator) : null;
  try {
    if (canShare?.(withFile)) {
      await navigator.share(withFile);
      return true;
    }
    if (options.text && (!canShare || canShare({ title: options.title, text: options.text }))) {
      await navigator.share({ title: options.title, text: options.text });
      return true;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return true;
  }
  return false;
}
