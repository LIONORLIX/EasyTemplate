// TemplateEverything - Figma 插件入口
// 创建模版 → src/template-create.ts
// 生成模版 → src/template-apply.ts

import type { Message } from './src/types';
import { loadTemplates, saveTemplates } from './src/storage';
import { createTemplate } from './src/template-create';
import { applyTemplateSingle, applyTemplateBatch } from './src/template-apply';

figma.showUI(__html__, { width: 400, height: 600 });

function getSelectionInfo(): {
  hasSelection: boolean;
  nodeType: string | null;
  nodeName: string | null;
} {
  const selection = figma.currentPage.selection;

  if (selection.length === 0) {
    return { hasSelection: false, nodeType: null, nodeName: null };
  }

  const node = selection[0];
  return {
    hasSelection: true,
    nodeType: node.type,
    nodeName: node.name,
  };
}

figma.ui.onmessage = async (msg: Message) => {
  switch (msg.type) {
    case 'create-template':
      try {
        const template = await createTemplate(msg.name);
        figma.ui.postMessage({ type: 'template-created', success: template != null });
      } catch (e) {
        const errMsg = e instanceof Error ? e.message : String(e);
        figma.notify('创建失败: ' + errMsg);
        figma.ui.postMessage({ type: 'template-created', success: false, error: errMsg });
      }
      break;

    case 'get-templates':
      figma.ui.postMessage({
        type: 'templates-loaded',
        templates: loadTemplates().templates,
      });
      break;

    case 'delete-template': {
      const data = loadTemplates();
      data.templates = data.templates.filter((t) => t.id !== msg.templateId);
      saveTemplates(data);
      figma.ui.postMessage({ type: 'template-deleted' });
      figma.notify('模版已删除');
      break;
    }

    case 'apply-template-single':
      await applyTemplateSingle(msg.templateId, msg.fields, msg.instances);
      break;

    case 'apply-template-batch':
      await applyTemplateBatch(msg.templateId, msg.data);
      break;

    case 'get-selection-info':
      figma.ui.postMessage({ type: 'selection-info', info: getSelectionInfo() });
      break;

    case 'cancel':
      figma.closePlugin();
      break;
  }
};

figma.on('selectionchange', () => {
  figma.ui.postMessage({ type: 'selection-changed', info: getSelectionInfo() });
});
