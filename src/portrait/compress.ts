const MAX_EDGE = 720;
const MAX_BYTES = 150 * 1024;

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const body = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.ceil((body.length * 3) / 4);
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image."));
    };
    image.src = url;
  });
}

function draw(image: HTMLImageElement, edge: number): HTMLCanvasElement {
  const scale = Math.min(1, edge / Math.max(image.width, image.height, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not compress that image.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Resize and compress a local image to a JPEG data URL under about 150 KB. */
export async function compressPortraitFile(file: Blob): Promise<string> {
  const image = await loadImage(file);
  let edge = MAX_EDGE;
  let quality = 0.82;
  let dataUrl = draw(image, edge).toDataURL("image/jpeg", quality);
  for (let step = 0; step < 10 && dataUrlBytes(dataUrl) > MAX_BYTES; step += 1) {
    if (quality > 0.5) quality -= 0.1;
    else edge = Math.max(240, Math.round(edge * 0.8));
    dataUrl = draw(image, edge).toDataURL("image/jpeg", quality);
  }
  if (dataUrlBytes(dataUrl) > MAX_BYTES * 1.4) {
    throw new Error("That image is still too large after compression. Try a smaller picture.");
  }
  return dataUrl;
}
