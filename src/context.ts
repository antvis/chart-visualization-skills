/**
 * Context Service - 提供全局 Context 实例
 *
 * 索引完整时只读打开；缺失时从 Markdown 补建，关闭写入实例后再只读打开。
 */

import path from 'path';
import fs from 'fs';
import { Context } from '@antv/context';
import type { Document } from '@antv/context';
import { synonyms } from './synonyms';

const ZVEC_DIR = path.resolve(__dirname, './.zvec');
const CONTENT_DIR = path.resolve(__dirname, './content');
export const LIBRARIES = ['g2', 'g6', 'x6'] as const;

function buildIndexContent(doc: Document): string {
  const meta = doc.meta ?? {};
  const title = typeof meta.title === 'string' ? meta.title : '';
  const description = typeof meta.description === 'string' ? meta.description : '';
  const list = (key: string) => Array.isArray(meta[key]) ? (meta[key] as string[]).join(' ') : '';
  const focusedBody = doc.content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\|.*\|$/gm, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);

  return [
    title, title, title, title, title,
    description,
    list('tags'),
    list('use_cases'),
    list('anti_patterns'),
    focusedBody,
  ].filter(Boolean).join('\n');
}

function isZvecExists(library: string): boolean {
  return fs.existsSync(path.join(ZVEC_DIR, `${library}.zvec`));
}

// Context 单例
let _context: Context | null = null;
let _contextPromise: Promise<Context> | null = null;

/**
 * 获取全局 Context 实例
 */
export async function getContext(): Promise<Context> {
  if (_context) {
    return _context;
  }

  if (!_contextPromise) {
    _contextPromise = createContext().catch((error) => {
      _contextPromise = null;
      throw error;
    });
  }

  return _contextPromise;
}

async function createContext(): Promise<Context> {
  const needsBuild = LIBRARIES.some((lib) => !isZvecExists(lib));
  const context = await Context.create({
    vectorsDir: ZVEC_DIR,
    basePath: path.resolve(__dirname, '..'),
    queryExpansion: { synonyms },
    readOnly: !needsBuild,
  });

  try {
    for (const lib of LIBRARIES) {
      if (isZvecExists(lib)) continue;
      const pattern = path.join(CONTENT_DIR, lib, '**/*.md');
      await context.load(lib, pattern, { buildIndexContent });
    }
  } catch (error) {
    await context.close();
    throw error;
  }

  if (needsBuild) {
    await context.close();
    return createContext();
  }

  _context = context;
  return context;
}

/**
 * 销毁 Context 实例
 */
export async function disposeContext(): Promise<void> {
  if (_context) {
    await _context.close();
    _context = null;
  }
  _contextPromise = null;
}
