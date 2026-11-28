import { afterEach, describe, expect, it, vi } from "vitest"
import { downscaleImageFile, fitWithin } from "../image-downscale"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("fitWithin", () => {
  it.each([
    ["within", 800, 600, 2048, 800, 600],
    ["landscape", 4032, 3024, 2048, 2048, 1536],
    ["portrait", 3024, 4032, 2048, 1536, 2048],
    ["exact", 2048, 2048, 2048, 2048, 2048],
    ["tiny", 1, 1, 2048, 1, 1],
    ["floor", 3000, 2000, 2048, 2048, 1365],
    ["minimum", 1, 10000, 2048, 1, 2048],
  ])("%s", (_name, width, height, maxSize, expectedWidth, expectedHeight) => {
    expect(fitWithin(width, height, maxSize)).toEqual({ width: expectedWidth, height: expectedHeight })
  })
})

describe("downscaleImageFile", () => {
  it("画像以外は変換しない", async () => {
    const decode = vi.fn()
    vi.stubGlobal("createImageBitmap", decode)
    const file = new File(["pdf"], "document.pdf", { type: "application/pdf" })
    expect(await downscaleImageFile(file)).toBe(file)
    expect(decode).not.toHaveBeenCalled()
  })

  it("デコードできなければ元ファイルを返す", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("unsupported")))
    const file = new File(["heic"], "photo.heic", { type: "image/heic" })
    expect(await downscaleImageFile(file)).toBe(file)
  })

  it("小さい画像は元ファイルを返して bitmap を解放する", async () => {
    const bitmap = { width: 800, height: 600, close: vi.fn() }
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap))
    const file = new File(["jpeg"], "photo.jpg", { type: "image/jpeg" })
    expect(await downscaleImageFile(file)).toBe(file)
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it.each(["smaller", "larger", "null", "throw"])("変換結果 %s を処理して bitmap を解放する", async (result) => {
    const bitmap = { width: 4032, height: 3024, close: vi.fn() }
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap))
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => {
      if (result === "throw") throw new Error("encode failed")
      callback(result === "null" ? null : new Blob([result === "smaller" ? "x" : "too large"], { type: "image/jpeg" }))
    })
    const file = new File(["png"], "camera.photo.png", { type: "image/png" })
    const output = await downscaleImageFile(file)
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 2048, 1536)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.85)
    expect(bitmap.close).toHaveBeenCalledOnce()
    if (result === "smaller") {
      expect(output.name).toBe("camera.photo.jpg")
      expect(output.type).toBe("image/jpeg")
      expect(output.size).toBe(1)
    } else {
      expect(output).toBe(file)
    }
  })
})
