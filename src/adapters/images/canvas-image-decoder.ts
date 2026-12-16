import type { DecodedImage, ImageDecoder, ImagePiece } from '../../application/ports';

/** About 480 MB once decoded. */
const MAX_AREA = 120e6;
const PIECE = 4096;
const VECTOR_SIZE = 8192;

/** Opens an image file and cuts it up, so large maps stay sharp without hitting the graphics card's limit. */
export class CanvasImageDecoder implements ImageDecoder {
  async decode(file: Blob, maxTexture: number): Promise<DecodedImage> {
    const name = file instanceof File ? file.name : '';
    if (/pdf$/i.test(file.type) || /\.pdf$/i.test(name)) throw new Error('pdf');
    const url = URL.createObjectURL(file);
    try {
      const image = await this.read(url);
      const { naturalWidth: w, naturalHeight: h } = image;
      if (!w || !h) throw new Error('unreadable');
      const isVector = /svg/i.test(file.type);
      const scale = isVector ? VECTOR_SIZE / Math.max(w, h) : Math.min(1, Math.sqrt(MAX_AREA / (w * h)));
      const pieces = this.cut(
        image,
        Math.round(w * scale),
        Math.round(h * scale),
        Math.min(PIECE, maxTexture),
      );
      return { w, h, pieces, shrunk: !isVector && scale < 1 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Not image.decode(): that can wait forever while the tab is in the background.
  private read(url: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('unreadable'));
      image.src = url;
    });
  }

  private cut(image: HTMLImageElement, width: number, height: number, size: number) {
    const pieces: ImagePiece[] = [];
    for (let y = 0; y < height; y += size)
      for (let x = 0; x < width; x += size) {
        const source = document.createElement('canvas');
        source.width = Math.min(size, width - x);
        source.height = Math.min(size, height - y);
        const context = source.getContext('2d')!;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, -x, -y, width, height);
        pieces.push({
          source,
          x: x / width,
          y: y / height,
          w: source.width / width,
          h: source.height / height,
        });
      }
    return pieces;
  }
}
