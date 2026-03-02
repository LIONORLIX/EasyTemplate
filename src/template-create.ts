// 创建模版：从选中的 Frame/Group 提取文本与实例映射并保存

import type { Template, TextMapping, InstanceMapping } from './types';
import { loadTemplates, saveTemplates } from './storage';

export async function createTemplate(name: string): Promise<Template | null> {
  const selection = figma.currentPage.selection;

  if (selection.length === 0) {
    figma.notify('请先选择一个 Frame 或 Group');
    return null;
  }

  const sourceNode = selection[0];

  if (sourceNode.type !== 'FRAME' && sourceNode.type !== 'GROUP') {
    figma.notify('请选择一个 Frame 或 Group');
    return null;
  }

  const textMappings: TextMapping[] = [];
  const instanceMappings: InstanceMapping[] = [];

  async function traverse(node: SceneNode): Promise<void> {
    if (node.type === 'TEXT') {
      try {
        const textContent = node.characters.trim();
        if (textContent) {
          textMappings.push({
            nodeId: node.id,
            fieldName: `text_${textMappings.length + 1}`,
            originalText: textContent,
          });
        }
      } catch {
        // 忽略无法读取的文本节点
      }
    } else if (node.type === 'INSTANCE') {
      try {
        const mainComponent = await node.getMainComponentAsync();
        instanceMappings.push({
          nodeId: node.id,
          fieldName: `instance_${instanceMappings.length + 1}`,
          componentId: mainComponent?.id,
        });
      } catch {
        instanceMappings.push({
          nodeId: node.id,
          fieldName: `instance_${instanceMappings.length + 1}`,
        });
      }
    }

    if ('children' in node) {
      for (const child of node.children) {
        await traverse(child);
      }
    }
  }

  await traverse(sourceNode);

  const template: Template = {
    id: `template_${Date.now()}`,
    name,
    sourceNodeId: sourceNode.id,
    textMappings,
    instanceMappings,
    createdAt: Date.now(),
  };

  const data = loadTemplates();
  data.templates.push(template);
  saveTemplates(data);

  figma.notify(`模版 "${name}" 创建成功！`);
  return template;
}
