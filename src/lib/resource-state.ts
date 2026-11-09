import type { Resource } from './resource-schema';
import { freshness } from './freshness';

/**
 * 目录与精选共用的"资料状态"投影。
 *
 * 三态语义固定（02 §1.4、04 C4）：
 * - 官方信息已核对：status=verified 且未超复核周期；
 * - 核对已过期：status=verified 但超过周期（仍要读，只是必须提醒）；
 * - 资料待核对：status=review。
 *
 * 状态永远是"圆点 + 文案"，颜色只做二次强化：色觉障碍读者靠文案区分。
 */
export type StateTone = 'ok' | 'warn';

export interface ResourceState {
  /** 行内展示的短文案 */
  text: string;
  tone: StateTone;
  /** 面板里"核验"一行：状态 + 日期 */
  detail: string;
  overdue: boolean;
}

export function resourceState(resource: Resource, today = new Date()): ResourceState {
  if (resource.status !== 'verified') {
    return { text: '资料待核对', tone: 'warn', detail: '资料待核对 · 使用前请复核', overdue: true };
  }
  const state = freshness(resource, today);
  if (state.overdue) {
    return {
      text: '核对已过期',
      tone: 'warn',
      detail: `核对已过期${resource.checkedAt ? ` · 最后核对于 ${resource.checkedAt}` : ''}`,
      overdue: true,
    };
  }
  return {
    text: '官方信息已核对',
    tone: 'ok',
    detail: `官方信息已核对${resource.checkedAt ? ` · ${resource.checkedAt}` : ''}`,
    overdue: false,
  };
}
