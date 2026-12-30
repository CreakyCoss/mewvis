import { PROJECT_IMAGE_LIMITS, type ImageKind } from "@/api/applications/projects";

export const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

// Decode locally. Only bounded raster images, never an uploaded SVG document, cross the bridge.
export const readProjectImage = async (file: File, kind: ImageKind) => {
  if (!imageTypes.includes(file.type)) throw new Error("请选择 PNG、JPEG、WebP 或 SVG 图片。");
  if (file.size > 12 * 1024 * 1024) throw new Error("图片超过 12 MB，请选择较小的文件。");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("无法读取这张图片，请更换文件。");
    }
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) throw new Error("图片尺寸无效。");
    const ratio = kind === "icon" ? 1 : 480 / 256;
    const cropWidth = Math.min(width, height * ratio);
    const cropHeight = cropWidth / ratio;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("当前环境无法处理图片。");
    let size = kind === "icon" ? 320 : 1200;
    if (file.type !== "image/svg+xml") size = Math.min(size, cropWidth);
    const fits = (url: string) =>
      url.startsWith("data:image/") && url.length <= Math.floor((PROJECT_IMAGE_LIMITS[kind] * 4) / 3);
    for (let step = 0; step < 6; step++) {
      canvas.width = Math.max(1, Math.round(size));
      canvas.height = Math.max(1, Math.round(size / ratio));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        image,
        (width - cropWidth) / 2,
        (height - cropHeight) / 2,
        cropWidth,
        cropHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const png = canvas.toDataURL("image/png");
      if (fits(png)) return png;
      const webp = canvas.toDataURL("image/webp", 0.9);
      if (fits(webp)) return webp;
      if (kind === "cover") {
        const jpeg = canvas.toDataURL("image/jpeg", 0.9);
        if (fits(jpeg)) return jpeg;
      }
      size *= 0.76;
    }
    throw new Error("图片处理失败，请选择较小的图片。");
  } finally {
    URL.revokeObjectURL(url);
  }
};
