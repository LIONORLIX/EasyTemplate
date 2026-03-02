// TemplateEverything - Figma 插件
// 用于创建和应用设计模版

// 数据结构定义
interface TextMapping {
  nodeId: string;
  fieldName: string;
  originalText: string;
}

interface InstanceMapping {
  nodeId: string;
  fieldName: string;
  componentId?: string; // 原始组件 ID
}

interface Template {
  id: string;
  name: string;
  sourceNodeId: string;
  textMappings: TextMapping[];
  instanceMappings: InstanceMapping[];
  createdAt: number;
}

interface TemplateData {
  templates: Template[];
}

// 消息类型
type Message =
  | { type: 'create-template'; name: string }
  | { type: 'get-templates' }
  | { type: 'delete-template'; templateId: string }
  | { type: 'apply-template-single'; templateId: string; fields: Record<string, string>; instances: Record<string, string> }
  | { type: 'apply-template-batch'; templateId: string; data: Record<string, string>[] }
  | { type: 'get-selection-info' }
  | { type: 'cancel' };

// 显示 UI
figma.showUI(__html__, { width: 400, height: 600 });

// 加载模版数据
function loadTemplates(): TemplateData {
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

// 保存模版数据
function saveTemplates(data: TemplateData): void {
  figma.root.setPluginData('templates', JSON.stringify(data));
}

// 创建模版（dynamic-page 下需用 getMainComponentAsync 等异步 API）
async function createTemplate(name: string): Promise<Template | null> {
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
  
  // 遍历节点，查找文本和实例（INSTANCE 需用 getMainComponentAsync）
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
  
  // 保存模版
  const data = loadTemplates();
  data.templates.push(template);
  saveTemplates(data);
  
  figma.notify(`模版 "${name}" 创建成功！`);
  return template;
}

// 应用模版（单个）
async function applyTemplateSingle(
  templateId: string,
  fields: Record<string, string>,
  instances: Record<string, string>
): Promise<void> {
  const data = loadTemplates();
  const template = data.templates.find((t) => t.id === templateId);
  
  if (!template) {
    figma.notify('模版不存在');
    return;
  }
  
  const sourceNode = (await figma.getNodeByIdAsync(template.sourceNodeId)) as SceneNode | null;
  
  if (!sourceNode) {
    figma.notify('源节点不存在，模版可能已失效');
    return;
  }
  
  // 克隆源节点（克隆后节点 ID 会变，故按创建模版时的遍历顺序匹配）
  const clonedNode = sourceNode.clone();
  const cloneTextNodes = getTextNodesInOrder(clonedNode);
  const cloneInstanceNodes = getInstanceNodesInOrder(clonedNode);
  
  // 应用文本映射（按顺序一一对应）
  for (let i = 0; i < template.textMappings.length; i++) {
    const mapping = template.textMappings[i];
    const fieldValue = fields[mapping.fieldName];
    if (fieldValue !== undefined && i < cloneTextNodes.length) {
      const node = cloneTextNodes[i];
      try {
        const fontNames = node.getRangeAllFontNames(0, node.characters.length);
        for (const font of fontNames) {
          await figma.loadFontAsync(font);
        }
        node.characters = fieldValue;
      } catch {
        try {
          await figma.loadFontAsync(node.fontName as FontName);
          node.characters = fieldValue;
        } catch {
          try {
            node.characters = fieldValue;
          } catch {
            // 忽略错误
          }
        }
      }
    }
  }
  
  // 应用实例映射（按顺序一一对应）
  for (let i = 0; i < template.instanceMappings.length; i++) {
    const mapping = template.instanceMappings[i];
    const instanceId = instances[mapping.fieldName];
    if (instanceId && i < cloneInstanceNodes.length) {
      const node = cloneInstanceNodes[i];
      const targetInstance = (await figma.getNodeByIdAsync(instanceId)) as InstanceNode | null;
      if (targetInstance && targetInstance.type === 'INSTANCE') {
        try {
          node.mainComponent = targetInstance.mainComponent;
        } catch {
          // 忽略错误
        }
      }
    }
  }
  
  // 移动到新位置
  if ('x' in clonedNode && 'y' in clonedNode) {
    clonedNode.x = sourceNode.x + (sourceNode.width || 0) + 50;
    clonedNode.y = sourceNode.y;
  }
  
  figma.currentPage.appendChild(clonedNode);
  figma.currentPage.selection = [clonedNode];
  figma.viewport.scrollAndZoomIntoView([clonedNode]);
  
  figma.notify('模版应用成功！');
}

// 应用模版（批量）
async function applyTemplateBatch(templateId: string, dataArray: Record<string, string>[]): Promise<void> {
  const data = loadTemplates();
  const template = data.templates.find((t) => t.id === templateId);
  
  if (!template) {
    figma.notify('模版不存在');
    return;
  }
  
  const sourceNode = (await figma.getNodeByIdAsync(template.sourceNodeId)) as SceneNode | null;
  
  if (!sourceNode) {
    figma.notify('源节点不存在，模版可能已失效');
    return;
  }
  
  const clonedNodes: SceneNode[] = [];
  const nodeWidth = 'width' in sourceNode ? sourceNode.width : 300;
  const nodeHeight = 'height' in sourceNode ? sourceNode.height : 200;
  const spacing = 50;
  const itemsPerRow = Math.floor((figma.viewport.bounds.width * 2) / (nodeWidth + spacing));
  
  for (let i = 0; i < dataArray.length; i++) {
    const rowData = dataArray[i];
    const clonedNode = sourceNode.clone();
    const cloneTextNodes = getTextNodesInOrder(clonedNode);
    const cloneInstanceNodes = getInstanceNodesInOrder(clonedNode);
    
    // 应用文本映射（按顺序一一对应）
    for (let j = 0; j < template.textMappings.length; j++) {
      const mapping = template.textMappings[j];
      const fieldValue = rowData[mapping.fieldName];
      if (fieldValue !== undefined && j < cloneTextNodes.length) {
        const node = cloneTextNodes[j];
        try {
          const fontNames = node.getRangeAllFontNames(0, node.characters.length);
          for (const font of fontNames) {
            await figma.loadFontAsync(font);
          }
          node.characters = fieldValue;
        } catch {
          try {
            await figma.loadFontAsync(node.fontName as FontName);
            node.characters = fieldValue;
          } catch {
            try {
              node.characters = fieldValue;
            } catch {
              // 忽略错误
            }
          }
        }
      }
    }
    
    // 应用实例映射（按顺序一一对应）
    for (let j = 0; j < template.instanceMappings.length; j++) {
      const mapping = template.instanceMappings[j];
      const instanceId = rowData[mapping.fieldName];
      if (instanceId && j < cloneInstanceNodes.length) {
        const node = cloneInstanceNodes[j];
        const targetInstance = (await figma.getNodeByIdAsync(instanceId)) as InstanceNode | null;
        if (targetInstance && targetInstance.type === 'INSTANCE') {
          try {
            node.mainComponent = targetInstance.mainComponent;
          } catch {
            // 忽略错误
          }
        }
      }
    }
    
    // 计算位置
    const row = Math.floor(i / itemsPerRow);
    const col = i % itemsPerRow;
    
    if ('x' in clonedNode && 'y' in clonedNode) {
      clonedNode.x = sourceNode.x + col * (nodeWidth + spacing);
      clonedNode.y = sourceNode.y + row * (nodeHeight + spacing);
    }
    
    figma.currentPage.appendChild(clonedNode);
    clonedNodes.push(clonedNode);
  }
  
  if (clonedNodes.length > 0) {
    figma.currentPage.selection = clonedNodes;
    figma.viewport.scrollAndZoomIntoView(clonedNodes);
  }
  
  figma.notify(`成功生成 ${dataArray.length} 个设计稿！`);
}

// 按深度优先顺序收集所有文本节点（与创建模版时遍历顺序一致）
function getTextNodesInOrder(root: SceneNode): TextNode[] {
  const result: TextNode[] = [];
  function traverse(node: SceneNode): void {
    if (node.type === 'TEXT') {
      result.push(node);
    }
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }
  traverse(root);
  return result;
}

// 按深度优先顺序收集所有实例节点
function getInstanceNodesInOrder(root: SceneNode): InstanceNode[] {
  const result: InstanceNode[] = [];
  function traverse(node: SceneNode): void {
    if (node.type === 'INSTANCE') {
      result.push(node);
    }
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }
  traverse(root);
  return result;
}

// 获取选中节点信息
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

// 消息处理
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
      const templates = loadTemplates();
      figma.ui.postMessage({ type: 'templates-loaded', templates: templates.templates });
      break;
      
    case 'delete-template':
      const data = loadTemplates();
      data.templates = data.templates.filter((t) => t.id !== msg.templateId);
      saveTemplates(data);
      figma.ui.postMessage({ type: 'template-deleted' });
      figma.notify('模版已删除');
      break;
      
    case 'apply-template-single':
      await applyTemplateSingle(msg.templateId, msg.fields, msg.instances);
      break;
      
    case 'apply-template-batch':
      await applyTemplateBatch(msg.templateId, msg.data);
      break;
      
    case 'get-selection-info':
      const info = getSelectionInfo();
      figma.ui.postMessage({ type: 'selection-info', info });
      break;
      
    case 'cancel':
      figma.closePlugin();
      break;
  }
};

// 监听选择变化
figma.on('selectionchange', () => {
  const info = getSelectionInfo();
  figma.ui.postMessage({ type: 'selection-changed', info });
});
