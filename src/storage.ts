// 模版数据的加载与保存（创建与生成共用）

import type { TemplateData } from './types';

export function loadTemplates(): TemplateData {
  const data = figma.root.getPluginData('templates');
  if (!data) {
    return { templates: [] };
  }
  try {
    return JSON.parse(data) as TemplateData;
  } catch {
    return { templates: [] };
  }
}

export function saveTemplates(data: TemplateData): void {
  figma.root.setPluginData('templates', JSON.stringify(data));
}
