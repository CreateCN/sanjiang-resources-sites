import manifest from '../data/image-variants.json';
import { mediaImageInfo } from '../server/media';

/**
 * "图片是否存在"和"图片能不能渲染"是两件事（04 实施计划 C1）。
 *
 * 资源上的 `image` 字段只是声明；真正能渲染要满足其一：
 * - `/media/` 下的上传媒体：文件可服务且清单里有尺寸；
 * - `/images/` 下的构建资源：在 `image-variants.json`（构建期优化产出）里。
 *
 * 旧数据里 `imageRights: 'unconfirmed'` 的图片被 `scripts/optimize-images.mjs`
 * 排除在优化清单外，因此不会出现在 `image-variants.json` 中——这就是这里
 * 判断的唯一依据，不需要再单独读发布策略。
 *
 * 版式规则（02 §5）：不可渲染时不渲染图片槽位，也不往正文流里塞占位文字。
 */
const images = manifest as Record<string, { width: number; height: number; variants: { src: string; width: number }[] }>;

export interface RenderableImage {
  width: number;
  height: number;
}

export function isRenderableImage(src: string | undefined | null): boolean {
  if (!src) return false;
  if (src.startsWith('/media/')) return Boolean(mediaImageInfo(src));
  return Boolean(images[src]);
}

/** 可渲染时返回原始尺寸，用于给缩略图预留宽高（避免 CLS）；否则 undefined。 */
export function renderableImageSize(src: string | undefined | null): RenderableImage | undefined {
  if (!src) return undefined;
  if (src.startsWith('/media/')) {
    const runtime = mediaImageInfo(src);
    return runtime ? { width: runtime.width, height: runtime.height } : undefined;
  }
  const entry = images[src];
  return entry ? { width: entry.width, height: entry.height } : undefined;
}
