/**
 * 双端共享偏好（DSH 页面与独立窗口共用同一份配置）。
 *
 * 偏好由宿主进程持有并落盘到 DSH home 下，两个页面（DSH 页面、Electron 独立窗口）
 * 通过同一份文件读写，避免各自 localStorage 各存一份、独立窗口随机端口导致配置丢失。
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** 偏好对象的最大 JSON 体积，防止异常载荷撑爆内存与磁盘。 */
const MAX_PREFS_BYTES = 200_000;

/**
 * 把外部传入的偏好规范成普通对象；非法输入返回 null。
 */
export function normalizePrefs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  let text;
  try {
    text = JSON.stringify(value);
  } catch (error) {
    return null;
  }
  if (typeof text !== 'string' || text.length > MAX_PREFS_BYTES) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    return null;
  }
}

/**
 * 造一个共享偏好存储：启动时读盘，set 时落盘。
 *
 * @param {object} opts - `{ file, logger }`；file 是 JSON 文件路径。
 */
export function createSharedPrefsStore({ file, logger }) {
  let current = null;
  try {
    if (existsSync(file)) {
      current = normalizePrefs(JSON.parse(readFileSync(file, 'utf8')));
    }
  } catch (error) {
    logger?.warn?.('dsh-coopanion-pet: 读取共享偏好失败，按未配置处理', error);
    current = null;
  }

  const save = (next) => {
    const text = JSON.stringify(next, null, 2);
    const tmp = `${file}.tmp`;
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(tmp, text, 'utf8');
      try {
        renameSync(tmp, file);
      } catch (error) {
        // Windows 上目标文件被占用时 rename 可能失败，退回直接覆盖写入
        writeFileSync(file, text, 'utf8');
        try { unlinkSync(tmp); } catch (cleanupError) { /* 临时文件删不掉不影响主流程 */ }
      }
    } catch (error) {
      logger?.warn?.('dsh-coopanion-pet: 保存共享偏好失败', error);
    }
  };

  return {
    /** 当前共享偏好；从未写过时返回 null（页面据此决定是否用自己的本地配置播种）。 */
    get: () => current,
    /** 写入并落盘；非法输入返回 null 且不改动现有值。 */
    set: (value) => {
      const next = normalizePrefs(value);
      if (!next) return null;
      current = next;
      save(next);
      return current;
    },
  };
}
