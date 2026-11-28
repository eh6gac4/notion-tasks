export function fitWithin(width: number, height: number, maxSize: number) {
  const scale = Math.min(1, maxSize / width, maxSize / height)
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  }
}

export async function downscaleImageFile(file: File, maxSize = 2048, quality = 0.85): Promise<File> {
  if (!file.type.startsWith("image/")) return file

  try {
    const bitmap = await createImageBitmap(file)
    let canvas: HTMLCanvasElement
    try {
      if (bitmap.width <= maxSize && bitmap.height <= maxSize && file.size <= 3_000_000) {
        return file
      }
      const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSize)
      canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext("2d")
      if (!context) return file
      context.drawImage(bitmap, 0, 0, width, height)
    } finally {
      bitmap.close()
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality)
    })
    if (!blob || blob.size >= file.size) return file

    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" })
  } catch {
    return file
  }
}
